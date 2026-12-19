import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Bell, CalendarDays, ChevronDown, CircleHelp, CreditCard, LayoutDashboard, LogOut, Menu, MessageCircle, Package, Plus, Star, UserRound, X } from 'lucide-react'
import { useAuth } from '../hooks/AuthContext.jsx'
import NotificationBell from '../components/NotificationBell.jsx'
import Brand from '../components/Brand.jsx'
const farmerLinks = [
  { label: 'Overview', to: '/farmer', icon: LayoutDashboard, end: true },
  { label: 'My Bookings', to: '/farmer/bookings', icon: CalendarDays },
  { label: 'Saved Equipment', to: '/farmer/saved', icon: Star },
  { label: 'Messages', to: '/messages', icon: MessageCircle },
  { label: 'Payment History', to: '/farmer/payments', icon: CreditCard },
  { label: 'Reviews', to: '/farmer/reviews', icon: Star },
  { label: 'Profile Settings', to: '/farmer/profile', icon: UserRound },
]
const ownerLinks = [
  { label: 'Overview', to: '/owner', icon: LayoutDashboard, end: true },
  { label: 'My Equipment', to: '/owner/equipment', icon: Package },
  { label: 'Booking Requests', to: '/owner/bookings', icon: CalendarDays },
  { label: 'Messages', to: '/messages', icon: MessageCircle },
  { label: 'Payments', to: '/owner/payments', icon: CreditCard },
  { label: 'Reviews', to: '/owner/reviews', icon: Star },
  { label: 'Profile Settings', to: '/owner/profile', icon: UserRound },
]
export default function DashboardLayout({ role }) {
  const { user, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const navigate = useNavigate()
  const isOwner = role === 'owner'
  const links = isOwner ? ownerLinks : farmerLinks
  async function signOut() { await logout(); navigate('/login') }
  return <div className="app-workspace"><aside className={'dashboard-sidebar ' + (mobileOpen ? 'sidebar-open' : '')}><div className="sidebar-brand"><Brand/><button className="sidebar-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X/></button></div><div className="workspace-label">{isOwner ? 'OWNER WORKSPACE' : 'FARMER WORKSPACE'}</div><nav aria-label="Dashboard navigation">{links.map(({ label, to, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => 'sidebar-link' + (isActive ? ' selected' : '')}><Icon size={18}/>{label}</NavLink>)}{isOwner && <NavLink to="/owner/equipment/new" onClick={() => setMobileOpen(false)} className="sidebar-link"><Plus size={18}/>Add Equipment</NavLink>}</nav><div className="sidebar-bottom"><NavLink className="sidebar-link" to="/contact"><CircleHelp size={18}/>Help centre</NavLink><button className="sidebar-link" onClick={signOut}><LogOut size={18}/>Sign out</button></div></aside>{mobileOpen && <button aria-label="Close dashboard menu" className="sidebar-scrim" onClick={() => setMobileOpen(false)}/>}<div className="dashboard-main"><header className="dashboard-topbar"><button className="dashboard-menu-toggle" aria-label="Open dashboard menu" onClick={() => setMobileOpen(true)}><Menu/></button><div className="dashboard-crumb"><span>{isOwner ? 'Owner workspace' : 'Farmer workspace'}</span></div><div className="dashboard-top-actions"><NotificationBell/><div className="account-menu-wrap"><button className="account-menu-button" aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}><span className="nav-avatar">{user.name.split(' ').map((x) => x[0]).slice(0,2).join('')}</span><span>{user.name}</span><ChevronDown size={14}/></button>{accountOpen && <div className="account-menu"><NavLink to={isOwner ? '/owner/profile' : '/farmer/profile'} onClick={() => setAccountOpen(false)}>Profile settings</NavLink><button onClick={signOut}>Sign out</button></div>}</div></div></header><main className="dashboard-content"><Outlet/></main></div></div>
}
