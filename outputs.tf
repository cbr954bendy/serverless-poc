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

output "cognito_user_pool_id" {
  description = "Cognito user pool that authenticates demo users."
  value       = aws_cognito_user_pool.auth.id
}

output "cognito_user_pool_client_id" {
  description = "Browser app client used by the static frontend."
  value       = aws_cognito_user_pool_client.web.id
}

output "cognito_hosted_ui_login_url" {
  description = "Hosted UI login URL for the generated Cognito app client."
  value       = "https://${aws_cognito_user_pool_domain.auth.domain}.auth.${var.aws_region}.amazoncognito.com/oauth2/authorize?client_id=${aws_cognito_user_pool_client.web.id}&response_type=code&scope=openid+email+profile&redirect_uri=${urlencode(local.app_url)}"
}
