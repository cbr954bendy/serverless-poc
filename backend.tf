terraform {
  backend "s3" {
    bucket       = "cbr-serverless-poc-tfstate"
    key          = "serverless-poc/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
