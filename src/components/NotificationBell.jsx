import { useEffect, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { notificationService } from '../services/notificationService.js'
import { useAuth } from '../hooks/AuthContext.jsx'
export default function NotificationBell() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  async function refresh() { if (user) setItems(await notificationService.list(user.id)) }
  useEffect(() => { refresh(); const listener = () => refresh(); window.addEventListener('agrishare:data', listener); return () => window.removeEventListener('agrishare:data', listener) }, [user?.id])
  const unread = items.filter((item) => !item.read).length
  const label = 'Notifications' + (unread ? ', ' + unread + ' unread' : '')
  return <div className="notification-wrap"><button className="notification-toggle" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}><Bell size={19}/>{unread > 0 && <span className="notification-count">{unread > 9 ? '9+' : unread}</span>}</button>{open && <div className="notification-panel"><div className="notification-heading"><strong>Notifications</strong><button onClick={async () => { await notificationService.markAllRead(user.id); refresh() }}>Mark all read <CheckCheck size={14}/></button></div>{items.length ? items.slice(0,8).map((item) => <Link to={item.href || '/'} key={item.id} className={'notification-item ' + (item.read ? '' : 'unread')} onClick={async () => { await notificationService.markRead(item.id,user.id); setOpen(false) }}><span className="notification-dot"/><span><strong>{item.title}</strong><small>{item.body}</small><time>{new Date(item.createdAt).toLocaleString()}</time></span></Link>) : <p className="notification-empty">You’re all caught up.</p>}</div>}</div>
}
