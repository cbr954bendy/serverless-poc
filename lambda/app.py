import json
import os
import time
import uuid
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Attr


TABLE_NAME = os.environ["TABLE_NAME"]
dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(TABLE_NAME)


def handler(event, context):
    method = event["requestContext"]["http"]["method"]
    path = event.get("rawPath", "")

    if method == "GET" and path == "/api/health":
        return response(200, {"ok": True, "service": "serverless-api-demo"})

    user = authenticated_user(event)

    if not user:
        return response(401, {"message": "Sign in is required for this route."})

    if method == "GET" and path == "/api/items":
        result = table.scan(FilterExpression=Attr("ownerSub").eq(user["sub"]))
        items = sorted(result.get("Items", []), key=lambda item: item["createdAt"], reverse=True)
        return response(200, {"items": items, "user": public_user(user)})

    if method == "POST" and path == "/api/items":
        body = parse_json(event.get("body"))
        text = str(body.get("text", "")).strip()

        if not text:
            return response(400, {"message": "The text field is required."})

        item = {
            "id": str(uuid.uuid4()),
            "text": text[:200],
            "createdAt": int(time.time()),
            "ownerSub": user["sub"],
            "ownerEmail": user.get("email", ""),
        }

        table.put_item(Item=item)
        return response(201, {"item": item})

    if method == "DELETE" and path.startswith("/api/items/"):
        item_id = event.get("pathParameters", {}).get("id") or path.rsplit("/", 1)[-1]
        existing = table.get_item(Key={"id": item_id}).get("Item")

        if not existing:
            return response(404, {"message": "Item not found."})

        if existing.get("ownerSub") != user["sub"]:
            return response(403, {"message": "You can only delete your own items."})

        table.delete_item(Key={"id": item_id})
        return response(200, {"deleted": item_id})

    return response(404, {"message": "Route not found."})


def authenticated_user(event):
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    user_sub = claims.get("sub")

    if not user_sub:
        return None

    return {
        "sub": user_sub,
        "email": claims.get("email", ""),
        "username": claims.get("cognito:username", claims.get("username", "")),
    }


def public_user(user):
    return {
        "email": user.get("email", ""),
        "username": user.get("username", ""),
    }


def parse_json(body):
    if not body:
        return {}

    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return {}


def response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": {
            "content-type": "application/json",
            "access-control-allow-origin": "*",
        },
        "body": json.dumps(body, default=encode_decimal),
    }


def encode_decimal(value):
    if isinstance(value, Decimal):
        return int(value)
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")
