import { api, getEquipmentListings } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'
import { apiRequest } from './apiClient.js'

export const equipmentService = {
  list: (filters) => backendEnabled ? backend.listEquipment(filters) : api.equipment(),
  listCached: () => backendEnabled ? [] : getEquipmentListings(),
  create: (payload, owner) => backendEnabled ? backend.createEquipment(payload) : api.createEquipment(payload, owner),
  update: (id, payload, owner) => backendEnabled ? backend.updateEquipment(id, payload) : api.updateEquipment(id, payload, owner),
  remove: (id, owner) => backendEnabled ? apiRequest(`/equipment/${id}`, { method: 'DELETE' }) : api.deleteEquipment(id, owner),
  favorites: (userId) => backendEnabled ? backend.favorites() : api.favorites(userId),
  toggleFavorite: async (userId, equipmentId) => backendEnabled ? backend.toggleFavorite(equipmentId, (await backend.favorites()).includes(equipmentId)) : api.toggleFavorite(userId, equipmentId),
}
