terraform {
  required_version = ">= 1.16.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.70"
    }

    azuread = {
      source  = "hashicorp/azuread"
      version = "~> 2.0"
    }

    azuredx = {
      source  = "pagopa-dx/azure"
      version = "~> 0.12"
    }

    azapi = {
      source  = "Azure/azapi"
      version = "~> 2.9"
    }

    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }

    awscc = {
      source  = "hashicorp/awscc"
      version = "~> 1.0"
    }

    awsdx = {
      source  = "pagopa-dx/aws"
      version = "~> 0.1"
    }
  }

  backend "azurerm" {
    resource_group_name  = "dx-p-itn-tfstate-rg-01"
    storage_account_name = "dxpitntfstatest01"
    container_name       = "terraform-state"
    key                  = "dx.resources.prod.tfstate"
    use_azuread_auth     = true
  }
}

# Default provider configuration
provider "azurerm" {
  features {}
  storage_use_azuread = true
}

provider "azuredx" {}

provider "azapi" {}

provider "aws" {
  region = "eu-south-1"

  default_tags {
    tags = local.tags
  }
}

provider "aws" {
  alias  = "eu-central-1"
  region = "eu-central-1"

  default_tags {
    tags = local.tags
  }
}

provider "awscc" {
  alias  = "eu-central-1"
  region = "eu-central-1"
}

provider "awsdx" {}
