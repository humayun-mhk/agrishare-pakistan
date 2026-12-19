import { equipment as seedEquipment } from '../data/equipment.js'

const keys = {
  users: 'agrishare-users', session: 'agrishare-session', equipment: 'agrishare-listings',
  bookings: 'agrishare-bookings', favorites: 'agrishare-favorites', messages: 'agrishare-messages',
  conversations: 'agrishare-conversations', payments: 'agrishare-payments', reviews: 'agrishare-reviews',
  notifications: 'agrishare-notifications',
}
const now = () => new Date().toISOString()
const uid = (prefix) => prefix + '-' + (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 11))
function read(key, fallback = []) {
  try {
    const stored = localStorage.getItem(key)
    if (stored === null) return fallback
    const value = JSON.parse(stored)
    if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object' && !Array.isArray(item)) : fallback
    return value
  } catch { return fallback }
}
function write(key, value) { localStorage.setItem(key, JSON.stringify(value)); window.dispatchEvent(new CustomEvent('agrishare:data')); return value }
function demoUsers() {
  return [
    { id: 'farmer-demo', pk:'USER#farmer-demo', sk:'PROFILE', name: 'Amina Khan', email: 'farmer@agrishare.pk', phone: '0300 1234567', role: 'farmer', city: 'Mardan' },
    { id: 'owner-demo', pk:'USER#owner-demo', sk:'PROFILE', name: 'Muhammad Aslam', email: 'owner@agrishare.pk', phone: '0301 7654321', role: 'owner', city: 'Katlang, Mardan' },
  ]
}
export const api = {
  async users() {
    const saved = read(keys.users, demoUsers())
    const hadPassword = saved.some((user) => Object.hasOwn(user, 'password'))
    const users = saved.filter((user) => typeof user.id === 'string' && typeof user.email === 'string' && ['farmer', 'owner'].includes(user.role)).map(({ password, ...user }) => user)
    if (hadPassword) write(keys.users, users)
    return users.map((user) => ({ ...user, pk:'USER#'+user.id, sk:'PROFILE' }))
  },
  async session() { return read(keys.session, null) },
  async loginDemo(role) {
    const user = (await this.users()).find((item) => item.role === role) || demoUsers().find((item) => item.role === role)
    write(keys.session, user)
    return user
  },
  async login(email, password) {
    const user = (await this.users()).find((item) => item.email.toLowerCase() === email.toLowerCase())
    if (!user || !password) throw new Error('Check your email and password, or use a demo account.')
    write(keys.session, user)
    return user
  },
  async register(data) {
    if (!String(data.name || '').trim() || !String(data.phone || '').trim() || !String(data.city || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || '') || !['farmer', 'owner'].includes(data.role)) throw new Error('Enter a valid name, email, phone, city and account type.')
    const users = await this.users()
    const email = data.email.trim().toLowerCase()
    if (users.some((item) => item.email.toLowerCase() === email)) throw new Error('An account with that email already exists.')
    const id = uid('user')
    const user = { id, pk:'USER#'+id, sk:'PROFILE', name: data.name.trim(), email, phone: data.phone.trim(), role: data.role, city: data.city.trim(), createdAt: now() }
    write(keys.users, [...users, user]); write(keys.session, user); return user
  },
  async updateProfile(userId, patch) {
    const users = await this.users()
    const email = String(patch.email || '').trim()
    if (!String(patch.name || '').trim() || !String(patch.phone || '').trim() || !String(patch.city || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid name, email, phone and city.')
    if (users.some((item) => item.id !== userId && item.email.toLowerCase() === email.toLowerCase())) throw new Error('That email address is already in use.')
    const safePatch = { name: String(patch.name).trim(), email, phone: String(patch.phone).trim(), city: String(patch.city).trim() }
    const updated = users.map((item) => item.id === userId ? { ...item, ...safePatch } : item)
    write(keys.users, updated)
    const user = updated.find((item) => item.id === userId)
    if (user) write(keys.session, user)
    return user
  },
  async logout() { write(keys.session, null) },
  async equipment() {
    const all = [...read(keys.equipment), ...seedEquipment]
    const reviews = read(keys.reviews)
    return all.map((item) => {
      const feedback = reviews.filter((review) => review.equipmentId === item.id)
      const baseCount=Number(item.reviews)||0;const baseRating=Number(item.rating)||0
      const count=baseCount+feedback.length
      const rating=count?((baseRating*baseCount+feedback.reduce((sum,review)=>sum+Number(review.rating),0))/count).toFixed(1):'New'
      return { ...item, pk: 'EQUIPMENT#' + item.id, sk: 'METADATA', rating, reviews: count, image: item.images?.[0] || item.image }
    })
  },
  async createEquipment(entry, owner) {
    if (!owner || owner.role !== 'owner') throw new Error('Only equipment owners can publish listings.')
    if (!String(entry.name || '').trim() || !String(entry.city || '').trim() || !String(entry.description || '').trim()) throw new Error('Add an equipment name, location and description.')
    const price = Number(entry.price)
    if (!Number.isFinite(price) || price < 1) throw new Error('Enter a valid daily price greater than zero.')
    if (!Array.isArray(entry.images) || !entry.images.length) throw new Error('Add at least one equipment photo.')
    if (!validDate(entry.availableFrom) || !validDate(entry.availableTo) || Boolean(entry.availableFrom) !== Boolean(entry.availableTo) || (entry.availableFrom && entry.availableTo && entry.availableTo < entry.availableFrom)) throw new Error('Choose a valid availability date range, or leave both dates empty.')
    const id = uid('equipment')
    const item = { id, pk: 'EQUIPMENT#' + id, sk: 'METADATA', ownerId: owner.id, owner: owner.name, ...entry, name: entry.name.trim(), city: entry.city.trim(), price, availability: entry.availability || 'Available now', rating: 'New', reviews: 0, createdAt: now() }
    write(keys.equipment, [item, ...read(keys.equipment)])
    await this.notify(['farmer-demo'], 'New equipment nearby', item.name + ' was listed in ' + item.city + '.', '/equipment/' + item.id)
    return item
  },
  async updateEquipment(id, patch, owner) {
    const current = read(keys.equipment).find((item) => item.id === id)
    if (!current || current.ownerId !== owner?.id || owner?.role !== 'owner') throw new Error('You cannot edit this equipment listing.')
    const price = Number(patch.price ?? current.price)
    if (!Number.isFinite(price) || price < 1) throw new Error('Enter a valid daily price greater than zero.')
    if (!String(patch.name ?? current.name).trim() || !String(patch.city ?? current.city).trim()) throw new Error('Add an equipment name and location.')
    if (!validDate(patch.availableFrom ?? current.availableFrom) || !validDate(patch.availableTo ?? current.availableTo) || Boolean(patch.availableFrom ?? current.availableFrom) !== Boolean(patch.availableTo ?? current.availableTo) || ((patch.availableFrom ?? current.availableFrom) && (patch.availableTo ?? current.availableTo) && (patch.availableTo ?? current.availableTo) < (patch.availableFrom ?? current.availableFrom))) throw new Error('Choose a valid availability date range, or leave both dates empty.')
    const items = read(keys.equipment).map((item) => item.id === id ? { ...item, ...patch, price, updatedAt: now() } : item)
    write(keys.equipment, items); return items.find((item) => item.id === id)
  },
  async deleteEquipment(id, owner) {
    const current = read(keys.equipment).find((item) => item.id === id)
    if (!current || current.ownerId !== owner?.id || owner?.role !== 'owner') throw new Error('You cannot delete this equipment listing.')
    if (read(keys.bookings).some((booking) => booking.equipmentId === id && ['Approved', 'Confirmed', 'In Progress'].includes(booking.status))) throw new Error('This listing has an active rental and cannot be deleted yet.')
    write(keys.equipment, read(keys.equipment).filter((item) => item.id !== id))
  },
  async bookings() { return read(keys.bookings) },
  async createBooking(data, farmer) {
    if (!farmer || farmer.role !== 'farmer') throw new Error('Sign in as a farmer to request a rental.')
    if (!String(data.name || farmer.name).trim() || !String(data.phone || farmer.phone).trim()) throw new Error('Enter your name and phone number.')
    if (String(data.note || '').length > 1000) throw new Error('Booking notes must be 1,000 characters or fewer.')
    const all = await this.bookings()
    const days = rentalDays(data.startDate, data.endDate)
    if (days < 1) throw new Error('Choose a valid rental date range.')
    if (!validDate(data.startDate) || !validDate(data.endDate) || data.startDate < localDate()) throw new Error('Choose valid rental dates from today onward.')
    if (all.some((b) => b.farmerId === farmer.id && b.equipmentId === data.equipmentId && b.startDate === data.startDate && b.endDate === data.endDate && !['Rejected','Cancelled'].includes(b.status))) throw new Error('You already have a request for these dates.')
    if (all.some((b) => b.equipmentId === data.equipmentId && ['Approved', 'Confirmed', 'In Progress'].includes(b.status) && overlaps(data.startDate, data.endDate, b.startDate, b.endDate))) throw new Error('Those dates conflict with a confirmed rental.')
    const item = (await this.equipment()).find((entry) => entry.id === data.equipmentId)
    if (!item) throw new Error('This equipment is no longer available.')
    if (item.ownerId === farmer.id) throw new Error('You cannot book your own equipment listing.')
    if (item.availability === 'Unavailable') throw new Error('This equipment is currently unavailable.')
    if ((item.availableFrom && data.startDate < item.availableFrom) || (item.availableTo && data.endDate > item.availableTo)) throw new Error('Those dates are outside the owner listing availability.')
    const id = uid('booking')
    const booking = { id, pk: 'BOOKING#' + id, sk: 'RECORD', bookingId: uid('AS'), equipmentId: item.id, equipmentName: item.name, equipmentImage: item.images?.[0] || item.image, category: item.category, equipmentPrice: item.price, ownerId: item.ownerId || 'owner-demo', ownerName: item.owner || 'Equipment Owner', farmerId: farmer.id, farmerName: data.name || farmer.name, farmerPhone: data.phone || farmer.phone, farmerEmail: farmer.email, note: data.note || '', startDate: data.startDate, endDate: data.endDate, days, total: item.price * days, status: 'Pending', paymentStatus: 'Unpaid', paymentMethod: '', createdAt: now() }
    write(keys.bookings, [booking, ...all])
    await this.notify([booking.ownerId], 'New booking request', farmer.name + ' requested ' + item.name + '.', '/owner/bookings')
    return booking
  },
  async updateBooking(id, status, actor) {
    const bookings = await this.bookings()
    const current = bookings.find((b) => b.id === id)
    if (!current) throw new Error('Booking not found.')
    const transitions = {
      Pending: { Approved: 'owner', Rejected: 'owner', Cancelled: 'farmer' },
      Approved: { Cancelled: 'farmer' },
      Confirmed: { 'In Progress': 'owner' },
      'In Progress': { Completed: 'owner' },
    }
    const expectedRole = transitions[current.status]?.[status]
    if (!expectedRole || actor?.role !== expectedRole || actor.id !== (expectedRole === 'owner' ? current.ownerId : current.farmerId)) throw new Error('This booking status change is not allowed.')
    if (status === 'Approved' && bookings.some((b) => b.id !== id && b.equipmentId === current.equipmentId && ['Approved', 'Confirmed', 'In Progress'].includes(b.status) && overlaps(current.startDate, current.endDate, b.startDate, b.endDate))) throw new Error('This date range conflicts with another approved booking.')
    const updated = bookings.map((b) => b.id === id ? { ...b, status, updatedAt: now() } : b)
    write(keys.bookings, updated)
    const target = ['Approved','Rejected','In Progress','Completed'].includes(status) ? current.farmerId : current.ownerId
    const destination=status==='Approved'?'/checkout/'+id:status==='Cancelled'?'/owner/bookings':'/farmer/bookings'
    await this.notify([target], 'Booking ' + status.toLowerCase(), current.equipmentName + ' is now ' + status.toLowerCase() + '.', destination)
    return updated.find((b) => b.id === id)
  },
  async payment(bookingId, method, outcome = 'success', farmer) {
    const bookings = await this.bookings()
    const booking = bookings.find((b) => b.id === bookingId)
    if (!booking) throw new Error('Booking not found.')
    if (!farmer || farmer.role !== 'farmer' || farmer.id !== booking.farmerId) throw new Error('You cannot pay for this booking.')
    if (!['Easypaisa', 'JazzCash', 'Cash on Pickup'].includes(method)) throw new Error('Choose a supported payment method.')
    if (!['success', 'failed'].includes(outcome)) throw new Error('Choose a valid simulated payment result.')
    const priorPayments = read(keys.payments).filter((payment) => payment.bookingRecordId === bookingId)
    const paidPayment = priorPayments.find((payment) => payment.status === 'Paid')
    if (paidPayment) return paidPayment
    if (method === 'Cash on Pickup') {
      const pendingCash = priorPayments.find((payment) => payment.method === method && payment.status === 'Pending Cash')
      if (pendingCash) return pendingCash
    }
    if (booking.status !== 'Approved') throw new Error('Only approved bookings can be paid.')
    const cash = method === 'Cash on Pickup'
    const status = cash ? 'Pending Cash' : outcome === 'success' ? 'Paid' : 'Failed'
    const id = uid('txn')
    const payment = { id, pk: 'BOOKING#' + booking.id, sk: 'PAYMENT#' + id, transactionId: uid('TXN').toUpperCase(), bookingId: booking.bookingId, bookingRecordId: booking.id, equipmentName: booking.equipmentName, farmerId: booking.farmerId, ownerId: booking.ownerId, method, amount: booking.total, status, createdAt: now() }
    write(keys.payments, [payment, ...read(keys.payments)])
    const nextStatus = cash || outcome === 'success' ? 'Confirmed' : 'Approved'
    write(keys.bookings, bookings.map((b) => b.id === bookingId ? { ...b, status: nextStatus, paymentStatus: status, paymentMethod: method, transactionId: payment.transactionId, updatedAt: now() } : b))
    await this.notify([booking.farmerId, booking.ownerId], 'Payment update', method + ': PKR ' + booking.total.toLocaleString() + ' — ' + status + '.', '/farmer/payments')
    return payment
  },
  async markCashReceived(bookingId, owner) {
    const bookings = await this.bookings()
    const booking = bookings.find((b) => b.id === bookingId)
    if (!booking || owner?.role !== 'owner' || owner.id !== booking.ownerId || booking.paymentStatus !== 'Pending Cash') throw new Error('Cash can only be recorded by the equipment owner after pickup.')
    write(keys.payments, read(keys.payments).map((p) => p.bookingRecordId === bookingId && p.method === 'Cash on Pickup' && p.status === 'Pending Cash' ? { ...p, status: 'Paid', updatedAt: now() } : p))
    write(keys.bookings, bookings.map((b) => b.id === bookingId ? { ...b, paymentStatus: 'Paid', updatedAt: now() } : b))
    if (booking) await this.notify([booking.farmerId], 'Cash payment received', 'Cash for ' + booking.equipmentName + ' has been recorded.', '/farmer/payments')
  },
  async completeBooking(id, owner) { return this.updateBooking(id, 'Completed', owner) },
  async payments() { return read(keys.payments) },
  async favorites(userId) { return read(keys.favorites).filter((item) => item.userId === userId).map((item) => item.equipmentId) },
  async toggleFavorite(userId, equipmentId) {
    const all = read(keys.favorites)
    const found = all.some((item) => item.userId === userId && item.equipmentId === equipmentId)
    write(keys.favorites, found ? all.filter((item) => !(item.userId === userId && item.equipmentId === equipmentId)) : [{ pk:'USER#'+userId, sk:'FAVORITE#'+equipmentId, userId, equipmentId, createdAt: now() }, ...all])
    return !found
  },
  async reviews() { return read(keys.reviews) },
  async addReview(data, farmer) {
    if (!Number.isInteger(Number(data.rating)) || Number(data.rating) < 1 || Number(data.rating) > 5) throw new Error('Choose a rating from 1 to 5 stars.')
    if (String(data.text || '').trim().length < 8) throw new Error('Write at least 8 characters in your review.')
    const bookings = await this.bookings()
    if (!bookings.some((b) => b.id === data.bookingId && b.farmerId === farmer.id && b.equipmentId === data.equipmentId && b.status === 'Completed')) throw new Error('A review is available after a completed rental.')
    const reviews = read(keys.reviews)
    if (reviews.some((r) => r.bookingId === data.bookingId)) throw new Error('You have already reviewed this rental.')
    const id = uid('review')
    const review = { id, pk: 'EQUIPMENT#' + data.equipmentId, sk: 'REVIEW#' + id, ...data, farmerId: farmer.id, farmerName: farmer.name, createdAt: now() }
    write(keys.reviews, [review, ...reviews])
    await this.notify([data.ownerId || 'owner-demo'], 'New equipment review', farmer.name + ' left a ' + data.rating + '-star review.', '/owner/reviews')
    return review
  },
  async conversations(user) { return read(keys.conversations).filter((c) => c.participants.includes(user.id)) },
  async getOrCreateConversation(user, equipmentItem) {
    const ownerId = equipmentItem.ownerId || 'owner-demo'
    const farmerId = user.role === 'farmer' ? user.id : 'farmer-demo'
    const participants = [farmerId, ownerId]
    const all = read(keys.conversations)
    let convo = all.find((c) => c.equipmentId === equipmentItem.id && participants.every((p) => c.participants.includes(p)))
    if (!convo) {
      const id=uid('conversation')
      convo = { id, pk:'CONVERSATION#'+id, sk:'METADATA', participants, equipmentId: equipmentItem.id, equipmentName: equipmentItem.name, equipmentImage: equipmentItem.images?.[0] || equipmentItem.image, farmerName: user.role === 'farmer' ? user.name : 'Amina Khan', ownerName: user.role === 'owner' ? user.name : equipmentItem.owner || 'Muhammad Aslam', updatedAt: now(), unreadFor: [] }
      write(keys.conversations, [convo, ...all])
    }
    return convo
  },
  async messages(conversationId, userId) {
    const conversation = read(keys.conversations).find((item) => item.id === conversationId)
    if (userId && !conversation?.participants.includes(userId)) throw new Error('You cannot read this conversation.')
    return read(keys.messages).filter((m) => m.conversationId === conversationId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },
  async sendMessage(conversationId, user, text) {
    const conversation = read(keys.conversations).find((item) => item.id === conversationId)
    const messageText = String(text || '').trim()
    if (!conversation || !conversation.participants.includes(user?.id)) throw new Error('You cannot send a message in this conversation.')
    if (!messageText || messageText.length > 2000) throw new Error('Messages must be between 1 and 2,000 characters.')
    const createdAt = now()
    const msg = { id: uid('message'), conversationId, senderId: user.id, senderName: user.name, text: messageText, createdAt, pk: 'CONVERSATION#' + conversationId, sk: 'MESSAGE#' + createdAt }
    write(keys.messages, [...read(keys.messages), msg])
    const conversations = read(keys.conversations).map((c) => c.id === conversationId ? { ...c, lastMessage: text, updatedAt: now(), unreadFor: c.participants.filter((id) => id !== user.id) } : c)
    write(keys.conversations, conversations)
    const target = conversations.find((c) => c.id === conversationId)?.participants.filter((id) => id !== user.id) || []
    await this.notify(target, 'New chat message', user.name + ': ' + text.slice(0, 70), '/messages')
    return msg
  },
  async markConversationRead(conversationId, userId) {
    const conversation = read(keys.conversations).find((item) => item.id === conversationId)
    if (!conversation?.participants.includes(userId)) throw new Error('You cannot update this conversation.')
    write(keys.conversations, read(keys.conversations).map((c) => c.id === conversationId ? { ...c, unreadFor: (c.unreadFor || []).filter((id) => id !== userId) } : c))
  },
  async notifications(userId) { return read(keys.notifications).filter((n) => n.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) },
  async notify(userIds, title, body, href) {
    const entries = userIds.map((userId) => { const id=uid('notice'); return { id, pk:'USER#'+userId, sk:'NOTIFICATION#'+id, userId, title, body, href, read:false, createdAt:now() } })
    write(keys.notifications, [...entries, ...read(keys.notifications)])
    return entries
  },
  async markNotificationRead(id, userId) { write(keys.notifications, read(keys.notifications).map((item) => item.id === id && (!userId || item.userId === userId) ? { ...item, read: true } : item)) },
  async markAllNotificationsRead(userId) { write(keys.notifications, read(keys.notifications).map((item) => item.userId === userId ? { ...item, read: true } : item)) },
}
export function rentalDays(start, end) {
  if (!validDate(start) || !validDate(end)) return 0
  if (!start || !end || end < start) return 0
  const [startYear, startMonth, startDay] = start.split('-').map(Number)
  const [endYear, endMonth, endDay] = end.split('-').map(Number)
  const first = Date.UTC(startYear, startMonth - 1, startDay)
  const last = Date.UTC(endYear, endMonth - 1, endDay)
  return Math.floor((last - first) / 86400000) + 1
}
function validDate(value) {
  if (!value) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}
function localDate() {
  const date = new Date()
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
function overlaps(startA, endA, startB, endB) { return startA <= endB && startB <= endA }
export function getEquipmentListings() { return read(keys.equipment).map((item) => ({ ...item, price: Number(item.price), image: item.images?.[0] || item.image, availability: item.availability || 'Owner listing', rating: item.rating || 'New', reviews: item.reviews || 0 })) }
export { keys as storageKeys }
