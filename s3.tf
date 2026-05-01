# S3 stores static files, and CloudFront serves those files while routing /api/*
# to API Gateway. That lets the browser call relative URLs like /api/items.
resource "aws_s3_bucket" "site" {
  bucket = "${local.name_prefix}-site"

  tags = local.common_tags
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket = aws_s3_bucket.site.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_object" "static" {
  for_each = local.static_files

  bucket        = aws_s3_bucket.site.id
  key           = each.value
  source        = "${path.module}/static/${each.value}"
  etag          = filemd5("${path.module}/static/${each.value}")
  content_type  = lookup(local.content_types, lower(regex("[^.]+$", each.value)), "application/octet-stream")
  cache_control = "no-store"
}

resource "aws_s3_object" "runtime_config" {
  bucket        = aws_s3_bucket.site.id
  key           = "config.js"
  content       = local.runtime_config_js
  content_type  = "application/javascript"
  cache_control = "no-store"
  etag          = md5(local.runtime_config_js)
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowCloudFrontReadOnly"
        Effect = "Allow"
        Principal = {
          Service = "cloudfront.amazonaws.com"
        }
        Action   = "s3:GetObject"
        Resource = "${aws_s3_bucket.site.arn}/*"
        Condition = {
          StringEquals = {
            "AWS:SourceArn" = aws_cloudfront_distribution.site.arn
          }
        }
      }
    ]
  })
}
