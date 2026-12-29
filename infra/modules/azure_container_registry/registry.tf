resource "azurerm_container_registry" "this" {
  name                = local.registry_name
  resource_group_name = var.resource_group_name
  location            = local.location
  sku                 = "Premium"

  admin_enabled          = false
  anonymous_pull_enabled = false

  # Kept enabled even with a private endpoint: image builds run on GitHub-hosted runners,
  # because the self-hosted runners cannot run Docker-in-Docker.
  public_network_access_enabled = true

  # Data-plane access (push/pull) comes only from the Container Registry Repository roles,
  # optionally scoped by ABAC conditions. AcrPush, AcrPull, Owner and Contributor grant no
  # image access in this mode.
  role_assignment_mode = "AbacRepositoryPermissions"

  # Accept Entra tokens issued for the ARM audience: Container Apps pull with managed
  # identities using such tokens instead of ACR-audience ones.
  azuread_authentication_as_arm_policy_enabled = true

  tags = local.tags

  lifecycle {
    precondition {
      condition     = can(regex("^[a-z0-9]{5,50}$", local.registry_name))
      error_message = "The generated registry name \"${local.registry_name}\" must contain 5-50 lowercase alphanumeric characters. Shorten environment.domain or environment.app_name."
    }
  }
}
