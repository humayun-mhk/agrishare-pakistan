import { ArrowRight, CalendarDays, Check, Handshake, Search, ShieldCheck, Tractor } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Button from '../components/Button.jsx'
import EquipmentCard from '../components/EquipmentCard.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { useFavorites } from '../hooks/useFavorites.js'
import { equipment as seedEquipment } from '../data/equipment.js'
import { equipmentService } from '../services/equipmentService.js'
import { backendEnabled } from '../services/backendAdapter.js'
const heroPhoto = '/assets/hero.jpg'
const steps = [
  { icon: Search, number: '01', title: 'Search for machinery', text: 'Find equipment by type, location and the dates that work for your season.' },
  { icon: CalendarDays, number: '02', title: 'Request a booking', text: 'Choose your rental dates and send a request directly to the owner.' },
  { icon: Handshake, number: '03', title: 'Communicate with the owner', text: 'Confirm delivery, collection and any operator support together.' },
  { icon: Check, number: '04', title: 'Pay and collect', text: 'Agree payment with the owner and get on with your work.' },
]
export default function HomePage() {
 const { favorites, toggleFavorite, error: favoriteError } = useFavorites()
 const [popular, setPopular] = useState(backendEnabled ? [] : seedEquipment)
 const [loadError, setLoadError] = useState('')
 useEffect(() => { if (!backendEnabled) return; let active = true; equipmentService.list({ limit: 4 }).then((items) => { if (active) setPopular(items.slice(0, 4)) }).catch((error) => { if (active) setLoadError(error.message) }); return () => { active = false } }, [])
 return <>
  <section className="hero"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow hero-eyebrow">A better way to get the job done</span><h1>Rent the right equipment. <span>Grow with confidence.</span></h1><p>Affordable tractors, harvesters and machinery from owners near you.</p><div className="hero-actions"><Button to="/explore">Find Equipment <ArrowRight size={18}/></Button><Button to="/list-equipment" variant="hero-outline">List Your Equipment</Button></div><div className="hero-trust"><ShieldCheck size={17}/><span>Local owners. Practical support. Better harvests.</span></div></div><div className="hero-photo"><img src={heroPhoto} alt="Pakistani farmer standing beside a red tractor in a golden wheat field with mountains in the background"/><div className="photo-caption"><span className="caption-icon"><Tractor size={20}/></span><span><strong>Made for the season</strong><small>Equipment from your community</small></span></div></div></div><div className="container hero-search"><SearchBar/></div></section>
  <section className="section equipment-section" id="popular"><div className="container"><div className="section-heading"><div><span className="eyebrow">Find what you need</span><h2>Popular equipment</h2><p>Reliable machinery, available from owners near you.</p></div><Link className="text-link" to="/explore">Explore all equipment <ArrowRight size={17}/></Link></div>{favoriteError&&<p role="alert" className="form-error">{favoriteError}</p>}{loadError ? <p role="alert" className="form-error">Could not load equipment: {loadError}</p> : popular.length ? <div className="equipment-grid">{popular.map((item)=><EquipmentCard key={item.id} item={item} favorite={favorites.includes(item.id)} onFavorite={toggleFavorite}/>)}</div> : backendEnabled ? <p>No equipment is listed yet. Check back soon.</p> : null}</div></section>
  <section className="section how-section"><div className="container"><div className="section-heading centered"><span className="eyebrow">Simple from start to finish</span><h2>How AgriShare works</h2><p>Get the right equipment when you need it, without the big investment.</p></div><div className="steps-grid">{steps.map(({icon:Icon,number,title,text})=><article className="step-card" key={number}><div className="step-top"><span className="step-icon"><Icon size={22}/></span><span className="step-number">{number}</span></div><h3>{title}</h3><p>{text}</p></article>)}</div><div className="how-link"><Button to="/how-it-works" variant="outline">See how it works <ArrowRight size={16}/></Button></div></div></section>
  <section className="owner-cta"><div className="container owner-cta-inner"><div><span className="eyebrow">For equipment owners</span><h2>Own equipment? Put it to work.</h2><p>List your machinery and earn through rentals.</p></div><Button to="/list-equipment" variant="navy">Become an Owner <ArrowRight size={18}/></Button></div></section>
 </>
}
