import { createContext, useContext, useEffect, useState } from 'react'
import { authService } from '../services/authService.js'
import { userService } from '../services/userService.js'
const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  useEffect(() => { authService.getSession().then((value) => { setUser(value) }).catch(() => setUser(null)).finally(() => setReady(true)) }, [])
  const value = {
    user, ready,
    async login(email, password) { const result = await authService.login(email, password); setUser(result); return result },
    async loginDemo(role) { const result = await authService.loginDemo(role); setUser(result); return result },
    async register(form) { const result = await authService.register(form); setUser(result); return result },
    async updateProfile(patch) { const result = await userService.updateProfile(user.id, patch); setUser(result); return result },
    async changePassword(currentPassword, newPassword) { return authService.changePassword(currentPassword, newPassword) },
    async logout() { await authService.logout(); setUser(null) },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() { return useContext(AuthContext) }
