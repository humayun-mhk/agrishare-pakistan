import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, MessageCircle, Search, Send } from 'lucide-react'
import { useAuth } from '../hooks/AuthContext.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { chatService } from '../services/chatService.js'
import { equipmentService } from '../services/equipmentService.js'
function relativeTime(value) { const d=new Date(value); return d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) }
export default function ChatPage() {
  const {user}=useAuth(); const [params]=useSearchParams()
  const [conversations,setConversations]=useState([]); const [selected,setSelected]=useState(null); const [messages,setMessages]=useState([])
  const [query,setQuery]=useState(''); const [draft,setDraft]=useState(''); const [busy,setBusy]=useState(true); const bottom=useRef(null)
  async function refresh() {
    let list=await chatService.listConversations(user)
    const equipmentId=params.get('equipment')
    if(equipmentId){const items=await equipmentService.list();const item=items.find((entry)=>entry.id===equipmentId);if(item){const conversation=await chatService.getOrCreateConversation(user,item);list=await chatService.listConversations(user);setSelected((current)=>current||conversation.id)}}
    setConversations(list)
    setSelected((current)=>current&&list.some((item)=>item.id===current)?current:(list[0]?.id||null))
    setBusy(false)
  }
  useEffect(()=>{refresh();const listener=()=>refresh();window.addEventListener('agrishare:data',listener);return()=>window.removeEventListener('agrishare:data',listener)},[user.id,params])
  useEffect(()=>{if(!selected)return;let active=true;chatService.listMessages(selected,user.id).then((rows)=>{if(active)setMessages(rows)});chatService.markRead(selected,user.id);const disconnect=chatService.connect(selected,(message)=>setMessages((rows)=>rows.some((item)=>item.id===message.id)?rows:[...rows,message]));return()=>{active=false;disconnect?.()}},[selected,user.id,conversations.length])
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'end'})},[messages])
  const active=conversations.find((item)=>item.id===selected)
  const filtered=useMemo(()=>conversations.filter((item)=>(item.equipmentName+' '+(item.farmerName||'')+' '+(item.ownerName||'')).toLowerCase().includes(query.toLowerCase())),[conversations,query])
  async function submit(e){e.preventDefault();if(!draft.trim()||!active)return;const text=draft.trim();setDraft('');await chatService.sendMessage(active.id,user,text);setMessages(await chatService.listMessages(active.id,user.id))}
  if(busy)return <LoadingState label="Loading conversations…"/>
  const otherName=(item)=>user.role==='farmer'?item.ownerName:item.farmerName
  return <div className={'chat-layout '+(active?'chat-has-active':'')}><aside className="chat-sidebar"><div className="chat-list-heading"><span className="eyebrow">Inbox</span><h1>Messages</h1><small>Demo chat · Stored in this browser</small></div><label className="chat-search"><Search size={16}/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search messages"/></label><div className="conversation-list">{filtered.length?filtered.map((item)=><button key={item.id} className={'conversation-item '+(selected===item.id?'active':'')} onClick={()=>setSelected(item.id)}><span className="conversation-avatar">{(otherName(item)||'U').split(' ').map((x)=>x[0]).slice(0,2).join('')}</span><span className="conversation-info"><strong>{otherName(item)}</strong><small>{item.equipmentName}</small><em>{item.lastMessage||'Start a conversation'}</em></span>{(item.unreadFor||[]).includes(user.id)&&<i className="unread-message-dot"/>}</button>):<div className="chat-no-conversations"><MessageCircle/><p>No conversations yet.</p><small>Use “Chat with Owner” from an equipment page to start one.</small></div>}</div></aside><section className="chat-main">{active?<><header className="chat-header"><button className="chat-back" onClick={()=>setSelected(null)} aria-label="Back to conversation list"><ArrowLeft/></button><span className="conversation-avatar">{(otherName(active)||'U').split(' ').map((x)=>x[0]).slice(0,2).join('')}</span><span><strong>{otherName(active)}</strong><small>About {active.equipmentName}</small></span><img src={active.equipmentImage} alt="" className="chat-equipment-thumb"/></header><div className="chat-messages" aria-live="polite">{messages.length?messages.map((message)=><div key={message.id} className={'message-line '+(message.senderId===user.id?'mine':'theirs')}><span className="message-sender">{message.senderId===user.id?'You':message.senderName}</span><p>{message.text}</p><time>{relativeTime(message.createdAt)}</time></div>):<div className="chat-first-message"><MessageCircle/><strong>Start the conversation</strong><span>Ask about availability, delivery or equipment details.</span></div>}<div ref={bottom}/></div><form className="chat-compose" onSubmit={submit}><input aria-label="Write a message" placeholder="Write a message…" value={draft} onChange={(e)=>setDraft(e.target.value)} maxLength="1000"/><button className="button button-primary" disabled={!draft.trim()}><Send size={16}/> Send</button></form></>:<div className="chat-prompt"><MessageCircle/><h2>Choose a conversation</h2><p>Select a conversation from the list or start one from an equipment page.</p></div>}</section></div>
}
