# Subscription
resource "azurerm_role_assignment" "app_cd_subscription_reader" {
  scope                = data.azurerm_subscription.current.id
  role_definition_name = "Reader"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = "Allow ${var.repository.name} App CD identity to read resources at subscription scope"
}

# Resource Group
resource "azurerm_role_assignment" "app_cd_rgs_deploy" {
  for_each = local.resource_group_ids

  scope              = each.value
  role_definition_id = data.azurerm_role_definition.dx_app_cd_resource_groups.id
  principal_id       = azurerm_user_assigned_identity.app_cd.principal_id
  description        = "Allow ${var.repository.name} App CD identity to apply the DX deploy role at ${each.value} resource group scope"
}

resource "azurerm_role_assignment" "app_cd_tf_rg_blob_contributor" {
  scope                = local.terraform_state_scope
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = var.terraform_state_container_access == null ? "Allow ${var.repository.name} App CD identity to apply changes to the Terraform state file Storage Account scope" : "Allow ${var.repository.name} App CD identity to manage Terraform state at ${local.terraform_state_scope} scope"
}

# Container Registry
locals {
  # App CD may push only under "<owner>/<repository>/" in lowercase, the default image name
  # prefix of the Nx container plugin (derived from the git origin). The registry ID must be
  # known at plan time because azure-role-assignments keys its role assignments on it.
  app_cd_container_registry_prefix = lower("${var.repository.owner}/${var.repository.name}/")
  app_cd_container_registry = var.container_registry_id == null ? [] : [{
    id                  = var.container_registry_id
    role                = "writer"
    repository_prefixes = [local.app_cd_container_registry_prefix]
    description         = "Allow ${var.repository.name} App CD identity to push images to ${local.app_cd_container_registry_prefix} repositories"
  }]
}

module "app_cd_container_registry" {
  count = var.container_registry_id == null ? 0 : 1

  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id       = azurerm_user_assigned_identity.app_cd.principal_id
  subscription_id    = data.azurerm_subscription.current.subscription_id
  container_registry = local.app_cd_container_registry
}
