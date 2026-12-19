import { api } from './mockDataService.js'
import { apiConfig, apiRequest, setAccessToken } from './apiClient.js'

export const authService = {
  async getSession() {
    if (apiConfig.mockMode) return api.session()
    try { await apiRequest('/auth/refresh', { method: 'POST', retry: false }); const { user } = await apiRequest('/auth/session'); return user }
    catch { setAccessToken(null); return null }
  },
  async login(email, password) {
    if (apiConfig.mockMode) return api.login(email, password)
    const result = await apiRequest('/auth/login', { method: 'POST', body: { email, password }, retry: false }); setAccessToken(result.accessToken); return result.user
  },
  async loginDemo(role) {
    if (!apiConfig.mockMode) throw new Error('Demo sign-in is disabled while the real API is enabled.')
    return api.loginDemo(role)
  },
  async register(payload) {
    if (apiConfig.mockMode) return api.register(payload)
    const result = await apiRequest('/auth/register', { method: 'POST', body: payload, retry: false }); setAccessToken(result.accessToken); return result.user
  },
  async logout() {
    if (apiConfig.mockMode) return api.logout()
    try { await apiRequest('/auth/logout', { method: 'POST' }) } finally { setAccessToken(null) }
  },
  async changePassword(currentPassword, newPassword) {
    if (apiConfig.mockMode) throw new Error('Password changes require the connected AgriShare API.')
    const result = await apiRequest('/auth/password', { method: 'POST', body: { currentPassword, newPassword } })
    setAccessToken(result.accessToken)
    return result
  },
}
