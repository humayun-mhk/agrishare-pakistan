import { Tractor } from 'lucide-react'
import { Link } from 'react-router-dom'
export default function Brand({ light = false }) { return <Link to="/" className={'brand ' + (light ? 'brand-light' : '')} aria-label="AgriShare home"><span className="brand-mark"><Tractor size={24} strokeWidth={2.1}/></span><span>Agri<span>Share</span></span></Link> }
