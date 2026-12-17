# Dedicated identity shared by the Container App and the scheduled import job.
# Keeping it independent from the Container App Environment lets both workloads
# read their Key Vault references while Azure provisions them.
resource "azurerm_user_assigned_identity" "this" {
  name                = provider::dx::resource_name(merge(var.environment, { resource_type = "managed_identity" }))
  location            = var.environment.location
  resource_group_name = var.resource_group_name

  tags = var.tags
}

# Grant the metrics portal identity permission to read secrets from Key Vault.
# This is required to provision Key Vault references in Container App secrets.
module "container_app_key_vault_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.0"

  principal_id    = azurerm_user_assigned_identity.this.principal_id
  subscription_id = local.key_vault_subscription_id

  key_vault = [
    {
      name                = local.key_vault_name
      resource_group_name = local.key_vault_resource_group_name
      description         = "Allow the DX Metrics managed identity to read secrets from Key Vault."
      roles = {
        secrets = "reader"
      }
    }
  ]
}
