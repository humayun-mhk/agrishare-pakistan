import { api } from './mockDataService.js'
import { backend } from './backendAdapter.js'
import { backendEnabled } from './backendAdapter.js'

export const userService = {
  list: () => api.users(),
  updateProfile: (userId, payload) => backendEnabled ? backend.updateProfile(payload) : api.updateProfile(userId, payload),
}
