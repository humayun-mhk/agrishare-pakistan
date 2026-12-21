from __future__ import annotations

import json
import os
import threading
from decimal import Decimal
from pathlib import Path
from typing import Any
from .config import settings

TABLES = ("users", "equipment", "bookings", "reservations", "favorites", "conversations", "messages", "payments", "reviews", "notifications", "needs")

def _dynamo_safe(value):
    if isinstance(value, float): return Decimal(str(value))
    if isinstance(value, dict): return {key: _dynamo_safe(item) for key, item in value.items()}
    if isinstance(value, list): return [_dynamo_safe(item) for item in value]
    return value


class JsonRepository:
    """Atomic-file development repository; replaceable by DynamoDBRepository."""
    def __init__(self, path: str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self._data = {name: {} for name in TABLES}
        if self.path.exists():
            try:
                loaded = json.loads(self.path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    for name in TABLES:
                        if isinstance(loaded.get(name), dict): self._data[name] = loaded[name]
            except (OSError, json.JSONDecodeError):
                pass

    def _save(self):
        temp = self.path.with_suffix(self.path.suffix + ".tmp")
        temp.write_text(json.dumps(self._data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.replace(temp, self.path)

    def get(self, table: str, key: str) -> dict | None:
        with self.lock:
            value = self._data[table].get(str(key))
            return dict(value) if value else None

    def put(self, table: str, key: str, item: dict, *, if_absent=False) -> dict:
        with self.lock:
            key = str(key)
            if if_absent and key in self._data[table]: raise DuplicateRecord(table, key)
            self._data[table][key] = dict(item)
            self._save()
            return dict(item)

    def delete(self, table: str, key: str) -> None:
        with self.lock:
            self._data[table].pop(str(key), None)
            self._save()

    def list(self, table: str) -> list[dict]:
        with self.lock: return [dict(item) for item in self._data[table].values()]

    def create_booking_if_available(self, booking: dict, days: list[str]) -> None:
        with self.lock:
            reservations = self._data["reservations"]
            conflict = any(f"{booking['equipmentId']}#{day}" in reservations for day in days)
            if conflict: raise DuplicateRecord("reservations", booking["equipmentId"])
            self._data["bookings"][booking["id"]] = dict(booking)
            for day in days:
                key = f"{booking['equipmentId']}#{day}"
                reservations[key] = {"id": key, "equipmentId": booking["equipmentId"], "bookingId": booking["id"], "date": day}
            self._save()

    def record_payment(self, payment: dict, booking: dict) -> None:
        with self.lock:
            key = payment["id"]
            if key in self._data["payments"]: raise DuplicateRecord("payments", key)
            current = self._data["bookings"].get(booking["id"])
            if not current or current.get("status") != "approved": raise DuplicateRecord("bookings", booking["id"])
            self._data["payments"][key] = dict(payment)
            self._data["bookings"][booking["id"]] = dict(booking)
            self._save()

    def record_review(self, review: dict, expected_equipment: dict, equipment: dict, booking_id: str) -> None:
        with self.lock:
            key = review["storageId"]
            if key in self._data["reviews"]: raise DuplicateRecord("reviews", booking_id)
            if equipment["id"] not in self._data["equipment"]: raise DuplicateRecord("equipment", equipment["id"])
            self._data["reviews"][key] = dict(review)
            self._data["equipment"][equipment["id"]] = dict(equipment)
            self._save()

    def release_reservations(self, booking_id: str) -> None:
        with self.lock:
            self._data["reservations"] = {key: val for key, val in self._data["reservations"].items() if val.get("bookingId") != booking_id}
            self._save()


class DynamoDBRepository:
    """Simple bounded-dataset adapter. Each entity table uses id as its partition key."""
    def __init__(self):
        import boto3
        self.client = boto3.resource("dynamodb", region_name=settings.aws_region, endpoint_url=settings.dynamodb_endpoint_url or None)

    def _table(self, name): return self.client.Table(os.environ.get(f"TABLE_{name.upper()}", f"agrishare-{name}"))
    def get(self, table, key):
        response = self._table(table).get_item(Key={"id": str(key)}, ConsistentRead=True)
        return response.get("Item")
    def put(self, table, key, item, *, if_absent=False):
        from boto3.dynamodb.conditions import Attr
        args = {"Item": _dynamo_safe({**item, "id": str(key)})}
        if if_absent: args["ConditionExpression"] = Attr("id").not_exists()
        try: self._table(table).put_item(**args)
        except Exception as exc:
            if exc.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException": raise DuplicateRecord(table, key) from exc
            raise
        return item
    def delete(self, table, key): self._table(table).delete_item(Key={"id": str(key)})
    def list(self, table):
        result = self._table(table).scan(); items = result.get("Items", [])
        while result.get("LastEvaluatedKey"):
            result = self._table(table).scan(ExclusiveStartKey=result["LastEvaluatedKey"]); items.extend(result.get("Items", []))
        return items
    def create_booking_if_available(self, booking: dict, days: list[str]):
        # Reservations are conditionally claimed one by one; failed claims roll back earlier claims.
        claimed = []
        try:
            for day in days:
                key = f"{booking['equipmentId']}#{day}"
                self.put("reservations", key, {"equipmentId": booking["equipmentId"], "bookingId": booking["id"], "date": day}, if_absent=True)
                claimed.append(key)
            self.put("bookings", booking["id"], booking, if_absent=True)
        except Exception:
            for key in claimed: self.delete("reservations", key)
            raise
    def record_payment(self, payment: dict, booking: dict):
        from boto3.dynamodb.types import TypeSerializer
        ser = TypeSerializer(); client = self.client.meta.client
        try:
            client.transact_write_items(TransactItems=[
                {"Put": {"TableName": self._table("payments").name, "Item": {k: ser.serialize(v) for k, v in _dynamo_safe(payment).items()}, "ConditionExpression": "attribute_not_exists(id)"}},
                {"Put": {"TableName": self._table("bookings").name, "Item": {k: ser.serialize(v) for k, v in _dynamo_safe(booking).items()}, "ConditionExpression": "#status = :approved", "ExpressionAttributeNames": {"#status": "status"}, "ExpressionAttributeValues": {":approved": {"S": "approved"}}}},
            ])
        except Exception as exc:
            code = exc.response.get("Error", {}).get("Code")
            if code in {"ConditionalCheckFailedException", "TransactionCanceledException"}: raise DuplicateRecord("payments", payment["id"]) from exc
            raise
    def record_review(self, review: dict, expected_equipment: dict, equipment: dict, booking_id: str):
        from boto3.dynamodb.types import TypeSerializer
        ser = TypeSerializer(); client = self.client.meta.client
        count = int(expected_equipment.get("reviewCount", 0)); avg = float(expected_equipment.get("ratingAverage", 0))
        try:
            client.transact_write_items(TransactItems=[
                {"Put": {"TableName": self._table("reviews").name, "Item": {k: ser.serialize(v) for k, v in _dynamo_safe({**review, "id": review["storageId"]}).items()}, "ConditionExpression": "attribute_not_exists(id)"}},
                {"Put": {"TableName": self._table("equipment").name, "Item": {k: ser.serialize(v) for k, v in _dynamo_safe(equipment).items()}, "ConditionExpression": "(attribute_not_exists(reviewCount) OR reviewCount = :count) AND (attribute_not_exists(ratingAverage) OR ratingAverage = :avg)", "ExpressionAttributeValues": {":count": {"N": str(count)}, ":avg": {"N": str(avg)}}}},
            ])
        except Exception as exc:
            code = exc.response.get("Error", {}).get("Code")
            if code in {"ConditionalCheckFailedException", "TransactionCanceledException"}: raise DuplicateRecord("reviews", booking_id) from exc
            raise
    def release_reservations(self, booking_id):
        for reservation in self.list("reservations"):
            if reservation.get("bookingId") == booking_id: self.delete("reservations", reservation["id"])


class DuplicateRecord(Exception):
    pass

_repo = None
_repo_lock = threading.Lock()

def get_repository():
    global _repo
    if _repo is None:
        with _repo_lock:
            if _repo is None:
                _repo = DynamoDBRepository() if settings.data_backend.lower() == "dynamodb" else JsonRepository(settings.data_file)
    return _repo

def set_repository(repository):
    global _repo
    _repo = repository

class MemoryRepository(JsonRepository):
    def __init__(self):
        self.path = None
        self.lock = threading.RLock()
        self._data = {name: {} for name in TABLES}
    def _save(self): pass
