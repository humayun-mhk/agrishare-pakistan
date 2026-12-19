import { useState } from 'react'
import { CheckCircle2, LockKeyhole, UserRound } from 'lucide-react'
import Button from '../components/Button.jsx'
import FormInput from '../components/FormInput.jsx'
import { useAuth } from '../hooks/AuthContext.jsx'
import { backendEnabled } from '../services/backendAdapter.js'

export default function ProfilePage() {
  const { user, updateProfile, changePassword } = useAuth()
  const [form, setForm] = useState({ name: user.name || '', email: user.email || '', phone: user.phone || '', city: user.city || '' })
  const [saved, setSaved] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState({ current: '', next: '', confirm: '' }); const [passwordSaved, setPasswordSaved] = useState(false); const [passwordError, setPasswordError] = useState('')
  const field = (key) => (e) => { setSaved(false); setForm({ ...form, [key]: e.target.value }) }
  async function submit(e) { e.preventDefault(); setError(''); setSaved(false); setBusy(true); try { await updateProfile(form); setSaved(true) } catch (issue) { setError(issue.message || 'Could not update your profile.') } finally { setBusy(false) } }
  async function updatePassword(e) {
    e.preventDefault(); setPasswordError(''); setPasswordSaved(false)
    if (password.next.length < 10) { setPasswordError('Use at least 10 characters for the new password.'); return }
    if (password.next !== password.confirm) { setPasswordError('The new passwords do not match.'); return }
    setBusy(true)
    try { await changePassword(password.current, password.next); setPassword({ current:'', next:'', confirm:'' }); setPasswordSaved(true) }
    catch (issue) { setPasswordError(issue.message || 'Could not change your password.') }
    finally { setBusy(false) }
  }
  return <div className="profile-form-stack"><section className="panel-card profile-form"><div className="panel-title"><div><span className="eyebrow">Account</span><h2>Profile settings</h2><p>Update the details shown to your AgriShare community.</p></div><span className="account-icon"><UserRound/></span></div><form className="form-stack" onSubmit={submit}><FormInput label="Full name" id="profile-name" required value={form.name} onChange={field('name')}/><FormInput label="Email address" id="profile-email" type="email" required value={form.email} disabled={backendEnabled} onChange={field('email')}/>{backendEnabled&&<small>Email changes require a verified account update.</small>}<FormInput label="Phone number" id="profile-phone" type="tel" required value={form.phone} onChange={field('phone')}/><FormInput label="City or district" id="profile-city" required value={form.city} onChange={field('city')}/><div className="profile-role">Account type <strong>{user.role === 'owner' ? 'Equipment Owner' : 'Farmer'}</strong></div>{error&&<p className="form-error" role="alert">{error}</p>}<div className="form-actions"><Button type="submit" disabled={busy}>{busy?'Saving…':'Save changes'}</Button>{saved && <span className="saved-inline"><CheckCircle2 size={17}/>{backendEnabled?'Saved to your account':'Saved on this device'}</span>}</div></form></section>{backendEnabled&&<section className="panel-card profile-form"><div className="panel-title"><div><span className="eyebrow">Security</span><h2>Change password</h2><p>Use at least 10 characters. Other sessions will be signed out.</p></div><span className="account-icon"><LockKeyhole/></span></div><form className="form-stack" onSubmit={updatePassword}><FormInput label="Current password" id="current-password" type="password" required minLength="1" value={password.current} onChange={(e)=>setPassword({...password,current:e.target.value})}/><FormInput label="New password" id="new-password" type="password" required minLength="10" value={password.next} onChange={(e)=>setPassword({...password,next:e.target.value})}/><FormInput label="Confirm new password" id="confirm-new-password" type="password" required minLength="10" value={password.confirm} onChange={(e)=>setPassword({...password,confirm:e.target.value})}/>{passwordError&&<p className="form-error" role="alert">{passwordError}</p>}<div className="form-actions"><Button type="submit" disabled={busy}>{busy?'Updating…':'Change password'}</Button>{passwordSaved&&<span className="saved-inline"><CheckCircle2 size={17}/>Password updated</span>}</div></form></section>}</div>
}
