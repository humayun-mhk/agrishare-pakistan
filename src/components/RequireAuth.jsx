import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/AuthContext.jsx'
export default function RequireAuth({ children, role }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return <div className="loading-state" role="status"><span className="spinner"/>Loading your AgriShare workspace…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }}/>
  if (role && user.role !== role) return <Navigate to={user.role === 'owner' ? '/owner' : '/farmer'} replace/>
  return children
}
