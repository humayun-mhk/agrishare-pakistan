import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/AuthContext.jsx'
import { needService } from '../services/needService.js'
const cities=['Mardan','Swabi','Katlang','Peshawar','Buner']
export default function NeedsPage(){
 const {user}=useAuth(); const [items,setItems]=useState([]); const [city,setCity]=useState(''); const [error,setError]=useState(''); const [notice,setNotice]=useState('')
 const [form,setForm]=useState({title:'',itemNeeded:'',city:'Mardan',description:'',neededFrom:'',durationDays:1,budgetPkr:''})
 const load=()=>needService.list(city).then(setItems).catch(e=>setError(e.message))
 useEffect(()=>{load()},[city])
 const submit=async(e)=>{e.preventDefault();setError('');try{await needService.create({...form,durationDays:Number(form.durationDays),budgetPkr:form.budgetPkr?Number(form.budgetPkr):null,neededFrom:form.neededFrom||null},user);setNotice('Your need has been posted. Owners can now respond.');setForm({title:'',itemNeeded:'',city:'Mardan',description:'',neededFrom:'',durationDays:1,budgetPkr:''});load()}catch(err){setError(err.message)}}
 const respond=async(item)=>{const message=window.prompt(`Respond to ${item.farmerName}: what can you offer?`);if(!message)return;try{await needService.respond(item.id,{message},user);setNotice('Response sent.');load()}catch(err){setError(err.message)}}
 const remove=async(item)=>{if(!window.confirm('Delete this need post?'))return;try{await needService.remove(item.id);load()}catch(err){setError(err.message)}}
 const field=(k)=>(e)=>setForm({...form,[k]:e.target.value})
 return <div className="page-shell"><section className="page-heading"><div className="container"><span className="eyebrow">Farmer Needs</span><h1>Post what you need</h1><p>Farmers can post the equipment they need. Owners browse needs and respond with an offer.</p></div></section>
 <section className="container" style={{padding:'24px 0 48px'}}>
 {error&&<div className="inline-alert alert-error">{error}</div>}{notice&&<div className="inline-alert">{notice}</div>}
 {user?<form onSubmit={submit} className="equipment-form" style={{marginBottom:32}}><h2>Post Your Need</h2><div className="form-grid">
 <label>Title<input required value={form.title} onChange={field('title')} placeholder="Need tractor for ploughing"/></label>
 <label>Item needed<input required value={form.itemNeeded} onChange={field('itemNeeded')} placeholder="Massey Ferguson 385 Tractor"/></label>
 <label>Location<select value={form.city} onChange={field('city')}>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Needed from<input type="date" value={form.neededFrom} onChange={field('neededFrom')}/></label>
 <label>Duration (days)<input type="number" min="1" max="365" value={form.durationDays} onChange={field('durationDays')}/></label>
 <label>Budget (PKR)<input type="number" min="1" value={form.budgetPkr} onChange={field('budgetPkr')} placeholder="Optional"/></label>
 <label className="form-wide">Description<textarea required rows="4" value={form.description} onChange={field('description')} placeholder="Describe your field, work and timing"/></label>
 </div><div className="form-actions"><button className="button" type="submit">Post Need</button></div></form>
 :<p><Link to="/login">Login</Link> to post your need.</p>}
 <h2>Open Farmer Needs</h2>
 <label>Filter by location <select value={city} onChange={e=>setCity(e.target.value)}><option value="">All locations</option>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
 {items.length===0?<p>No open needs yet. Be the first to post what you need.</p>:items.map(item=><article key={item.id} style={{border:'1px solid #dce2eb',borderRadius:10,padding:16,margin:'14px 0'}}>
 <h3>{item.title}</h3><p><strong>Item:</strong> {item.itemNeeded} · <strong>Location:</strong> {item.city}{item.neededFrom?` · Needed from ${item.neededFrom}`:''} · {item.durationDays} day(s){item.budgetPkr?` · Budget PKR ${Number(item.budgetPkr).toLocaleString()}`:''}</p>
 <p>{item.description}</p><p>Posted by {item.farmerName}{item.farmerPhone?` · ${item.farmerPhone}`:''} · {(item.responses||[]).length} response(s)</p>
 {(item.responses||[]).map(r=><p key={r.id} style={{background:'#f3f8f4',padding:10,borderRadius:8}}><strong>{r.responderName}</strong>{r.responderPhone?` (${r.responderPhone})`:''}: {r.message}</p>)}
 {user&&user.id!==item.farmerId&&<button className="button" onClick={()=>respond(item)}>Respond / Offer Equipment</button>}
 {user&&user.id===item.farmerId&&<button className="button" onClick={()=>remove(item)}>Delete My Post</button>}
 </article>)}
 </section></div>
}
