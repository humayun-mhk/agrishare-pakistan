from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, Query
from ..dependencies import repo
from ..schemas import ConversationIn, MessageIn
from ..security import current_user, decode_token
from ..services import notify_users

router = APIRouter(tags=["Chat"])
connections: dict[str, set[WebSocket]] = {}

@router.get("/conversations")
def list_conversations(user=Depends(current_user)):
    rows = [c for c in repo().list("conversations") if user["id"] in c.get("participants", [])]
    rows.sort(key=lambda x: x.get("updatedAt", ""), reverse=True)
    return {"items": rows, "nextCursor": None}

@router.post("/conversations", status_code=201)
def create_conversation(body: ConversationIn, user=Depends(current_user)):
    database = repo(); equipment = database.get("equipment", body.equipmentId)
    if not equipment: raise HTTPException(404, "Equipment not found")
    if user["role"] == "farmer": farmer_id, owner_id = user["id"], equipment["ownerId"]
    else:
        farmer_id, owner_id = body.participantId, user["id"]
        farmer = database.get("users", farmer_id or "")
        if not farmer or farmer.get("role") != "farmer": raise HTTPException(422, "Select a farmer for this conversation")
    if owner_id != equipment["ownerId"] or farmer_id == owner_id: raise HTTPException(403, "Conversation participants do not match this listing")
    found = next((c for c in database.list("conversations") if c.get("equipmentId") == equipment["id"] and set(c.get("participants", [])) == {farmer_id, owner_id}), None)
    if found: return {"conversation": found}
    farmer = database.get("users", farmer_id); owner = database.get("users", owner_id)
    now = datetime.now(timezone.utc).isoformat(); conversation = {"id": "cnv_" + uuid4().hex, "equipmentId": equipment["id"], "equipmentName": equipment["name"], "equipmentImage": (equipment.get("imageUrls") or [None])[0], "farmerName": farmer.get("name", "Farmer") if farmer else "Farmer", "ownerName": owner.get("name", "Equipment Owner") if owner else "Equipment Owner", "participants": [farmer_id, owner_id], "participantA": farmer_id, "participantB": owner_id, "unreadFor": [], "createdAt": now, "updatedAt": now}
    database.put("conversations", conversation["id"], conversation, if_absent=True)
    return {"conversation": conversation}

def _participant(conversation_id, user_id):
    conversation = repo().get("conversations", conversation_id)
    if not conversation: raise HTTPException(404, "Conversation not found")
    if user_id not in conversation.get("participants", []): raise HTTPException(403, "Conversation access denied")
    return conversation

@router.get("/conversations/{conversation_id}/messages")
def list_messages(conversation_id: str, limit: int = Query(default=50, ge=1, le=100), cursor: int = Query(default=0, ge=0), user=Depends(current_user)):
    _participant(conversation_id, user["id"])
    rows = [m for m in repo().list("messages") if m.get("conversationId") == conversation_id]
    rows.sort(key=lambda x: x.get("createdAt", ""))
    return {"items": rows[cursor:cursor+limit], "nextCursor": cursor+limit if cursor+limit < len(rows) else None}

async def _send(conversation, user, text):
    now = datetime.now(timezone.utc).isoformat(); message = {"id": "msg_" + uuid4().hex, "conversationId": conversation["id"], "senderId": user["id"], "senderName": user["name"], "text": text, "createdAt": now, "readBy": [user["id"]]}
    repo().put("messages", message["id"], message, if_absent=True)
    conversation["updatedAt"] = now; conversation["lastMessage"] = text
    conversation["unreadFor"] = list(set([*conversation.get("unreadFor", []), *[pid for pid in conversation["participants"] if pid != user["id"]]]))
    repo().put("conversations", conversation["id"], conversation)
    for socket in tuple(connections.get(conversation["id"], set())):
        try: await socket.send_json({"type": "message", "message": message})
        except Exception: connections.get(conversation["id"], set()).discard(socket)
    notify_users([pid for pid in conversation["participants"] if pid != user["id"]], "New message", f"{user['name']} sent you a message.", "/messages")
    return message

@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def send_message(conversation_id: str, body: MessageIn, user=Depends(current_user)):
    conversation = _participant(conversation_id, user["id"])
    return {"message": await _send(conversation, user, body.text.strip())}

@router.patch("/conversations/{conversation_id}/read", status_code=204)
def mark_read(conversation_id: str, user=Depends(current_user)):
    _participant(conversation_id, user["id"]); database = repo()
    for message in database.list("messages"):
        if message.get("conversationId") == conversation_id and user["id"] not in message.get("readBy", []):
            message["readBy"] = [*message.get("readBy", []), user["id"]]; database.put("messages", message["id"], message)
    conversation = database.get("conversations", conversation_id); conversation["unreadFor"] = [x for x in conversation.get("unreadFor", []) if x != user["id"]]; database.put("conversations", conversation_id, conversation)

@router.websocket("/ws/chat")
async def websocket_chat(socket: WebSocket, conversationId: str, token: str):
    try:
        payload = decode_token(token); user_id = payload["sub"]; user = repo().get("users", user_id)
        conversation = repo().get("conversations", conversationId)
        if not user or int(payload.get("ver", 0)) != int(user.get("tokenVersion", 0)) or not conversation or user_id not in conversation.get("participants", []):
            await socket.close(code=4403); return
    except Exception:
        await socket.close(code=4401); return
    await socket.accept(); connections.setdefault(conversationId, set()).add(socket)
    try:
        while True:
            payload = await socket.receive_json()
            text = str(payload.get("text", "")).strip()
            if not text or len(text) > 2000:
                await socket.send_json({"type": "error", "message": "Message must be between 1 and 2,000 characters"}); continue
            await _send(conversation, user, text)
    except WebSocketDisconnect:
        pass
    finally:
        connections.get(conversationId, set()).discard(socket)
