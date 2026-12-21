import argparse
import os
import boto3
from botocore.exceptions import ClientError

TABLES = {
    "users": [("EmailIndex", "email", None)],
    "equipment": [("OwnerCreatedIndex", "ownerId", "createdAt"), ("LocationCategoryIndex", "city", "category")],
    "bookings": [("FarmerCreatedIndex", "farmerId", "createdAt"), ("OwnerCreatedIndex", "ownerId", "createdAt"), ("EquipmentStartIndex", "equipmentId", "startDate")],
    "reservations": [("EquipmentDateIndex", "equipmentId", "date")],
    "favorites": [("UserCreatedIndex", "userId", "createdAt")],
    "conversations": [("ParticipantAIndex", "participantA", "updatedAt"), ("ParticipantBIndex", "participantB", "updatedAt")],
    "messages": [("ConversationCreatedIndex", "conversationId", "createdAt")],
    "payments": [("BookingCreatedIndex", "bookingId", "createdAt")],
    "reviews": [("EquipmentCreatedIndex", "equipmentId", "createdAt"), ("FarmerBookingIndex", "farmerId", "bookingId")],
    "notifications": [("UserCreatedIndex", "userId", "createdAt")],
    "needs": [("FarmerCreatedIndex", "farmerId", "createdAt"), ("CityCreatedIndex", "city", "createdAt")],
}

def main():
    parser = argparse.ArgumentParser(description="Create missing AgriShare DynamoDB tables; existing tables are never deleted.")
    parser.add_argument("--endpoint", default=os.getenv("DYNAMODB_ENDPOINT_URL", "http://localhost:8001"))
    parser.add_argument("--region", default=os.getenv("AWS_REGION", "ap-southeast-1"))
    parser.add_argument("--local", action="store_true", help="Use local DynamoDB test credentials")
    args = parser.parse_args()
    client = boto3.client("dynamodb", region_name=args.region, endpoint_url=args.endpoint or None,
                          **({"aws_access_key_id":"local", "aws_secret_access_key":"local"} if args.local or args.endpoint else {}))
    known = set(client.list_tables().get("TableNames", []))
    for entity, indexes in TABLES.items():
        name = os.getenv(f"TABLE_{entity.upper()}", f"agrishare-{entity}")
        if name in known:
            print(f"exists: {name}"); continue
        attributes = {"id": "S"}
        gsis = []
        for index, partition, sort in indexes:
            attributes[partition] = "S"
            key_schema = [{"AttributeName": partition, "KeyType": "HASH"}]
            if sort:
                attributes[sort] = "S"; key_schema.append({"AttributeName": sort, "KeyType": "RANGE"})
            gsis.append({"IndexName": index, "KeySchema": key_schema, "Projection": {"ProjectionType": "ALL"}})
        client.create_table(TableName=name,
            AttributeDefinitions=[{"AttributeName": k, "AttributeType": v} for k, v in attributes.items()],
            KeySchema=[{"AttributeName":"id", "KeyType":"HASH"}],
            BillingMode="PAY_PER_REQUEST", GlobalSecondaryIndexes=gsis,
            Tags=[{"Key":"Project", "Value":"AgriShare"},{"Key":"ManagedBy", "Value":"agrishare-init-script"}])
        client.get_waiter("table_exists").wait(TableName=name)
        print(f"created: {name}")

if __name__ == "__main__": main()
