output "cloudfront_url" {
  description = "Public URL for the static UI. CloudFront can take several minutes to finish deploying."
  value       = "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "api_gateway_url" {
  description = "Direct API Gateway endpoint for testing API calls without CloudFront."
  value       = aws_apigatewayv2_api.http.api_endpoint
}

output "dynamodb_table_name" {
  description = "DynamoDB table used by the Lambda."
  value       = aws_dynamodb_table.items.name
}

output "example_create_item" {
  description = "Example curl command that creates an item through API Gateway."
  value       = "curl -X POST ${aws_apigatewayv2_api.http.api_endpoint}/api/items -H 'content-type: application/json' -d '{\"text\":\"Hello from serverless\"}'"
}
