import { api } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'

export const notificationService = {
  list: (userId) => backendEnabled ? backend.listNotifications() : api.notifications(userId),
  create: (userIds, title, body, href) => api.notify(userIds, title, body, href),
  markRead: (id, userId) => backendEnabled ? backend.markNotification(id, userId) : api.markNotificationRead(id, userId),
  markAllRead: (userId) => backendEnabled ? backend.markAllNotifications() : api.markAllNotificationsRead(userId),
}
