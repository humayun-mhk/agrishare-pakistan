from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query
from ..dependencies import repo
from ..schemas import NeedIn, NeedResponseIn
from ..security import current_user

router = APIRouter(tags=["Farmer Needs"])

def _now(): return datetime.now(timezone.utc).isoformat()

@router.get("/needs")
def list_needs(city: str | None = None, q: str | None = None, limit: int = Query(default=100, ge=1, le=100)):
    items = [x for x in repo().list("needs") if x.get("status", "open") == "open"]
    if city: items = [x for x in items if x.get("city", "").casefold() == city.casefold()]
    if q:
        needle = q.casefold()
        items = [x for x in items if needle in " ".join(str(x.get(k, "")) for k in ("title", "itemNeeded", "description", "city")).casefold()]
    items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": items[:limit], "nextCursor": None}

@router.post("/needs", status_code=201)
def create_need(body: NeedIn, user=Depends(current_user)):
    item = {"id": "need_" + uuid4().hex, **body.model_dump(mode="json"),
            "farmerId": user["id"], "farmerName": user.get("name", ""), "farmerPhone": user.get("phone", ""),
            "status": "open", "responses": [], "createdAt": _now(), "updatedAt": _now()}
    repo().put("needs", item["id"], item, if_absent=True)
    return {"item": item}

@router.get("/needs/{need_id}")
def get_need(need_id: str):
    item = repo().get("needs", need_id)
    if not item: raise HTTPException(404, "Need post not found")
    return {"item": item}

@router.post("/needs/{need_id}/responses", status_code=201)
def respond_to_need(need_id: str, body: NeedResponseIn, user=Depends(current_user)):
    item = repo().get("needs", need_id)
    if not item or item.get("status", "open") != "open": raise HTTPException(404, "Need post not found")
    if item["farmerId"] == user["id"]: raise HTTPException(403, "You cannot respond to your own need post")
    response = {"id": "resp_" + uuid4().hex, "responderId": user["id"], "responderName": user.get("name", ""),
                "responderPhone": user.get("phone", ""), "message": body.message,
                "offeredPricePkr": body.offeredPricePkr, "createdAt": _now()}
    item["responses"] = [*item.get("responses", []), response]; item["updatedAt"] = _now()
    repo().put("needs", need_id, item)
    return {"item": item, "response": response}

@router.delete("/needs/{need_id}", status_code=204)
def delete_need(need_id: str, user=Depends(current_user)):
    item = repo().get("needs", need_id)
    if not item: raise HTTPException(404, "Need post not found")
    if item["farmerId"] != user["id"]: raise HTTPException(403, "You do not own this need post")
    repo().delete("needs", need_id)
