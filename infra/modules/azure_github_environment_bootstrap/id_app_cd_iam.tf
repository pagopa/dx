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
# Keep this condition identical to the writer condition in the azure_role_assignments
# container_registry submodule; both modules' tests assert the same string.
locals {
  app_cd_container_registry_repository_prefix = "${lower(var.repository.name)}/"
  app_cd_container_registry_writer_actions = [
    "Microsoft.ContainerRegistry/registries/repositories/content/read",
    "Microsoft.ContainerRegistry/registries/repositories/metadata/read",
    "Microsoft.ContainerRegistry/registries/repositories/content/write",
    "Microsoft.ContainerRegistry/registries/repositories/metadata/write",
  ]
  app_cd_container_registry_condition = join("", [
    "((",
    join(" AND ", [for action in local.app_cd_container_registry_writer_actions : "!(ActionMatches{'${action}'})"]),
    ") OR (",
    "@Request[Microsoft.ContainerRegistry/registries/repositories:name] StringStartsWithIgnoreCase '${local.app_cd_container_registry_repository_prefix}'",
    "))",
  ])
}

resource "azurerm_role_assignment" "app_cd_container_registry_writer" {
  count = var.container_registry_id == null ? 0 : 1

  scope                = var.container_registry_id
  role_definition_name = "Container Registry Repository Writer"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = "Allow ${var.repository.name} App CD identity to push images to ${local.app_cd_container_registry_repository_prefix} repositories"
  condition            = local.app_cd_container_registry_condition
  condition_version    = "2.0"
}
