from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query
from ..dependencies import repo
from ..schemas import BookingIn, StatusIn
from ..security import current_user, optional_current_user, require_role
from ..services import notify_users

router = APIRouter(tags=["Bookings"])
ACTIVE = {"approved", "confirmed", "in_progress"}
TRANSITIONS = {
    "pending": {"approve": ("approved", "owner"), "reject": ("rejected", "owner"), "cancel": ("cancelled", "farmer")},
    "approved": {"cancel": ("cancelled", "farmer")},
    "confirmed": {"start": ("in_progress", "owner")},
    "in_progress": {"complete": ("completed", "owner")},
}

def _dates(start, end): return [(start + timedelta(days=i)).isoformat() for i in range((end-start).days + 1)]

@router.post("/bookings", status_code=201)
def create_booking(body: BookingIn, farmer=Depends(require_role("farmer"))):
    database = repo(); equipment = database.get("equipment", body.equipmentId)
    if not equipment or equipment.get("listingStatus") != "active": raise HTTPException(404, "Equipment not available")
    if equipment["ownerId"] == farmer["id"]: raise HTTPException(400, "You cannot book your own equipment")
    if equipment.get("availabilityStatus") != "available": raise HTTPException(409, "Equipment is unavailable")
    if body.endDate < body.startDate or body.startDate < datetime.now(ZoneInfo("Asia/Karachi")).date(): raise HTTPException(422, "Rental dates must be valid and begin today or later")
    days = (body.endDate-body.startDate).days + 1
    if days > 60: raise HTTPException(422, "Rentals are limited to 60 days per request")
    if equipment.get("availableFrom") and body.startDate.isoformat() < equipment["availableFrom"]: raise HTTPException(409, "Outside listing availability")
    if equipment.get("availableTo") and body.endDate.isoformat() > equipment["availableTo"]: raise HTTPException(409, "Outside listing availability")
    dates = _dates(body.startDate, body.endDate); blocked = {(r.get("equipmentId"), r.get("date")) for r in database.list("reservations")}
    if any((equipment["id"], day) in blocked for day in dates): raise HTTPException(409, "Those dates are already reserved")
    dupe = any(b.get("equipmentId") == equipment["id"] and b.get("farmerId") == farmer["id"] and b.get("startDate") == body.startDate.isoformat() and b.get("endDate") == body.endDate.isoformat() and b.get("status") not in {"rejected", "cancelled"} for b in database.list("bookings"))
    if dupe: raise HTTPException(409, "You already requested these dates")
    owner = database.get("users", equipment["ownerId"])
    now = datetime.now(timezone.utc).isoformat(); booking = {"id": "bkg_" + uuid4().hex, "bookingId": "AS-" + uuid4().hex[:8].upper(), "equipmentId": equipment["id"], "equipmentName": equipment["name"], "equipmentImage": (equipment.get("imageUrls") or [None])[0], "category": equipment["category"], "ownerId": equipment["ownerId"], "ownerName": owner.get("name", "Equipment Owner") if owner else "Equipment Owner", "farmerId": farmer["id"], "farmerName": farmer["name"], "startDate": body.startDate.isoformat(), "endDate": body.endDate.isoformat(), "days": days, "dailyPricePkr": int(equipment["dailyPricePkr"]), "totalPkr": days * int(equipment["dailyPricePkr"]), "status": "pending", "paymentStatus": "unpaid", "paymentMethod": None, "note": body.note, "createdAt": now, "updatedAt": now}
    database.put("bookings", booking["id"], booking, if_absent=True)
    notify_users([equipment["ownerId"]], "New booking request", f"{farmer['name']} requested {equipment['name']}.", "/owner/bookings")
    return {"booking": booking}

@router.get("/bookings")
def list_bookings(status: str | None = None, limit: int = Query(default=50, ge=1, le=100), cursor: int = Query(default=0, ge=0), user=Depends(optional_current_user)):
    if user is None:
        return {"items": [], "nextCursor": None}
    rows = [b for b in repo().list("bookings") if b.get("farmerId") == user["id"] or b.get("ownerId") == user["id"]]
    if status: rows = [b for b in rows if b.get("status") == status]
    rows.sort(key=lambda b: b.get("createdAt", ""), reverse=True); page = rows[cursor:cursor+limit]
    return {"items": page, "nextCursor": cursor+limit if cursor+limit < len(rows) else None}

@router.get("/bookings/{booking_id}")
def get_booking(booking_id: str, user=Depends(current_user)):
    booking = repo().get("bookings", booking_id)
    if not booking: raise HTTPException(404, "Booking not found")
    if user["id"] not in {booking["farmerId"], booking["ownerId"]}: raise HTTPException(403, "Booking access denied")
    return {"booking": booking}

@router.patch("/bookings/{booking_id}/status")
def update_booking_status(booking_id: str, body: StatusIn, user=Depends(current_user)):
    database = repo(); booking = database.get("bookings", booking_id)
    if not booking: raise HTTPException(404, "Booking not found")
    transition = TRANSITIONS.get(booking["status"], {}).get(body.action)
    if not transition: raise HTTPException(409, "Invalid booking status transition")
    next_status, required_role = transition
    if user["role"] != required_role or user["id"] != booking["ownerId" if required_role == "owner" else "farmerId"]:
        raise HTTPException(403, "You cannot change this booking")
    if body.action == "approve":
        equipment = database.get("equipment", booking["equipmentId"])
        if not equipment or equipment.get("availabilityStatus") != "available": raise HTTPException(409, "Equipment is unavailable")
        if any(x.get("equipmentId") == booking["equipmentId"] and x.get("id") != booking_id and x.get("status") in ACTIVE and not (x["endDate"] < booking["startDate"] or x["startDate"] > booking["endDate"]) for x in database.list("bookings")):
            raise HTTPException(409, "Date range overlaps another active booking")
        booking = {**booking, "status": next_status, "updatedAt": datetime.now(timezone.utc).isoformat()}
        try: database.create_booking_if_available(booking, _dates(date.fromisoformat(booking["startDate"]), date.fromisoformat(booking["endDate"])))
        except Exception as exc: raise HTTPException(409, "Date range was reserved by another booking") from exc
    else:
        booking.update({"status": next_status, "updatedAt": datetime.now(timezone.utc).isoformat()}); database.put("bookings", booking_id, booking)
        if next_status in {"cancelled", "rejected"}: database.release_reservations(booking_id)
    recipient = booking["farmerId"] if required_role == "owner" else booking["ownerId"]
    notify_users([recipient], f"Booking {next_status.replace('_',' ')}", f"Your rental for {booking['equipmentName']} is now {next_status.replace('_',' ')}.", "/farmer/bookings")
    return {"booking": booking}
