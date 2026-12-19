const configuredBaseUrl = import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/, '') || ''

export const apiConfig = { baseUrl: configuredBaseUrl, mockMode: !configuredBaseUrl }
let accessToken = null
export function setAccessToken(value) { accessToken = value || null }
export function getAccessToken() { return accessToken }

async function refreshToken() {
  if (!apiConfig.baseUrl) return false
  const response = await fetch(`${apiConfig.baseUrl}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json' } })
  if (!response.ok) { accessToken = null; return false }
  const payload = await response.json()
  accessToken = payload.accessToken
  return true
}

export async function apiRequest(path, { method = 'GET', body, token, signal, retry = true } = {}) {
  if (!apiConfig.baseUrl) throw new Error('The backend API is not configured. Set VITE_API_BASE_URL to enable Phase 2 requests.')
  const response = await fetch(`${apiConfig.baseUrl}${path}`, {
    method,
    signal,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...((token || accessToken) ? { Authorization: `Bearer ${token || accessToken}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const noRefreshRetry = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'].includes(path)
  if (response.status === 401 && retry && !noRefreshRetry) {
    if (await refreshToken()) return apiRequest(path, { method, body, token: accessToken, signal, retry: false })
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const errorBody = payload?.error || payload
    const message = errorBody?.message || errorBody?.detail || `Request failed (${response.status}).`
    const error = new Error(message)
    error.status = response.status
    error.code = errorBody?.code
    error.fields = errorBody?.fields
    error.requestId = errorBody?.requestId
    throw error
  }
  return payload
}
