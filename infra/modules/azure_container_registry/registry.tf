resource "azurerm_container_registry" "this" {
  name                = local.registry_name
  resource_group_name = var.resource_group_name
  location            = var.environment.location
  sku                 = "Premium"

  admin_enabled          = false
  anonymous_pull_enabled = false

  # Legacy AcrPull and AcrPush are not honored in this mode; use the Container Registry Repository roles.
  role_assignment_mode = "AbacRepositoryPermissions"

  # Container Apps managed identities authenticate with ARM-audience tokens.
  azuread_authentication_as_arm_policy_enabled = true

  tags = local.tags

  lifecycle {
    precondition {
      condition     = can(regex("^[a-z0-9]{5,50}$", local.registry_name))
      error_message = "The generated registry name \"${local.registry_name}\" must contain 5-50 lowercase alphanumeric characters. Shorten environment.domain or environment.app_name."
    }
  }
}
