import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Layout from './layouts/Layout.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import HomePage from './pages/HomePage.jsx'
import ExplorePage from './pages/ExplorePage.jsx'
import NeedsPage from './pages/NeedsPage.jsx'
import EquipmentDetailPage from './pages/EquipmentDetailPage.jsx'
import InfoPage from './pages/InfoPage.jsx'
import AccountPage from './pages/AccountPage.jsx'
import EquipmentFormPage from './pages/EquipmentFormPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import ChatPage from './pages/ChatPage.jsx'
import CheckoutPage from './pages/CheckoutPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import { useAuth } from './hooks/AuthContext.jsx'
function ScrollToTop(){const{pathname}=useLocation();useEffect(()=>{window.scrollTo(0,0)},[pathname]);return null}
function WorkspaceRedirect(){const{user,ready}=useAuth();if(!ready)return null;return <Navigate to={user?.role==='owner'?'/owner':'/farmer'} replace/>}
function ListingEntry(){const{user,ready}=useAuth();if(!ready)return null;return <Navigate to={user?.role==='owner'?'/owner/equipment/new':'/register?role=owner'} replace/>}
export default function App(){
 return <><ScrollToTop/><Routes><Route element={<Layout/>}>
  <Route path="/" element={<HomePage/>}/><Route path="/explore" element={<ExplorePage/>}/><Route path="/needs" element={<NeedsPage/>}/><Route path="/equipment/:id" element={<EquipmentDetailPage/>}/>
  <Route path="/how-it-works" element={<InfoPage type="how"/>}/><Route path="/about" element={<InfoPage type="about"/>}/><Route path="/contact" element={<InfoPage type="contact"/>}/><Route path="/privacy" element={<InfoPage type="privacy"/>}/><Route path="/terms" element={<InfoPage type="terms"/>}/>
  <Route path="/login" element={<AccountPage/>}/><Route path="/register" element={<AccountPage mode="register"/>}/><Route path="/forgot-password" element={<AccountPage mode="forgot"/>}/>
  <Route path="/dashboard" element={<RequireAuth><WorkspaceRedirect/></RequireAuth>}/>
  <Route path="/farmer" element={<RequireAuth role="farmer"><DashboardLayout role="farmer"/></RequireAuth>}>
   <Route index element={<DashboardPage role="farmer"/>}/><Route path="bookings" element={<DashboardPage role="farmer" section="bookings"/>}/><Route path="saved" element={<DashboardPage role="farmer" section="saved"/>}/><Route path="payments" element={<DashboardPage role="farmer" section="payments"/>}/><Route path="reviews" element={<DashboardPage role="farmer" section="reviews"/>}/><Route path="profile" element={<DashboardPage role="farmer" section="profile"/>}/>
  </Route>
  <Route path="/owner" element={<RequireAuth role="owner"><DashboardLayout role="owner"/></RequireAuth>}>
   <Route index element={<DashboardPage role="owner"/>}/><Route path="equipment" element={<DashboardPage role="owner" section="equipment"/>}/><Route path="equipment/new" element={<EquipmentFormPage/>}/><Route path="equipment/:id/edit" element={<EquipmentFormPage/>}/><Route path="bookings" element={<DashboardPage role="owner" section="bookings"/>}/><Route path="payments" element={<DashboardPage role="owner" section="payments"/>}/><Route path="reviews" element={<DashboardPage role="owner" section="reviews"/>}/><Route path="profile" element={<DashboardPage role="owner" section="profile"/>}/>
  </Route>
  <Route path="/messages" element={<RequireAuth><ChatPage/></RequireAuth>}/><Route path="/checkout/:bookingId" element={<RequireAuth role="farmer"><CheckoutPage/></RequireAuth>}/>
  <Route path="/list-equipment" element={<ListingEntry/>}/>
  <Route path="*" element={<NotFoundPage/>}/>
 </Route></Routes></>
}
