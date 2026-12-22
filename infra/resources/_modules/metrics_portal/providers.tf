terraform {
  required_version = ">= 1.16.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 5.0"
    }
    dx = {
      source = "pagopa-dx/azure"
    }
    random = {
      source  = "hashicorp/random"
      version = ">= 3.0"
    }
  }
}
