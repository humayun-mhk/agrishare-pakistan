import { api } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'

export const reviewService = {
  list: (equipmentId) => backendEnabled ? backend.reviews(equipmentId) : api.reviews(),
  create: (payload, farmer) => backendEnabled ? backend.createReview(payload) : api.addReview(payload, farmer),
}
