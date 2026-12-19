import { api } from './mockDataService.js'
import { backend, backendEnabled } from './backendAdapter.js'

export const chatService = {
  listConversations: (user) => backendEnabled ? backend.listConversations() : api.conversations(user),
  getOrCreateConversation: (user, equipment) => backendEnabled ? backend.createConversation(user, equipment) : api.getOrCreateConversation(user, equipment),
  listMessages: (conversationId, userId) => backendEnabled ? backend.listMessages(conversationId) : api.messages(conversationId, userId),
  sendMessage: (conversationId, user, text) => backendEnabled ? backend.sendMessage(conversationId, text) : api.sendMessage(conversationId, user, text),
  markRead: (conversationId, userId) => backendEnabled ? backend.markRead(conversationId) : api.markConversationRead(conversationId, userId),
  connect: (conversationId, onMessage) => backendEnabled ? backend.connectChat(conversationId, onMessage) : () => {},
}
