# Subscription
resource "azurerm_role_assignment" "app_cd_subscription_reader" {
  scope                = data.azurerm_subscription.current.id
  role_definition_name = "Reader"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = "Allow ${var.repository.name} App CD identity to read resources at subscription scope"
}

resource "azurerm_role_assignment" "app_cd_acr_push" {
  count = var.acr_registry_id == null ? 0 : 1

  scope                = var.acr_registry_id
  role_definition_name = "AcrPush"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = "Allow ${var.repository.name} App CD identity to publish container images"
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
