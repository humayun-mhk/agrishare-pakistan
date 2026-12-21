import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import Brand from './Brand.jsx'
import Button from './Button.jsx'
import { useAuth } from '../hooks/AuthContext.jsx'
import NotificationBell from './NotificationBell.jsx'
const links = [['Explore Equipment', '/explore'], ['Farmer Needs', '/needs'], ['How It Works', '/how-it-works'], ['About', '/about'], ['Contact', '/contact']]
export default function Navbar() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const close = () => setOpen(false)
  const workspace = user?.role === 'owner' ? '/owner' : '/farmer'
  return <header className="navbar"><div className="container nav-inner"><Brand/><button className="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button><nav className={'nav-links ' + (open ? 'nav-open' : '')} aria-label="Main navigation">{links.map(([label, path]) => <NavLink key={path} to={path} onClick={close} className={({ isActive }) => isActive && path === '/explore' ? 'active' : ''}>{label}</NavLink>)}<div className="nav-actions">{user ? <><NotificationBell/><Link className="login-link" to={workspace} onClick={close}>Dashboard</Link></> : <Link className="login-link" to="/login" onClick={close}>Login</Link>}<Button to={user?.role === 'owner' ? '/owner/equipment/new' : '/register?role=owner'} onClick={close}>{user ? user.role === 'owner' ? 'List Equipment' : 'Become an Owner' : 'List Equipment'}</Button></div></nav></div></header>
}
