# Serverless API Demo on AWS

This is a deliberately small Terraform project that shows how a browser-based app can talk to a serverless API:

1. CloudFront serves the static files from a private S3 bucket.
2. Cognito signs users in with the Hosted UI and returns browser tokens.
3. Browser requests to `/api/*` are routed by CloudFront to API Gateway.
4. API Gateway validates the Cognito JWT before invoking Lambda.
5. Lambda reads and writes user-scoped notes in DynamoDB.

The code is intentionally flat and explicit so it is easy to teach from.

## Architecture

```mermaid
flowchart LR
  browser["Browser UI"]
  cloudfront["CloudFront"]
  s3["Private S3 bucket\nstatic HTML, CSS, JS"]
  cognito["Cognito Hosted UI\nsign-up and sign-in"]
  api["API Gateway\n/api/* routes"]
  authorizer["JWT authorizer"]
  lambda["Lambda API handler"]
  dynamodb["DynamoDB notes table"]

  browser -->|"Load app"| cloudfront
  cloudfront -->|"Read static assets"| s3
  browser -->|"Sign in"| cognito
  cognito -->|"Authorization code + tokens"| browser
  browser -->|"Bearer token API request"| cloudfront
  cloudfront -->|"Forward /api/*"| api
  api -->|"Validate token"| authorizer
  authorizer -->|"Check issuer and audience"| cognito
  api -->|"Invoke with verified claims"| lambda
  lambda -->|"Read/write user-scoped notes"| dynamodb
```

## Files

- `*.tf` files define the AWS resources by service, such as `api.tf`, `cognito.tf`, `cloudfront.tf`, `lambda.tf`, and `s3.tf`.
- `lambda/app.py` handles `GET`, `POST`, and `DELETE` API requests.
- `static/index.html`, `static/styles.css`, and `static/app.js` are the demo UI.
- `outputs.tf` prints the app, API, and Cognito URLs.

## Deploy

You need AWS credentials available in your shell first, such as through `aws configure`, AWS SSO, or environment variables.

This project uses an S3 remote backend with native S3 state locking. The backend bucket must exist before `terraform init` runs.

```bash
terraform init
terraform apply
```

CloudFront can take several minutes to deploy. When Terraform finishes, open the `cloudfront_url` output.

## Try The API Directly

```bash
curl "$(terraform output -raw api_gateway_url)/api/health"
```

The item routes require a Cognito ID token. The easiest path is to open the `cloudfront_url`, sign in, and use the UI. To call the protected routes manually, pass a valid token from Cognito:

```bash
curl "$(terraform output -raw api_gateway_url)/api/items" \
  -H "authorization: Bearer $ID_TOKEN"

curl -X POST "$(terraform output -raw api_gateway_url)/api/items" \
  -H "authorization: Bearer $ID_TOKEN" \
  -H "content-type: application/json" \
  -d '{"text":"Hello from serverless"}'
```

## Cleanup

```bash
terraform destroy
```

## Teaching Notes

- S3 and CloudFront are responsible for static delivery.
- Cognito is the identity provider: it handles sign-up, sign-in, and token issuance.
- API Gateway is the HTTP contract and authorization boundary.
- Lambda is compute that starts only when called and trusts API Gateway's verified claims.
- DynamoDB is managed storage with no server to provision; this demo stores each note with an owner.
- Terraform is the repeatable recipe that creates and connects all of it.
