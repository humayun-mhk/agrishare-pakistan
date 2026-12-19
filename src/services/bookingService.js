import { api, rentalDays } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'

export const bookingService = {
  list: () => backendEnabled ? backend.listBookings() : api.bookings(),
  create: (payload, farmer) => backendEnabled ? backend.createBooking(payload) : api.createBooking(payload, farmer),
  updateStatus: (id, status, actor) => backendEnabled ? backend.updateBooking(id, status) : api.updateBooking(id, status, actor),
  complete: (id, owner) => backendEnabled ? backend.updateBooking(id, 'Completed') : api.completeBooking(id, owner),
  rentalDays,
}
