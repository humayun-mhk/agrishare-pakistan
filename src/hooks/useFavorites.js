import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { equipmentService } from '../services/equipmentService.js'
const KEY='agrishare-favorites-anonymous'
function readAnonymous(){try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}}
export function useFavorites(){
 const {user}=useAuth()
 const [favorites,setFavorites]=useState(readAnonymous)
 const [error,setError]=useState('')
 useEffect(()=>{let active=true;if(user)equipmentService.favorites(user.id).then((value)=>{if(active)setFavorites(value)}).catch((issue)=>{if(active)setError(issue.message||'Could not load saved equipment.')});else setFavorites(readAnonymous());return()=>{active=false}},[user?.id])
 const toggleFavorite=useCallback((id)=>{
  setError('')
  if(user){const wasSaved=favorites.includes(id);equipmentService.toggleFavorite(user.id,id).then((saved)=>setFavorites((current)=>saved?[...new Set([...current,id])]:current.filter((value)=>value!==id))).catch((issue)=>setError(issue.message||'Could not update saved equipment.'));return}
  setFavorites((current)=>{const next=current.includes(id)?current.filter((value)=>value!==id):[...current,id];localStorage.setItem(KEY,JSON.stringify(next));return next})
 },[user?.id,favorites])
 return {favorites,toggleFavorite,error}
}
