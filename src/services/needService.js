import { apiRequest, apiConfig } from './apiClient.js'
const KEY='agrishare-needs'
const local=()=>JSON.parse(localStorage.getItem(KEY)||'[]')
const save=(v)=>localStorage.setItem(KEY,JSON.stringify(v))
export const needService={
 async list(city=''){ if(apiConfig.baseUrl){const q=city?`?city=${encodeURIComponent(city)}`:''; return (await apiRequest(`/needs${q}`)).items} return local().filter(n=>!city||n.city===city)},
 async create(payload,user){ if(apiConfig.baseUrl) return (await apiRequest('/needs',{method:'POST',body:payload})).item; const item={id:'need_'+Date.now(),...payload,farmerId:user.id,farmerName:user.name,farmerPhone:user.phone,status:'open',responses:[],createdAt:new Date().toISOString()}; save([item,...local()]); return item},
 async respond(id,payload,user){ if(apiConfig.baseUrl) return (await apiRequest(`/needs/${id}/responses`,{method:'POST',body:payload})).item; const items=local().map(n=>n.id===id?{...n,responses:[...(n.responses||[]),{id:'resp_'+Date.now(),responderName:user.name,responderPhone:user.phone,...payload}]}:n); save(items); return items.find(n=>n.id===id)},
 async remove(id){ if(apiConfig.baseUrl) return apiRequest(`/needs/${id}`,{method:'DELETE'}); save(local().filter(n=>n.id!==id))},
}
