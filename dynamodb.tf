# DynamoDB is the serverless database. The Lambda stores one small item per demo
# note, and on-demand billing keeps the demo simple because there is no capacity
# planning to explain up front.
resource "aws_dynamodb_table" "items" {
  name         = "${local.name_prefix}-items"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  tags = local.common_tags
}
