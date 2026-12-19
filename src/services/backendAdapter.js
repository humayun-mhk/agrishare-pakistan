import { apiRequest, apiConfig, getAccessToken } from './apiClient.js'

export const backendEnabled = !apiConfig.mockMode
const unwrap = (result) => result?.items || []
const assetUrl = (value) => value?.startsWith('/api/') ? new URL(value, apiConfig.baseUrl + '/').toString() : value
const toEquipment = (item) => ({ ...item, price: Number(item.dailyPricePkr), image: assetUrl(item.imageUrls?.[0] || item.image) || '/assets/hero.jpg', images: (item.imageUrls || []).map(assetUrl), availability: item.availabilityStatus === 'unavailable' ? 'Unavailable' : 'Available now', rating: item.ratingAverage || 'New', reviews: item.reviewCount || 0, owner: item.ownerName || '' })
const fromEquipment = (data) => ({ name: data.name, category: data.category, brand: data.brand || '', model: data.model || '', description: data.description, condition: data.condition || 'Good', city: data.city, dailyPricePkr: Number(data.price), availableFrom: data.availableFrom || null, availableTo: data.availableTo || null, availabilityStatus: data.availability === 'Unavailable' ? 'unavailable' : 'available', imageUrls: (data.images || []).filter((x) => typeof x === 'string' && !x.startsWith('data:')), specifications: data.specifications || {} })
const toBooking = (b) => ({ ...b, equipmentImage: assetUrl(b.equipmentImage) || '/assets/hero.jpg', status: ({ pending:'Pending', approved:'Approved', rejected:'Rejected', confirmed:'Confirmed', in_progress:'In Progress', completed:'Completed', cancelled:'Cancelled' })[b.status] || b.status, paymentStatus: ({ unpaid:'Unpaid', pending:'Pending', paid:'Paid', failed:'Failed', pending_cash:'Pending Cash' })[b.paymentStatus] || b.paymentStatus, total: b.totalPkr, equipmentPrice: b.dailyPricePkr, category: b.category || 'Equipment', ownerName: b.ownerName || 'Equipment Owner', farmerName: b.farmerName || 'Farmer' })
const toPayment = (p) => ({ ...p, id: p.paymentId || p.id, transactionId: p.providerReference, amount: p.amountPkr, bookingRecordId: p.bookingId, status: ({ paid:'Paid', failed:'Failed', pending:'Pending', pending_cash:'Pending Cash' })[p.status] || p.status, method: ({ easypaisa:'Easypaisa', jazzcash:'JazzCash', cash_on_pickup:'Cash on Pickup' })[p.method] || p.method })
const toConversation = (c) => ({ ...c, equipmentImage: assetUrl(c.equipmentImage) || '/assets/hero.jpg' })
const fromMethod = (method) => ({ Easypaisa:'easypaisa', JazzCash:'jazzcash', 'Cash on Pickup':'cash_on_pickup' })[method] || method

export const backend = {
  async listEquipment(params = {}) { const query = new URLSearchParams(Object.entries(params || {}).filter(([, value]) => value !== undefined && value !== null && value !== '')); return unwrap(await apiRequest('/equipment' + (query.size ? `?${query}` : ''))).map(toEquipment) },
  async createEquipment(data) {
    const { item } = await apiRequest('/equipment', { method: 'POST', body: fromEquipment(data) })
    for (const dataUrl of (data.images || []).filter((x) => x.startsWith('data:'))) {
      const [meta, encoded] = dataUrl.split(','); const mime = meta.match(/data:(.*?);base64/)?.[1] || 'image/jpeg'; const blob = await fetch(dataUrl).then((r) => r.blob())
      const form = new FormData(); form.append('image', new File([blob], 'equipment.jpg', { type: mime }))
      const response = await fetch(`${apiConfig.baseUrl}/equipment/${item.id}/images`, { method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${getAccessToken()}` }, body: form })
      if (!response.ok) { const payload = await response.json().catch(() => null); throw new Error(payload?.error?.message || 'Equipment image upload failed.') }
    }
    return item
  },
  async updateEquipment(id, data) {
    const { item } = await apiRequest(`/equipment/${id}`, { method: 'PATCH', body: fromEquipment(data) })
    for (const dataUrl of (data.images || []).filter((x) => x.startsWith('data:'))) {
      const blob = await fetch(dataUrl).then((r) => r.blob()); const form = new FormData(); form.append('image', new File([blob], 'equipment.jpg', { type: blob.type || 'image/jpeg' }))
      const response = await fetch(`${apiConfig.baseUrl}/equipment/${id}/images`, { method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${getAccessToken()}` }, body: form })
      if (!response.ok) throw new Error('Equipment image upload failed.')
    }
    return item
  },
  async favorites() { return unwrap(await apiRequest('/users/me/favorites')).map((x) => x.equipmentId) },
  async toggleFavorite(id, current) { await (current ? apiRequest(`/users/me/favorites/${id}`, { method: 'DELETE' }) : apiRequest(`/users/me/favorites/${id}`, { method: 'PUT' })); return !current },
  async listBookings() { return unwrap(await apiRequest('/bookings')).map(toBooking) },
  async createBooking(data) { const { booking } = await apiRequest('/bookings', { method: 'POST', body: { equipmentId: data.equipmentId, startDate: data.startDate, endDate: data.endDate, note: data.note || '' } }); return toBooking(booking) },
  async updateBooking(id, status) { const action = ({ Approved:'approve', Rejected:'reject', Cancelled:'cancel', 'In Progress':'start', Completed:'complete' })[status]; const { booking } = await apiRequest(`/bookings/${id}/status`, { method: 'PATCH', body: { action } }); return toBooking(booking) },
  async payments() { return unwrap(await apiRequest('/payments')).map(toPayment) },
  async pay(bookingId, method, outcome) { const { payment } = await apiRequest(`/bookings/${bookingId}/payments`, { method: 'POST', body: { method: fromMethod(method), demoOutcome: outcome, idempotencyKey: crypto.randomUUID() } }); return toPayment(payment) },
  async cashReceived(paymentId) { return apiRequest(`/payments/${paymentId}/cash-received`, { method: 'POST' }) },
  async reviews(equipmentId) { const path = equipmentId ? `/equipment/${equipmentId}/reviews` : '/reviews'; return unwrap(await apiRequest(path)) },
  async createReview(data) { return apiRequest(`/bookings/${data.bookingId}/review`, { method: 'POST', body: { rating: Number(data.rating), text: data.text } }) },
  async listNotifications() { const items = unwrap(await apiRequest('/notifications')).map((x) => ({ ...x, read: Boolean(x.readAt) })); return items },
  async markNotification(id, userId) { const { notification } = await apiRequest(`/notifications/${id}`, { method: 'PATCH', body: { read: true } }); return { ...notification, read: Boolean(notification.readAt) } },
  async markAllNotifications() { return apiRequest('/notifications/read-all', { method: 'POST' }) },
  async listConversations() { return unwrap(await apiRequest('/conversations')).map(toConversation) },
  async createConversation(user, item) { const { conversation } = await apiRequest('/conversations', { method: 'POST', body: { equipmentId: item.id } }); return toConversation(conversation) },
  async listMessages(id) { return unwrap(await apiRequest(`/conversations/${id}/messages`)) },
  async sendMessage(id, text) { return apiRequest(`/conversations/${id}/messages`, { method: 'POST', body: { text } }) },
  async markRead(id) { return apiRequest(`/conversations/${id}/read`, { method: 'PATCH' }) },
  connectChat(id, onMessage) {
    let stopped = false; let socket; let timer; let retryDelay = 500
    const connect = async () => {
      if (stopped) return
      try { await apiRequest('/auth/refresh', { method: 'POST', retry: false }); await apiRequest('/auth/session') } catch { return }
      if (stopped) return
      const token = getAccessToken(); if (!token) return
      const api = new URL(apiConfig.baseUrl, window.location.href); api.protocol = api.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(`${api.origin}${api.pathname}/ws/chat?conversationId=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`)
      socket.onopen = async () => { retryDelay = 500; try { for (const message of await backend.listMessages(id)) onMessage(message) } catch {} }
      socket.onmessage = (event) => { try { const payload = JSON.parse(event.data); if (payload.type === 'message') onMessage(payload.message) } catch {} }
      socket.onclose = () => { if (!stopped) { timer = setTimeout(connect, retryDelay); retryDelay = Math.min(retryDelay * 2, 10000) } }
    }
    connect()
    return () => { stopped = true; clearTimeout(timer); socket?.close() }
  },
  async updateProfile(patch) { const { user } = await apiRequest('/auth/me', { method: 'PATCH', body: patch }); return user },
}
