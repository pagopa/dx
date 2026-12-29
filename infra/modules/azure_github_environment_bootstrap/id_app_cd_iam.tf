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
  condition          = local.container_registry_conditions.app_cd
  condition_version  = "2.0"
  description        = "Allow ${var.repository.name} App CD identity to apply the DX deploy role at ${each.value} resource group scope, and publish container images only under ${local.container_registry_repository_prefix}"
}

resource "azurerm_role_assignment" "app_cd_tf_rg_blob_contributor" {
  scope                = local.terraform_state_scope
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.app_cd.principal_id
  description          = var.terraform_state_container_access == null ? "Allow ${var.repository.name} App CD identity to apply changes to the Terraform state file Storage Account scope" : "Allow ${var.repository.name} App CD identity to manage Terraform state at ${local.terraform_state_scope} scope"
}
