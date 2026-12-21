from datetime import date, timedelta, datetime, timezone
from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse
from ..config import settings
from ..dependencies import repo
from ..schemas import EquipmentIn, EquipmentPatch
from ..security import current_user, require_role

router = APIRouter(tags=["Equipment"])

def public_equipment(item):
    row = dict(item); row.pop("archived", None); return row

@router.get("/equipment")
def list_equipment(q: str | None = None, category: str | None = None, city: str | None = None,
                   minPricePkr: int | None = Query(default=None, ge=0), maxPricePkr: int | None = Query(default=None, ge=0),
                   startDate: date | None = None, endDate: date | None = None, sort: str = "newest",
                   limit: int = Query(default=100, ge=1, le=100), cursor: int = Query(default=0, ge=0)):
    items = [x for x in repo().list("equipment") if not x.get("archived") and x.get("listingStatus") not in {"archived", "deleted"} and x.get("availabilityStatus") != "deleted"]
    if q:
        needle = q.casefold(); items = [x for x in items if needle in " ".join(str(x.get(k, "")) for k in ("name", "brand", "model", "description", "city", "category")).casefold()]
    if category: items = [x for x in items if x.get("category", "").casefold() == category.casefold()]
    if city: items = [x for x in items if city.casefold() in x.get("city", "").casefold()]
    if minPricePkr is not None: items = [x for x in items if x.get("dailyPricePkr", 0) >= minPricePkr]
    if maxPricePkr is not None: items = [x for x in items if x.get("dailyPricePkr", 0) <= maxPricePkr]
    if startDate or endDate:
        if not startDate or not endDate or endDate < startDate: raise HTTPException(422, "Provide a valid startDate and endDate")
        blocked = {(x.get("equipmentId"), x.get("date")) for x in repo().list("reservations")}
        dates = {(startDate + timedelta(days=i)).isoformat() for i in range((endDate-startDate).days + 1)}
        items = [x for x in items if x.get("availabilityStatus") == "available" and not (dates & {day for eq, day in blocked if eq == x["id"]}) and (not x.get("availableFrom") or startDate.isoformat() >= x["availableFrom"]) and (not x.get("availableTo") or endDate.isoformat() <= x["availableTo"])]
    if sort == "price_asc": items.sort(key=lambda x: x.get("dailyPricePkr", 0))
    elif sort == "price_desc": items.sort(key=lambda x: x.get("dailyPricePkr", 0), reverse=True)
    elif sort == "rating": items.sort(key=lambda x: x.get("ratingAverage", 0), reverse=True)
    else: items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    page = items[cursor:cursor + limit]; next_cursor = cursor + limit if cursor + limit < len(items) else None
    return {"items": [public_equipment(x) for x in page], "nextCursor": next_cursor}

@router.post("/equipment", status_code=201)
def create_equipment(body: EquipmentIn, user=Depends(require_role("owner"))):
    from ..services import notify_user
    if body.imageUrls: raise HTTPException(422, "Upload images after creating the listing")
    now = datetime.now(timezone.utc).isoformat(); item = {"id": "eqp_" + uuid4().hex, **body.model_dump(mode="json"), "ownerId": user["id"], "ratingAverage": 0, "reviewCount": 0, "listingStatus": "active", "createdAt": now, "updatedAt": now}
    repo().put("equipment", item["id"], item, if_absent=True)
    for farmer in repo().list("users"):
        if farmer.get("role") == "farmer" and farmer.get("city", "").casefold() == item["city"].casefold(): notify_user(farmer["id"], "New equipment nearby", f"{item['name']} was listed in {item['city']}.", "/explore")
    return {"item": item}

@router.get("/equipment/{equipment_id}")
def get_equipment(equipment_id: str):
    item = repo().get("equipment", equipment_id)
    if not item or item.get("listingStatus") != "active": raise HTTPException(404, "Equipment not found")
    return {"item": public_equipment(item)}

@router.patch("/equipment/{equipment_id}")
def update_equipment(equipment_id: str, body: EquipmentPatch, user=Depends(require_role("owner"))):
    item = repo().get("equipment", equipment_id)
    if not item: raise HTTPException(404, "Equipment not found")
    if item["ownerId"] != user["id"]: raise HTTPException(403, "You do not own this listing")
    patch = body.model_dump(exclude_unset=True, mode="json")
    if "imageUrls" in patch and any(not path.startswith(f"/api/v1/equipment/{equipment_id}/images/") for path in patch["imageUrls"]):
        raise HTTPException(422, "Image references must belong to this equipment listing")
    start = patch.get("availableFrom", item.get("availableFrom")); end = patch.get("availableTo", item.get("availableTo"))
    if start and end and end < start: raise HTTPException(422, "availableTo must be on or after availableFrom")
    updated = {**item, **patch, "updatedAt": datetime.now(timezone.utc).isoformat()}
    repo().put("equipment", equipment_id, updated)
    return {"item": updated}

@router.delete("/equipment/{equipment_id}", status_code=204)
def delete_equipment(equipment_id: str, user=Depends(require_role("owner"))):
    item = repo().get("equipment", equipment_id)
    if not item: raise HTTPException(404, "Equipment not found")
    if item["ownerId"] != user["id"]: raise HTTPException(403, "You do not own this listing")
    if any(b.get("equipmentId") == equipment_id and b.get("status") in {"approved", "confirmed", "in_progress"} for b in repo().list("bookings")):
        raise HTTPException(409, "Active bookings prevent deletion")
    item.update({"listingStatus": "archived", "archived": True, "updatedAt": datetime.now(timezone.utc).isoformat()}); repo().put("equipment", equipment_id, item)

@router.get("/users/me/favorites")
def list_favorites(user=Depends(current_user)):
    return {"items": [x for x in repo().list("favorites") if x.get("userId") == user["id"]], "nextCursor": None}

@router.put("/users/me/favorites/{equipment_id}")
def add_favorite(equipment_id: str, user=Depends(current_user)):
    if not repo().get("equipment", equipment_id): raise HTTPException(404, "Equipment not found")
    key = f"{user['id']}#{equipment_id}"; repo().put("favorites", key, {"id": key, "userId": user["id"], "equipmentId": equipment_id, "createdAt": datetime.now(timezone.utc).isoformat()})
    return {"equipmentId": equipment_id, "saved": True}

@router.delete("/users/me/favorites/{equipment_id}", status_code=204)
def remove_favorite(equipment_id: str, user=Depends(current_user)):
    repo().delete("favorites", f"{user['id']}#{equipment_id}")

@router.post("/equipment/{equipment_id}/images", status_code=201)
async def upload_image(equipment_id: str, image: UploadFile = File(...), user=Depends(require_role("owner"))):
    item = repo().get("equipment", equipment_id)
    if not item: raise HTTPException(404, "Equipment not found")
    if item["ownerId"] != user["id"]: raise HTTPException(403, "You do not own this listing")
    types = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
    if image.content_type not in types: raise HTTPException(415, "Only JPEG, PNG or WebP images are accepted")
    data = await image.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not data or len(data) > settings.max_upload_mb * 1024 * 1024: raise HTTPException(413, "Image exceeds the upload size limit")
    signatures = {"image/jpeg": data.startswith(b"\xff\xd8\xff"), "image/png": data.startswith(b"\x89PNG\r\n\x1a\n"), "image/webp": data.startswith(b"RIFF") and data[8:12] == b"WEBP"}
    if not signatures.get(image.content_type, False): raise HTTPException(415, "Image contents do not match the selected file type")
    ext = types[image.content_type]; name = f"{uuid4().hex}{ext}"
    if settings.s3_bucket:
        import boto3
        boto3.client("s3", region_name=settings.aws_region).put_object(Bucket=settings.s3_bucket, Key=f"equipment/{equipment_id}/{name}", Body=data, ContentType=image.content_type, ServerSideEncryption="AES256")
        url = f"/api/v1/equipment/{equipment_id}/images/{name}"
    else:
        directory = Path(settings.local_upload_dir).resolve() / equipment_id; directory.mkdir(parents=True, exist_ok=True)
        (directory / name).write_bytes(data); url = f"/api/v1/equipment/{equipment_id}/images/{name}"
    item["imageUrls"] = [*item.get("imageUrls", []), url][:8]; item["updatedAt"] = datetime.now(timezone.utc).isoformat(); repo().put("equipment", equipment_id, item)
    return {"url": url, "item": item}

@router.get("/equipment/{equipment_id}/images/{filename}")
def get_image(equipment_id: str, filename: str):
    item = repo().get("equipment", equipment_id)
    path = f"/api/v1/equipment/{equipment_id}/images/{filename}"
    if not item or path not in item.get("imageUrls", []): raise HTTPException(404, "Image not found")
    if settings.s3_bucket:
        import boto3
        from fastapi.responses import RedirectResponse
        url = boto3.client("s3", region_name=settings.aws_region).generate_presigned_url("get_object", Params={"Bucket": settings.s3_bucket, "Key": f"equipment/{equipment_id}/{filename}"}, ExpiresIn=300)
        return RedirectResponse(url)
    local = (Path(settings.local_upload_dir).resolve() / equipment_id / filename).resolve()
    if not local.is_relative_to(Path(settings.local_upload_dir).resolve() / equipment_id): raise HTTPException(404, "Image not found")
    if not local.is_file(): raise HTTPException(404, "Image not found")
    return FileResponse(local)
