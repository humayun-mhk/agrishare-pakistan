import { useState } from 'react'
import { CalendarDays, MapPin, Search, Tractor } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { categories, cities } from '../data/equipment.js'

export default function SearchBar({ initial = {} }) {
  const [location, setLocation] = useState(initial.location || 'Any location')
  const [category, setCategory] = useState(initial.category || 'All equipment')
  const [startDate, setStartDate] = useState(initial.start || '')
  const [endDate, setEndDate] = useState(initial.end || '')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const current = new Date()
  const today = [current.getFullYear(), String(current.getMonth() + 1).padStart(2, '0'), String(current.getDate()).padStart(2, '0')].join('-')

  function submit(event) {
    event.preventDefault()
    setError('')
    if (Boolean(startDate) !== Boolean(endDate) || (startDate && (startDate < today || endDate < startDate))) {
      setError('Choose a valid start and end date, or leave both dates empty.')
      return
    }
    const params = new URLSearchParams()
    if (location !== 'Any location') params.set('location', location)
    if (category !== 'All equipment') params.set('category', category)
    if (startDate) params.set('start', startDate)
    if (endDate) params.set('end', endDate)
    navigate('/explore' + (params.size ? '?' + params.toString() : ''))
  }

  return <>
    <form className="search-panel" onSubmit={submit}>
      <label className="search-control"><MapPin/><span><small>Location</small><select value={location} onChange={(event) => setLocation(event.target.value)}>{cities.map((city) => <option key={city}>{city}</option>)}</select></span></label>
      <label className="search-control"><Tractor/><span><small>Equipment type</small><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></span></label>
      <label className="search-control"><CalendarDays/><span><small>Rental start</small><input type="date" min={today} value={startDate} onChange={(event) => { setStartDate(event.target.value); setError('') }} aria-label="Rental start date"/></span></label>
      <label className="search-control"><CalendarDays/><span><small>Rental end</small><input type="date" min={startDate || today} value={endDate} onChange={(event) => { setEndDate(event.target.value); setError('') }} aria-label="Rental end date"/></span></label>
      <button className="button button-primary search-submit" type="submit"><Search size={18}/><span>Search</span></button>
    </form>
    {error && <p className="search-error" role="alert">{error}</p>}
  </>
}
