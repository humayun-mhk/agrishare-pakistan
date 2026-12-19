import test from 'node:test'
import assert from 'node:assert/strict'
import { api, rentalDays } from '../src/services/mockDataService.js'

class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null }
  setItem(key, value) { this.values.set(key, String(value)) }
  removeItem(key) { this.values.delete(key) }
  clear() { this.values.clear() }
}

globalThis.localStorage = new MemoryStorage()
globalThis.CustomEvent ||= class CustomEvent { constructor(type) { this.type = type } }
globalThis.window = { dispatchEvent() {} }

const isoDate = (offset) => {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

test('full owner-to-farmer rental, payments, persistence and role boundaries', async () => {
  localStorage.clear()
  assert.equal(rentalDays('2026-02-30', '2026-03-02'), 0)
  assert.equal(rentalDays('2026-03-03', '2026-03-02'), 0)
  const registered = await api.register({ name: 'Test Farmer', email: 'test@agrishare.pk', phone: '03001234567', role: 'farmer', city: 'Mardan', password: 'must-not-persist' })
  assert.equal(Object.hasOwn(registered, 'password'), false)
  assert.equal(JSON.stringify(localStorage.getItem('agrishare-users')).includes('must-not-persist'), false)

  const owner = await api.loginDemo('owner')
  const equipment = await api.createEquipment({
    name: 'QA Massey Ferguson 385', category: 'Tractors', brand: 'Massey Ferguson', model: '385',
    description: 'Well maintained tractor prepared for local field work and transport.', condition: 'Good',
    city: 'Mardan', price: 10000, availableFrom: isoDate(1), availableTo: isoDate(90),
    specifications: { Power: '85 HP' }, images: ['https://example.test/tractor.jpg'],
  }, owner)
  assert.equal((await api.equipment()).some((item) => item.id === equipment.id), true)
  await assert.rejects(api.createEquipment({ ...equipment, price: -1 }, owner), /valid daily price/)
  await assert.rejects(api.deleteEquipment(equipment.id, { ...owner, id: 'other-owner' }), /cannot delete/)

  const farmer = await api.loginDemo('farmer')
  await api.toggleFavorite(farmer.id, equipment.id)
  assert.deepEqual(await api.favorites(farmer.id), [equipment.id])
  await api.loginDemo('owner')
  assert.deepEqual(await api.favorites(owner.id), [])

  async function createRequest(offset, endOffset) {
    return api.createBooking({ equipmentId: equipment.id, startDate: isoDate(offset), endDate: isoDate(endOffset), name: farmer.name, phone: farmer.phone }, farmer)
  }

  const booking = await createRequest(2, 3)
  assert.equal(booking.days, 2)
  assert.equal(booking.total, 20000)
  await assert.rejects(createRequest(2, 3), /already have a request/)
  await assert.rejects(createRequest(-1, 2), /from today onward/)

  const thread = await api.getOrCreateConversation(farmer, equipment)
  const ownerView = await api.getOrCreateConversation(owner, equipment)
  assert.equal(ownerView.id, thread.id)
  await api.sendMessage(thread.id, farmer, 'Is delivery available?')
  await assert.rejects(api.messages(thread.id, 'someone-else'), /cannot read/)
  await api.loginDemo('owner')
  assert.equal((await api.messages(thread.id, owner.id)).length, 1)
  await api.sendMessage(thread.id, owner, 'Yes, we can coordinate local delivery.')
  assert.equal((await api.messages(thread.id, farmer.id)).length, 2)

  await api.updateBooking(booking.id, 'Approved', owner)
  await assert.rejects(api.updateBooking(booking.id, 'Completed', owner), /not allowed/)
  await assert.rejects(createRequest(3, 4), /conflict with a confirmed rental/)
  await api.loginDemo('farmer')
  const failed = await api.payment(booking.id, 'Easypaisa', 'failed', farmer)
  assert.equal(failed.status, 'Failed')
  let current = (await api.bookings()).find((item) => item.id === booking.id)
  assert.equal(current.status, 'Approved')
  assert.equal(current.paymentStatus, 'Failed')
  const paid = await api.payment(booking.id, 'Easypaisa', 'success', farmer)
  const duplicatePaid = await api.payment(booking.id, 'Easypaisa', 'success', farmer)
  assert.equal(paid.status, 'Paid')
  assert.equal(duplicatePaid.id, paid.id)
  assert.equal((await api.payments()).filter((payment) => payment.bookingRecordId === booking.id && payment.status === 'Paid').length, 1)
  current = (await api.bookings()).find((item) => item.id === booking.id)
  assert.equal(current.status, 'Confirmed')
  assert.equal(current.paymentStatus, 'Paid')

  await api.loginDemo('owner')
  await api.updateBooking(booking.id, 'In Progress', owner)
  await assert.rejects(api.deleteEquipment(equipment.id, owner), /active rental/)
  await api.completeBooking(booking.id, owner)
  await api.loginDemo('farmer')
  await api.addReview({ bookingId: booking.id, equipmentId: equipment.id, equipmentName: equipment.name, ownerId: owner.id, rating: 5, text: 'Reliable machine and easy handover.' }, farmer)
  await assert.rejects(api.addReview({ bookingId: booking.id, equipmentId: equipment.id, rating: 5, text: 'Duplicate review.' }, farmer), /already reviewed/)
  assert.equal(Number((await api.equipment()).find((item) => item.id === equipment.id).rating), 5)

  const jazzBooking = await createRequest(10, 10)
  await api.updateBooking(jazzBooking.id, 'Approved', owner)
  await api.payment(jazzBooking.id, 'JazzCash', 'success', farmer)
  assert.equal((await api.payments()).find((payment) => payment.bookingRecordId === jazzBooking.id).method, 'JazzCash')

  const cashBooking = await createRequest(20, 20)
  await api.updateBooking(cashBooking.id, 'Approved', owner)
  const cashPending = await api.payment(cashBooking.id, 'Cash on Pickup', 'success', farmer)
  const duplicateCash = await api.payment(cashBooking.id, 'Cash on Pickup', 'success', farmer)
  assert.equal(cashPending.status, 'Pending Cash')
  assert.equal(duplicateCash.id, cashPending.id)
  await assert.rejects(api.markCashReceived(cashBooking.id, farmer), /only be recorded by the equipment owner/)
  await api.markCashReceived(cashBooking.id, owner)
  assert.equal((await api.bookings()).find((item) => item.id === cashBooking.id).paymentStatus, 'Paid')
  await api.updateEquipment(equipment.id, { ...equipment, availability: 'Unavailable' }, owner)
  await assert.rejects(createRequest(30, 30), /currently unavailable/)

  assert.ok((await api.notifications(farmer.id)).length > 0)
  assert.ok((await api.notifications(owner.id)).length > 0)
  const persisted = await api.messages(thread.id, farmer.id)
  assert.equal(persisted.length, 2)
})
