from datetime import datetime, timezone
import json
import logging
from uuid import uuid4
from .repository import get_repository
from .config import settings

def notify_user(user_id: str, title: str, body: str, href: str):
    now = datetime.now(timezone.utc).isoformat(); key = "ntf_" + uuid4().hex
    get_repository().put("notifications", key, {"id": key, "userId": user_id, "title": title, "body": body, "href": href, "readAt": None, "createdAt": now})
    try: endpoint = json.loads(settings.sns_user_endpoints).get(user_id)
    except (json.JSONDecodeError, AttributeError): endpoint = None
    if endpoint:
        import boto3
        try: boto3.client("sns", region_name=settings.aws_region).publish(TargetArn=endpoint, Subject=title[:100], Message=f"{title}\n{body}\nOpen AgriShare: {href}")
        except Exception: logging.getLogger("agrishare.notifications").exception("SNS delivery failed user_id=%s", user_id)

def notify_users(user_ids, title, body, href):
    for user_id in set(user_ids): notify_user(user_id, title, body, href)
