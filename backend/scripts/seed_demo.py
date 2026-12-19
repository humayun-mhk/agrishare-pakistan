import os
from datetime import datetime, timezone
from uuid import uuid4
from app.config import settings
from app.repository import get_repository
from app.security import hash_password

def main():
    password = os.getenv("SEED_DEMO_PASSWORD")
    if not password or len(password) < 10:
        raise SystemExit("Set SEED_DEMO_PASSWORD to a password of at least 10 characters; no demo password is hard-coded.")
    db = get_repository(); now = datetime.now(timezone.utc).isoformat(); users = []
    for role, name, email, city in [("farmer", "Amina Khan", "farmer@agrishare.pk", "Mardan"), ("owner", "Muhammad Aslam", "owner@agrishare.pk", "Mardan")]:
        old = next((u for u in db.list("users") if u.get("email") == email), None)
        if old: users.append(old); print(f"exists: {email}"); continue
        reservation = "email#" + email
        try: db.put("users", reservation, {"id":reservation,"emailKey":email}, if_absent=True)
        except Exception as exc: raise SystemExit(f"Could not reserve demo email {email}: {exc}")
        user = {"id":"usr_"+uuid4().hex,"name":name,"email":email,"phone":"+923001234567","role":role,"city":city,"passwordHash":hash_password(password),"createdAt":now,"updatedAt":now}
        db.put("users", user["id"], user, if_absent=True); users.append(user); print(f"created: {email}")
    owner = next(x for x in users if x["role"] == "owner")
    if not any(x.get("ownerId") == owner["id"] for x in db.list("equipment")):
        item={"id":"eqp_"+uuid4().hex,"ownerId":owner["id"],"name":"Massey Ferguson 385 Tractor","category":"Tractors","brand":"Massey Ferguson","model":"385","description":"Seed listing for local development and API testing.","condition":"Good","city":"Mardan","dailyPricePkr":18000,"availableFrom":None,"availableTo":None,"availabilityStatus":"available","imageUrls":["/assets/equipment/mf385-tractor.svg"],"specifications":{"Power":"85 HP"},"ratingAverage":0,"reviewCount":0,"listingStatus":"active","createdAt":now,"updatedAt":now}
        db.put("equipment",item["id"],item,if_absent=True);print("created: sample tractor")

if __name__ == "__main__": main()
