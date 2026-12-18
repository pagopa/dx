terraform {
  required_version = ">= 1.16.0"

  required_providers {
    azurerm = {
      source = "hashicorp/azurerm"
      # 4.81.0 added role_assignment_mode and azuread_authentication_as_arm_policy_enabled.
      version = ">= 4.81, < 6.0.0"
    }
  }
}
