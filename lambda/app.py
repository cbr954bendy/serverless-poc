import json
import os
import time
import uuid
from decimal import Decimal

import boto3


TABLE_NAME = os.environ["TABLE_NAME"]
dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(TABLE_NAME)


def handler(event, context):
    method = event["requestContext"]["http"]["method"]
    path = event.get("rawPath", "")

    if method == "GET" and path == "/api/health":
        return response(200, {"ok": True, "service": "serverless-api-demo"})

    if method == "GET" and path == "/api/items":
        result = table.scan()
        items = sorted(result.get("Items", []), key=lambda item: item["createdAt"], reverse=True)
        return response(200, {"items": items})

    if method == "POST" and path == "/api/items":
        body = parse_json(event.get("body"))
        text = str(body.get("text", "")).strip()

        if not text:
            return response(400, {"message": "The text field is required."})

        item = {
            "id": str(uuid.uuid4()),
            "text": text[:200],
            "createdAt": int(time.time()),
        }

        table.put_item(Item=item)
        return response(201, {"item": item})

    if method == "DELETE" and path.startswith("/api/items/"):
        item_id = event.get("pathParameters", {}).get("id") or path.rsplit("/", 1)[-1]
        table.delete_item(Key={"id": item_id})
        return response(200, {"deleted": item_id})

    return response(404, {"message": "Route not found."})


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
