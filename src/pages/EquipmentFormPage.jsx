import { useEffect, useState } from 'react'
import { ArrowLeft, Trash2, UploadCloud } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../components/Button.jsx'
import FormInput from '../components/FormInput.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { categories } from '../data/equipment.js'
import { useAuth } from '../hooks/AuthContext.jsx'
import { equipmentService } from '../services/equipmentService.js'
const blank = { name:'', category:'Tractors', brand:'', model:'', description:'', condition:'Good', availability:'Available now', city:'', price:'', availableFrom:'', availableTo:'', specs:'', images:[] }
function compressImage(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read that image.'))
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const scale = Math.min(1, 1200 / image.width)
        const canvas = document.createElement('canvas'); canvas.width = image.width * scale; canvas.height = image.height * scale
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
        resolve(canvas.toDataURL('image/jpeg',.74))
      }
      image.onerror = () => reject(new Error('Choose a valid image file.'))
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
export default function EquipmentFormPage() {
  const { id } = useParams(); const { user } = useAuth(); const navigate = useNavigate()
  const [form,setForm] = useState(blank); const [busy,setBusy] = useState(Boolean(id)); const [error,setError] = useState('')
  useEffect(() => { if (!id) return; equipmentService.list().then((items) => { const item=items.find((entry)=>entry.id===id); if(item) setForm({...blank,...item,price:String(item.price),images:item.images||[item.image].filter(Boolean),specs:typeof item.specifications==='object'?Object.entries(item.specifications).map(([k,v])=>k+': '+v).join('\n'):item.specs||''}); setBusy(false) }) },[id])
  const set = (key) => (e) => setForm({...form,[key]:e.target.value})
  async function addFiles(event) {
    setError('')
    const files = [...event.target.files].slice(0,Math.max(0,5-form.images.length))
    try { const encoded=await Promise.all(files.map(compressImage)); setForm((current)=>({...current,images:[...current.images,...encoded].slice(0,5)})) } catch (e) { setError(e.message) }
    event.target.value=''
  }
  function removeImage(index) { setForm({...form,images:form.images.filter((_,i)=>i!==index)}) }
  async function submit(event) {
    event.preventDefault(); setError('')
    if (!form.images.length) { setError('Add at least one equipment photo.'); return }
    try {
      const specifications=Object.fromEntries(form.specs.split('\n').map((line)=>line.split(':')).filter((parts)=>parts.length>1).map(([key,...value])=>[key.trim(),value.join(':').trim()]).filter(([key,value])=>key&&value))
      const payload={...form,name:form.name.trim(),city:form.city.trim(),description:form.description.trim(),specifications,images:form.images}
      if(id) await equipmentService.update(id,payload,user); else await equipmentService.create(payload,user)
      navigate('/owner/equipment')
    } catch(e) { setError(e.message || 'Unable to save this listing.') }
  }
  if(busy)return <LoadingState label="Loading listing…"/>
  return <div className="workspace-page"><Link to="/owner/equipment" className="back-link"><ArrowLeft size={16}/> Back to my equipment</Link><div className="workspace-page-head"><div><span className="eyebrow">Owner workspace</span><h1>{id?'Edit equipment':'Add equipment'}</h1><p>Clear details help nearby farmers choose the right machinery.</p></div></div><form className="panel-card equipment-form" onSubmit={submit}><div className="form-section-title"><h2>Equipment details</h2><p>Fields marked * are required.</p></div><div className="form-grid"><FormInput label="Equipment name *" id="equipment-name" required value={form.name} onChange={set('name')} placeholder="Massey Ferguson 385 Tractor"/><label className="form-field"><span>Category *</span><select required value={form.category} onChange={set('category')}>{categories.slice(1).map((category)=><option key={category}>{category}</option>)}</select></label><FormInput label="Brand" id="equipment-brand" value={form.brand} onChange={set('brand')} placeholder="Massey Ferguson"/><FormInput label="Model" id="equipment-model" value={form.model} onChange={set('model')} placeholder="385"/><FormInput label="Location *" id="equipment-city" required value={form.city} onChange={set('city')} placeholder="Mardan, Swabi, Katlang, Peshawar or Buner"/><FormInput label="Daily price (PKR) *" id="equipment-price" type="number" min="1" required value={form.price} onChange={set('price')} placeholder="12000"/><label className="form-field"><span>Condition</span><select value={form.condition} onChange={set('condition')}><option>Excellent</option><option>Very good</option><option>Good</option><option>Fair</option></select></label><label className="form-field"><span>Availability status</span><select value={form.availability} onChange={set('availability')}><option>Available now</option><option>Available this week</option><option>Unavailable</option></select></label><div className="form-field"><span>Availability dates</span><div className="form-date-pair"><input type="date" aria-label="Available from" value={form.availableFrom} onChange={set('availableFrom')}/><input type="date" aria-label="Available to" min={form.availableFrom} value={form.availableTo} onChange={set('availableTo')}/></div></div><FormInput className="form-wide" label="Description *" id="equipment-description" as="textarea" rows="4" required minLength="20" value={form.description} onChange={set('description')} placeholder="Describe the machinery, typical uses and any delivery or operator support."/><FormInput className="form-wide" label="Specifications (one per line: Feature: Value)" id="equipment-specs" as="textarea" rows="4" value={form.specs} onChange={set('specs')} placeholder={'Power: 85 HP\\nDrive: 2WD\\nFuel: Diesel'}/></div><div className="form-section-title photo-section-title"><h2>Equipment photos</h2><p>Upload up to 5 images. Images are resized and stored on this device.</p></div><label className="photo-upload"><input type="file" accept="image/*" multiple onChange={addFiles}/><span><UploadCloud/><strong>Add photos</strong><small>JPG or PNG · up to 5 images</small></span></label>{form.images.length>0 && <div className="photo-preview-grid">{form.images.map((image,index)=><div key={index} className="photo-preview"><img src={image} alt={'Equipment preview '+(index+1)}/><button type="button" aria-label={'Remove photo '+(index+1)} onClick={()=>removeImage(index)}><Trash2 size={15}/></button></div>)}</div>}{error&&<p className="form-error" role="alert">{error}</p>}<div className="form-actions"><Button type="submit">{id?'Save changes':'Publish equipment'}</Button><Button to="/owner/equipment" variant="outline">Cancel</Button></div></form></div>
}
