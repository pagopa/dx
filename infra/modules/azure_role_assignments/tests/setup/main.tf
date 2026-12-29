locals {
  naming_config = {
    prefix          = var.environment.prefix
    environment     = var.environment.env_short
    location        = var.environment.location
    domain          = var.environment.domain
    name            = var.environment.app_name
    instance_number = tonumber(var.environment.instance_number)
  }
}

data "azurerm_client_config" "current" {}

resource "azurerm_resource_group" "sut" {
  name     = provider::dx::resource_name(merge(local.naming_config, { resource_type = "resource_group" }))
  location = var.environment.location
  tags     = var.tags
}

# Registry names are global; a random suffix avoids collisions between test runs.
resource "random_string" "registry_suffix" {
  length  = 6
  special = false
  upper   = false
}

resource "azurerm_container_registry" "sut" {
  name                = "${var.environment.prefix}${var.environment.env_short}itn${var.environment.domain}cr${random_string.registry_suffix.result}"
  resource_group_name = azurerm_resource_group.sut.name
  location            = azurerm_resource_group.sut.location
  sku                 = "Premium"

  admin_enabled        = false
  role_assignment_mode = "AbacRepositoryPermissions"

  tags = var.tags
}

resource "azurerm_user_assigned_identity" "sut" {
  name                = provider::dx::resource_name(merge(local.naming_config, { resource_type = "managed_identity" }))
  resource_group_name = azurerm_resource_group.sut.name
  location            = azurerm_resource_group.sut.location
  tags                = var.tags
}

output "container_registry_id" {
  value = azurerm_container_registry.sut.id
}

output "principal_id" {
  value = azurerm_user_assigned_identity.sut.principal_id
}

output "subscription_id" {
  value = data.azurerm_client_config.current.subscription_id
}
