variable "aws_region" {
  description = "AWS region where the demo resources will be created."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Short name used to prefix demo resources."
  type        = string
  default     = "serverless-api-demo"
}

variable "environment" {
  description = "Environment label for tags and resource names."
  type        = string
  default     = "demo"
}
