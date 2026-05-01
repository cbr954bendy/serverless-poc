locals {
  name_prefix = "${var.project_name}-${var.environment}-${random_id.suffix.hex}"

  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
    Purpose     = "Serverless API demo"
  }

  static_files = fileset("${path.module}/static", "**/*")

  content_types = {
    css  = "text/css"
    html = "text/html"
    ico  = "image/x-icon"
    js   = "application/javascript"
    json = "application/json"
    png  = "image/png"
    svg  = "image/svg+xml"
    txt  = "text/plain"
  }

  app_url = "https://${aws_cloudfront_distribution.site.domain_name}/"

  runtime_config_js = format("window.APP_CONFIG = %s;\n", jsonencode({
    auth = {
      region           = var.aws_region
      userPoolId       = aws_cognito_user_pool.auth.id
      userPoolClientId = aws_cognito_user_pool_client.web.id
      cognitoDomain    = "https://${aws_cognito_user_pool_domain.auth.domain}.auth.${var.aws_region}.amazoncognito.com"
      redirectUri      = local.app_url
      logoutUri        = local.app_url
      scopes           = ["openid", "email", "profile"]
    }
  }))
}
