import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import EquipmentCard from '../components/EquipmentCard.jsx'
import SearchBar from '../components/SearchBar.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { useFavorites } from '../hooks/useFavorites.js'
import { categories } from '../data/equipment.js'
import { equipmentService } from '../services/equipmentService.js'
import { bookingService } from '../services/bookingService.js'
export default function ExplorePage() {
 const [params,setParams]=useSearchParams()
 const [category,setCategory]=useState(params.get('category')||'All equipment')
 const [sort,setSort]=useState('recommended')
 const [keyword,setKeyword]=useState(params.get('q')||'')
 const [availability,setAvailability]=useState('all')
 const [minPrice,setMinPrice]=useState('');const [maxPrice,setMaxPrice]=useState('')
 const [items,setItems]=useState([])
 const [bookings,setBookings]=useState([])
 const [loading,setLoading]=useState(true)
 const [loadError,setLoadError]=useState('')
 const {favorites,toggleFavorite,error:favoriteError}=useFavorites()
 useEffect(()=>{setCategory(params.get('category')||'All equipment');setKeyword(params.get('q')||'')},[params])
 useEffect(()=>{let active=true;const load=()=>{setLoading(true);setLoadError('');const location=params.get('location')||'';const start=params.get('start')||'';const end=params.get('end')||'';const serverSort=sort==='price-low'?'price_asc':sort==='price-high'?'price_desc':sort==='rating'?'rating':'newest';Promise.all([equipmentService.list({q:keyword,category:category==='All equipment'?'':category,city:location,minPricePkr:minPrice,maxPricePkr:maxPrice,startDate:start,endDate:end,sort:serverSort,limit:100}),bookingService.list()]).then(([equipment,allBookings])=>{if(active){setItems(equipment);setBookings(allBookings)}}).catch((error)=>{if(active){setItems([]);setBookings([]);setLoadError(error.message||'Could not load equipment.')}}).finally(()=>{if(active)setLoading(false)})};load();window.addEventListener('agrishare:data',load);return()=>{active=false;window.removeEventListener('agrishare:data',load)}},[params,category,sort,keyword,minPrice,maxPrice])
 const filtered=useMemo(()=>{
  const location=params.get('location')?.toLowerCase()
  return items.filter((item)=>{
   const words=(item.name+' '+item.category+' '+(item.brand||'')+' '+item.model+' '+item.city).toLowerCase()
   const start=params.get('start');const end=params.get('end')
   const conflict=start&&end&&bookings.some((booking)=>booking.equipmentId===item.id&&['Approved','Confirmed','In Progress'].includes(booking.status)&&start<=booking.endDate&&booking.startDate<=end)
   const inListedRange=(!item.availableFrom||!start||start>=item.availableFrom)&&(!item.availableTo||!end||end<=item.availableTo)
   return (category==='All equipment'||item.category.toLowerCase()===category.toLowerCase())&&(!location||item.city.toLowerCase().includes(location))&&(!keyword||words.includes(keyword.toLowerCase()))&&(!minPrice||Number(item.price)>=Number(minPrice))&&(!maxPrice||Number(item.price)<=Number(maxPrice))&&(availability==='all'||(availability==='available'&&item.availability!=='Unavailable'&&!conflict&&inListedRange))
  }).sort((a,b)=>sort==='price-low'?a.price-b.price:sort==='price-high'?b.price-a.price:sort==='rating'?Number(b.rating||0)-Number(a.rating||0):0)
 },[items,bookings,category,params,sort,keyword,minPrice,maxPrice,availability])
 function resetFilters(){setCategory('All equipment');setKeyword('');setAvailability('all');setMinPrice('');setMaxPrice('');setParams({}, {replace:true})}
 return <div className="page-shell"><section className="page-heading"><div className="container"><span className="eyebrow">Find equipment near you</span><h1>Explore equipment</h1><p>Browse trusted machinery shared by owners across Mardan, Swabi, Peshawar and nearby areas.</p><SearchBar key={params.toString()} initial={{location:params.get('location')||undefined,category,start:params.get('start')||'',end:params.get('end')||''}}/></div></section><section className="container explore-content"><div className="marketplace-toolbar"><div className="category-filters" aria-label="Filter by category">{categories.map((value)=><button key={value} className={value===category?'filter-chip selected':'filter-chip'} onClick={()=>setCategory(value)}>{value}</button>)}</div><label className="sort-select"><SlidersHorizontal size={16}/><span className="sr-only">Sort results</span><select value={sort} onChange={(e)=>setSort(e.target.value)}><option value="recommended">Recommended</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Highest rated</option></select></label></div><div className="marketplace-filters"><label className="keyword-filter"><Search size={16}/><input value={keyword} onChange={(e)=>setKeyword(e.target.value)} placeholder="Search tractors, brands, locations" aria-label="Search equipment"/></label><div className="price-filter"><span>Daily price (PKR)</span><input aria-label="Minimum daily price" type="number" min="0" value={minPrice} onChange={(e)=>setMinPrice(e.target.value)} placeholder="Min"/><span>to</span><input aria-label="Maximum daily price" type="number" min="0" value={maxPrice} onChange={(e)=>setMaxPrice(e.target.value)} placeholder="Max"/></div><label className="availability-filter"><span>Availability</span><select value={availability} onChange={(e)=>setAvailability(e.target.value)}><option value="all">Any availability</option><option value="available">Available for selected dates</option></select></label><button className="clear-filter" onClick={resetFilters}><X size={14}/> Clear filters</button></div>{favoriteError&&<p role="alert" className="form-error">{favoriteError}</p>}{loading?<LoadingState label="Finding equipment near you…"/>:loadError?<p role="alert" className="form-error">Could not load equipment: {loadError}</p>:<><p className="result-count">{filtered.length} {filtered.length===1?'result':'results'}</p>{filtered.length?<div className="equipment-grid">{filtered.map((item)=><EquipmentCard key={item.id} item={item} favorite={favorites.includes(item.id)} onFavorite={toggleFavorite}/>)}</div>:<div className="empty-state"><h2>No equipment found</h2><p>Try a different keyword, location, category or price range.</p><button className="button button-outline" onClick={resetFilters}>Clear filters</button></div>}</>}</section></div>
}
