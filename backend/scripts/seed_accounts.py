"""Seed the four AgriShare owner accounts, each listing the full equipment catalog.

Idempotent: safe to re-run. Users are matched by email and listings by
(ownerId, equipment name); existing records are updated in place, never
duplicated. Works with both the JSON and DynamoDB repository backends.

The shared account password is read from the SEED_DEMO_PASSWORD environment
variable and is never hard-coded or printed:

    SEED_DEMO_PASSWORD='<password>' python scripts/seed_accounts.py
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from datetime import datetime, timezone
from uuid import uuid4

from app.repository import get_repository
from app.security import hash_password

LOCATIONS = ["Mardan", "Swabi", "Katlang", "Peshawar", "Buner"]

ACCOUNTS = [
    {"name": "Ahmed Khan", "email": "ahmed.khan@agrishare.pk", "city": "Mardan", "phone": "+923001110001"},
    {"name": "Bilal Ahmad", "email": "bilal.ahmad@agrishare.pk", "city": "Swabi", "phone": "+923001110002"},
    {"name": "Usman Ali", "email": "usman.ali@agrishare.pk", "city": "Peshawar", "phone": "+923001110003"},
    {"name": "Hamza Khan", "email": "hamza.khan@agrishare.pk", "city": "Buner", "phone": "+923001110004"},
]

# The full project catalog (mirrors src/data/equipment.js). Every account
# lists every item, each with a real photo of that item.
CATALOG = [
    {"name": "Massey Ferguson 385 Tractor", "category": "Tractors", "brand": "Massey Ferguson", "model": "385",
     "description": "Reliable 85 HP tractor, ideal for ploughing, cultivation and hauling. Includes an experienced operator on request.",
     "condition": "Very good", "dailyPricePkr": 12000, "image": "/assets/equipment/mf385-tractor.svg",
     "specifications": {"Power": "85 HP", "Drive": "2WD", "Fuel": "Diesel"}},
    {"name": "New Holland Combine Harvester", "category": "Harvesters", "brand": "New Holland", "model": "TC5.30",
     "description": "High capacity combine harvester for wheat and rice. Flexible daily and acreage based rental options.",
     "condition": "Good", "dailyPricePkr": 28000, "image": "/assets/equipment/combine-harvester.svg",
     "specifications": {"Power": "100 HP", "Crop": "Wheat and rice", "Capacity": "1.5 acres/hour"}},
    {"name": "Diesel Water Pump 6 inch", "category": "Water pumps", "brand": "Honda", "model": "WB30",
     "description": "Dependable diesel water pump for irrigation and drainage. Delivery available locally.",
     "condition": "Good", "dailyPricePkr": 4500, "image": "/assets/equipment/diesel-water-pump.svg",
     "specifications": {"Inlet": "6 inch", "Fuel": "Diesel", "Flow": "High volume"}},
    {"name": "Power Knapsack Sprayer", "category": "Sprayers", "brand": "AgriPro", "model": "AS-768",
     "description": "Well-maintained motorised sprayer suitable for crops and orchards. Fuel and protective equipment supplied separately.",
     "condition": "Very good", "dailyPricePkr": 1800, "image": "/assets/equipment/knapsack-sprayer.svg",
     "specifications": {"Capacity": "25 L", "Engine": "2-stroke", "Reach": "Long-range"}},
    {"name": "13 Row Wheat Seed Drill", "category": "Seed drills", "brand": "Local make", "model": "13-row",
     "description": "Precision 13-row seed drill, tractor mounted. Available for hourly or daily hire with local delivery.",
     "condition": "Good", "dailyPricePkr": 6500, "image": "/assets/equipment/wheat-seed-drill.svg",
     "specifications": {"Rows": "13", "Mount": "Tractor mounted", "Use": "Wheat and grains"}},
    {"name": "Massey Ferguson 240 Tractor", "category": "Tractors", "brand": "Massey Ferguson", "model": "240",
     "description": "Compact 50 HP tractor for light tillage, transport and field preparation. Operator available on request.",
     "condition": "Good", "dailyPricePkr": 9000, "image": "/assets/equipment/mf240-tractor.svg",
     "specifications": {"Power": "50 HP", "Drive": "2WD", "Fuel": "Diesel"}},
    {"name": "Heavy Duty Disc Cultivator", "category": "Cultivators", "brand": "Local make", "model": "9-tine",
     "description": "Field-ready cultivator for soil preparation and weed control.",
     "condition": "Good", "dailyPricePkr": 5500, "image": "/assets/equipment/disc-cultivator.svg",
     "specifications": {"Tines": "9", "Working width": "7 ft", "Hitch": "Three-point"}},
    {"name": "Wheat Thresher with Blower", "category": "Threshers", "brand": "Local make", "model": "TH-12",
     "description": "High-throughput wheat thresher with grain cleaning blower.",
     "condition": "Very good", "dailyPricePkr": 7500, "image": "/assets/equipment/wheat-thresher.svg",
     "specifications": {"Crop": "Wheat", "Capacity": "12 maund/hour", "Drive": "PTO"}},
]

# Small per-owner price variation so listings are not identical clones.
PRICE_FACTORS = [1.0, 0.95, 1.05, 0.9]


def ensure_user(db, account, password, now):
    existing = next((u for u in db.list("users") if u.get("email") == account["email"]), None)
    if existing:
        updated = {**existing, "name": account["name"], "city": account["city"],
                   "phone": account["phone"], "role": "owner",
                   "passwordHash": hash_password(password), "updatedAt": now}
        db.put("users", existing["id"], updated)
        print(f"updated user: {account['email']} ({account['city']})")
        return updated
    reservation = "email#" + account["email"]
    try:
        db.put("users", reservation, {"id": reservation, "emailKey": account["email"]}, if_absent=True)
    except Exception:
        pass  # reservation may already exist from a previous partial run
    user = {"id": "usr_" + uuid4().hex, "name": account["name"], "email": account["email"],
            "phone": account["phone"], "role": "owner", "city": account["city"],
            "passwordHash": hash_password(password), "createdAt": now, "updatedAt": now}
    db.put("users", user["id"], user, if_absent=True)
    print(f"created user: {account['email']} ({account['city']})")
    return user


def listing_city(owner_city, owner_index, item_index):
    """Mostly the owner's city, rotating through all five locations."""
    if item_index % 3 == 2:
        return LOCATIONS[(owner_index + item_index) % len(LOCATIONS)]
    return owner_city


def ensure_listings(db, owner, owner_index, now):
    mine = {item.get("name"): item for item in db.list("equipment") if item.get("ownerId") == owner["id"]}
    for item_index, catalog_item in enumerate(CATALOG):
        price = int(round(catalog_item["dailyPricePkr"] * PRICE_FACTORS[owner_index] / 100.0)) * 100
        fields = {
            "ownerId": owner["id"], "name": catalog_item["name"], "category": catalog_item["category"],
            "brand": catalog_item["brand"], "model": catalog_item["model"],
            "description": catalog_item["description"], "condition": catalog_item["condition"],
            "city": listing_city(owner["city"], owner_index, item_index),
            "dailyPricePkr": price, "availableFrom": None, "availableTo": None,
            "availabilityStatus": "available", "imageUrls": [catalog_item["image"]],
            "specifications": catalog_item["specifications"], "listingStatus": "active",
            "updatedAt": now,
        }
        existing = mine.get(catalog_item["name"])
        if existing:
            db.put("equipment", existing["id"], {**existing, **fields})
            print(f"  updated listing: {catalog_item['name']} in {fields['city']} @ PKR {price}/day")
        else:
            item = {"id": "eqp_" + uuid4().hex, "ratingAverage": 0, "reviewCount": 0,
                    "createdAt": now, **fields}
            db.put("equipment", item["id"], item, if_absent=True)
            print(f"  created listing: {catalog_item['name']} in {fields['city']} @ PKR {price}/day")


def main():
    password = os.environ.get("SEED_DEMO_PASSWORD", "")
    if not password or len(password) < 10:
        raise SystemExit("Set SEED_DEMO_PASSWORD to a password of at least 10 characters; no password is hard-coded.")
    db = get_repository()
    now = datetime.now(timezone.utc).isoformat()
    for owner_index, account in enumerate(ACCOUNTS):
        owner = ensure_user(db, account, password, now)
        ensure_listings(db, owner, owner_index, now)
    print(f"Done: {len(ACCOUNTS)} owner accounts x {len(CATALOG)} listings "
          f"= {len(ACCOUNTS) * len(CATALOG)} listings across {', '.join(LOCATIONS)}.")


if __name__ == "__main__":
    main()
