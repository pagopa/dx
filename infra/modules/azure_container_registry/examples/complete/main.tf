resource "azurerm_resource_group" "example" {
  name     = "dx-p-itn-example-images-rg-01"
  location = local.environment.location
  tags     = local.tags
}

# Apply this once, in the single state that owns the product registry.
module "container_registry" {
  source = "../.."

  environment         = local.environment
  resource_group_name = azurerm_resource_group.example.name
  tags                = local.tags
}

resource "azurerm_user_assigned_identity" "release" {
  name                = "dx-p-itn-example-release-id-01"
  location            = local.environment.location
  resource_group_name = azurerm_resource_group.example.name
  tags                = local.tags
}

data "azurerm_client_config" "current" {}

locals {
  # Role assignment keys must be known at plan time, so build the ID from known values.
  registry_id = "/subscriptions/${data.azurerm_client_config.current.subscription_id}/resourceGroups/${azurerm_resource_group.example.name}/providers/Microsoft.ContainerRegistry/registries/${module.container_registry.name}"
}

# The release identity can push only repositories under example/.
module "release_registry_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id    = azurerm_user_assigned_identity.release.principal_id
  subscription_id = data.azurerm_client_config.current.subscription_id

  container_registry = [{
    id                  = local.registry_id
    role                = "writer"
    repository_prefixes = ["example/"]
    description         = "Push example images from the release workflow"
  }]
}
