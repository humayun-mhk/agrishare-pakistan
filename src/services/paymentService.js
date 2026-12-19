import { api } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'

export const paymentService = {
  list: () => backendEnabled ? backend.payments() : api.payments(),
  pay: (bookingId, method, simulatedOutcome, farmer) => backendEnabled ? backend.pay(bookingId, method, simulatedOutcome) : api.payment(bookingId, method, simulatedOutcome, farmer),
  markCashReceived: async (bookingId, owner) => {
    if (!backendEnabled) return api.markCashReceived(bookingId, owner)
    const payment = (await backend.payments()).find((item) => item.bookingRecordId === bookingId && item.method === 'Cash on Pickup')
    if (!payment) throw new Error('Pending cash payment was not found.')
    return backend.cashReceived(payment.id)
  },
}
