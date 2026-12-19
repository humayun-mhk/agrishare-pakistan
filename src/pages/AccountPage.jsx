import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Tractor, UserRound } from 'lucide-react'
import Button from '../components/Button.jsx'
import FormInput from '../components/FormInput.jsx'
import { useAuth } from '../hooks/AuthContext.jsx'
import { backendEnabled } from '../services/backendAdapter.js'

export default function AccountPage({ mode = 'login' }) {
  const { login, loginDemo, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [query] = useSearchParams()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '', role: query.get('role') === 'owner' ? 'owner' : 'farmer', city: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [sent, setSent] = useState(false)
  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const nextPath = (user) => location.state?.from || (user.role === 'owner' ? '/owner' : '/farmer')
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      let user
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) throw new Error('Enter a valid email address.')
      if (mode === 'register') {
        if (!form.name.trim() || !form.phone.trim() || !form.city.trim()) throw new Error('Complete each required field to register.')
        if (form.password.length < (backendEnabled ? 10 : 6)) throw new Error(backendEnabled ? 'Use at least 10 characters for your password.' : 'Use at least 6 characters for your demo password.')
        if (form.password !== form.confirm) throw new Error('Your passwords do not match.')
        user = await register({ name: form.name, email: form.email, phone: form.phone, password: form.password, role: form.role, city: form.city })
      } else if (mode === 'forgot') { if (backendEnabled) throw new Error('Password reset email delivery is not enabled. Ask an administrator to reset your account.'); setSent(true); setBusy(false); return }
      else user = await login(form.email, form.password)
      navigate(nextPath(user), { replace: true })
    } catch (issue) { setError(issue.message || 'Something went wrong.') }
    setBusy(false)
  }
  async function demo(role) { if (backendEnabled) { setError('Demo sign-in is disabled while the real API is enabled.'); return } const user = await loginDemo(role); navigate(user.role === 'owner' ? '/owner' : '/farmer', { replace: true }) }
  const title = mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Welcome back'
  return <div className="account-page"><div className="account-card account-card-wide"><span className="account-icon"><UserRound/></span><span className="eyebrow">AgriShare account</span><h1>{title}</h1><p>{mode === 'register' ? 'Join your local farming community.' : mode === 'forgot' ? 'Enter your email to request a reset link.' : 'Sign in or use a demo account to explore both sides of the marketplace.'}</p>{sent ? <div className="form-success">If an account exists for that address, password reset instructions would be sent in a connected Phase 2 service. <Link to="/login">Return to login</Link></div> : <form className="form-stack" onSubmit={submit} noValidate>{mode === 'register' && <><FormInput label="Full name" id="auth-name" required value={form.name} onChange={update('name')} placeholder="Your name"/><FormInput label="Phone number" id="auth-phone" required type="tel" value={form.phone} onChange={update('phone')} placeholder="03xx xxxxxxx"/><FormInput label="City or district" id="auth-city" required value={form.city} onChange={update('city')} placeholder="Mardan"/><label className="form-field"><span>Account type</span><select value={form.role} onChange={update('role')}><option value="farmer">Farmer — rent equipment</option><option value="owner">Equipment Owner — list machinery</option></select></label></>}<FormInput label="Email address" id="auth-email" type="email" required value={form.email} onChange={update('email')} placeholder="you@example.com"/>{mode !== 'forgot' && <label className="form-field"><span>Password</span><span className="password-control"><input id="auth-password" type={showPassword ? 'text' : 'password'} required minLength="6" value={form.password} onChange={update('password')} placeholder="Enter your password"/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>}{mode === 'register' && <label className="form-field"><span>Confirm password</span><input type={showPassword ? 'text' : 'password'} required value={form.confirm} onChange={update('confirm')} placeholder="Re-enter your password"/></label>}{mode === 'login' && <div className="form-inline"><Link to="/forgot-password">Forgot password?</Link></div>}{error && <p className="form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Request reset link' : 'Login'}</Button></form>}<div className="auth-switch">{mode === 'login' ? <>New to AgriShare? <Link to="/register">Create an account</Link></> : <><Link to="/login">Back to login</Link></>}</div>{mode === 'login' && <div className="demo-account-section"><div className="demo-separator"><span>Quick demo access</span></div><div className="demo-account-grid"><button onClick={() => demo('farmer')}><span><UserRound size={16}/></span><b>Farmer demo</b><small>farmer@agrishare.pk</small></button><button onClick={() => demo('owner')}><span><Tractor size={16}/></span><b>Owner demo</b><small>owner@agrishare.pk</small></button></div><small className="demo-note">No password needed for demo buttons. Sessions stay in this browser; mock authentication is not production secure.</small></div>}</div></div>
}
