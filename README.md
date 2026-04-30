# Serverless API Demo on AWS

This is a deliberately small Terraform project that shows how a browser-based app can talk to a serverless API:

1. CloudFront serves the static files from a private S3 bucket.
2. Browser requests to `/api/*` are routed by CloudFront to API Gateway.
3. API Gateway invokes one Lambda function.
4. Lambda reads and writes notes in DynamoDB.

The code is intentionally flat and explicit so it is easy to teach from.

## Files

- `main.tf` creates DynamoDB, Lambda, API Gateway, S3, and CloudFront.
- `lambda/app.py` handles `GET`, `POST`, and `DELETE` API requests.
- `static/index.html`, `static/styles.css`, and `static/app.js` are the demo UI.
- `outputs.tf` prints the URLs and a sample `curl` command.

## Deploy

You need AWS credentials available in your shell first, such as through `aws configure`, AWS SSO, or environment variables.

```bash
terraform init
terraform apply
```

CloudFront can take several minutes to deploy. When Terraform finishes, open the `cloudfront_url` output.

## Try The API Directly

```bash
curl "$(terraform output -raw api_gateway_url)/api/health"
curl "$(terraform output -raw api_gateway_url)/api/items"
curl -X POST "$(terraform output -raw api_gateway_url)/api/items" \
  -H "content-type: application/json" \
  -d '{"text":"Hello from serverless"}'
```

## Cleanup

```bash
terraform destroy
```

## Teaching Notes

- S3 and CloudFront are responsible for static delivery.
- API Gateway is the HTTP contract: method plus path maps to backend behavior.
- Lambda is compute that starts only when called.
- DynamoDB is managed storage with no server to provision.
- Terraform is the repeatable recipe that creates and connects all of it.
