from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Query
from ..dependencies import repo
from ..schemas import PaymentIn, ReviewIn, ReadIn
from ..security import current_user, require_role
from ..services import notify_users
from ..repository import DuplicateRecord

router = APIRouter(tags=["Payments, reviews and notifications"])

@router.post("/bookings/{booking_id}/payments", status_code=201)
def create_payment(booking_id: str, body: PaymentIn, farmer=Depends(require_role("farmer"))):
    database = repo(); booking = database.get("bookings", booking_id)
    if not booking: raise HTTPException(404, "Booking not found")
    if booking["farmerId"] != farmer["id"]: raise HTTPException(403, "Payment access denied")
    idem_key = f"{farmer['id']}#{body.idempotencyKey}"; repeated = database.get("payments", idem_key)
    if repeated: return {"payment": repeated, "booking": booking}
    if booking["status"] != "approved": raise HTTPException(409, "Only approved bookings can be paid")
    now = datetime.now(timezone.utc).isoformat(); cash = body.method == "cash_on_pickup"
    status = "pending_cash" if cash else body.demoOutcome
    payment = {"id": idem_key, "paymentId": "pay_" + uuid4().hex, "bookingId": booking_id, "equipmentName": booking["equipmentName"], "method": body.method, "amountPkr": int(booking["totalPkr"]), "status": "pending_cash" if cash else ("paid" if status == "success" else "failed"), "providerReference": "SIM-" + uuid4().hex[:12].upper(), "createdAt": now, "updatedAt": now}
    next_booking = dict(booking)
    if cash or body.demoOutcome == "success":
        next_booking.update({"status": "confirmed", "paymentStatus": payment["status"], "paymentMethod": body.method, "updatedAt": now})
    else:
        next_booking.update({"paymentStatus": "failed", "paymentMethod": body.method, "updatedAt": now})
    try: database.record_payment(payment, next_booking)
    except DuplicateRecord:
        repeated = database.get("payments", idem_key)
        if repeated: return {"payment": repeated, "booking": database.get("bookings", booking_id)}
        raise HTTPException(409, "Booking payment state changed; reload and try again")
    notify_users([booking["farmerId"], booking["ownerId"]], "Payment update", f"{body.method} payment {payment['status']}.", "/farmer/payments")
    return {"payment": payment, "booking": next_booking}

@router.get("/payments")
def list_payments(user=Depends(current_user), limit: int = Query(default=50, ge=1, le=100)):
    rows = []
    for payment in repo().list("payments"):
        booking = repo().get("bookings", payment.get("bookingId"))
        if booking and user["id"] in {booking["farmerId"], booking["ownerId"]}: rows.append(payment)
    rows.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": rows[:limit], "nextCursor": None}

@router.post("/payments/{payment_id}/cash-received")
def cash_received(payment_id: str, owner=Depends(require_role("owner"))):
    database = repo(); payment = next((p for p in database.list("payments") if p.get("paymentId") == payment_id), None)
    if not payment: raise HTTPException(404, "Payment not found")
    booking = database.get("bookings", payment["bookingId"])
    if not booking or booking["ownerId"] != owner["id"]: raise HTTPException(403, "Only this rental's owner can confirm cash")
    if payment["method"] != "cash_on_pickup" or payment["status"] != "pending_cash": raise HTTPException(409, "Payment is not awaiting cash confirmation")
    now = datetime.now(timezone.utc).isoformat(); payment.update({"status": "paid", "confirmedAt": now, "updatedAt": now}); booking.update({"paymentStatus": "paid", "updatedAt": now})
    database.put("payments", payment["id"], payment); database.put("bookings", booking["id"], booking)
    notify_users([booking["farmerId"]], "Cash payment received", "The equipment owner confirmed your cash payment.", "/farmer/payments")
    return {"payment": payment, "booking": booking}

@router.get("/equipment/{equipment_id}/reviews")
def list_reviews(equipment_id: str, limit: int = Query(default=25, ge=1, le=100), cursor: int = Query(default=0, ge=0)):
    rows = [{**x, "id": x.get("reviewId", x["id"])} for x in repo().list("reviews") if x.get("equipmentId") == equipment_id]
    rows.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    page = rows[cursor:cursor+limit]
    item = repo().get("equipment", equipment_id)
    return {"items": page, "ratingAverage": item.get("ratingAverage", 0) if item else 0, "reviewCount": item.get("reviewCount", 0) if item else 0, "nextCursor": cursor+limit if cursor+limit < len(rows) else None}

@router.get("/reviews")
def list_my_reviews(user=Depends(current_user)):
    rows = []
    for review in repo().list("reviews"):
        booking = repo().get("bookings", review.get("bookingId"))
        if review.get("farmerId") == user["id"] or (booking and booking.get("ownerId") == user["id"]):
            rows.append({**review, "id": review.get("reviewId", review["id"]), "ownerId": booking.get("ownerId") if booking else None, "equipmentName": booking.get("equipmentName") if booking else "Equipment"})
    rows.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": rows, "nextCursor": None}

@router.post("/bookings/{booking_id}/review", status_code=201)
def create_review(booking_id: str, body: ReviewIn, farmer=Depends(require_role("farmer"))):
    database = repo(); booking = database.get("bookings", booking_id)
    if not booking: raise HTTPException(404, "Booking not found")
    if booking["farmerId"] != farmer["id"]: raise HTTPException(403, "Review access denied")
    if booking["status"] != "completed": raise HTTPException(409, "Reviews are available after a completed rental")
    storage_id = "bookingreview#" + booking_id
    if database.get("reviews", storage_id) or any(r.get("bookingId") == booking_id for r in database.list("reviews")): raise HTTPException(409, "This rental already has a review")
    now = datetime.now(timezone.utc).isoformat(); review_id = "rev_" + uuid4().hex; review = {"id": review_id, "reviewId": review_id, "storageId": storage_id, "bookingId": booking_id, "equipmentId": booking["equipmentId"], "farmerId": farmer["id"], "farmerName": farmer["name"], **body.model_dump(), "createdAt": now}
    equipment = database.get("equipment", booking["equipmentId"])
    if equipment:
        old_equipment = dict(equipment); count = int(equipment.get("reviewCount", 0)); mean = float(equipment.get("ratingAverage", 0))
        equipment.update({"reviewCount": count + 1, "ratingAverage": round((mean * count + body.rating) / (count + 1), 2), "updatedAt": now})
        try: database.record_review(review, old_equipment, equipment, booking_id)
        except DuplicateRecord: raise HTTPException(409, "This review conflicted with another update; reload and try again")
        notify_users([equipment["ownerId"]], "New equipment review", f"{farmer['name']} left a {body.rating}-star review.", "/owner/reviews")
    return {"review": review, "ratingAverage": equipment.get("ratingAverage", 0) if equipment else 0, "reviewCount": equipment.get("reviewCount", 0) if equipment else 0}

@router.get("/notifications")
def list_notifications(unreadOnly: bool = False, limit: int = Query(default=50, ge=1, le=100), cursor: int = Query(default=0, ge=0), user=Depends(current_user)):
    rows = [x for x in repo().list("notifications") if x.get("userId") == user["id"] and (not unreadOnly or not x.get("readAt"))]
    rows.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": rows[cursor:cursor+limit], "unreadCount": sum(not x.get("readAt") for x in rows), "nextCursor": cursor+limit if cursor+limit < len(rows) else None}

@router.patch("/notifications/{notification_id}")
def mark_notification(notification_id: str, body: ReadIn, user=Depends(current_user)):
    database = repo(); item = database.get("notifications", notification_id)
    if not item: raise HTTPException(404, "Notification not found")
    if item["userId"] != user["id"]: raise HTTPException(403, "Notification access denied")
    item["readAt"] = datetime.now(timezone.utc).isoformat() if body.read else None; database.put("notifications", notification_id, item)
    return {"notification": item}

@router.post("/notifications/read-all")
def mark_all_read(user=Depends(current_user)):
    database = repo(); count = 0; now = datetime.now(timezone.utc).isoformat()
    for item in database.list("notifications"):
        if item.get("userId") == user["id"] and not item.get("readAt"):
            item["readAt"] = now; database.put("notifications", item["id"], item); count += 1
    return {"updatedCount": count}
