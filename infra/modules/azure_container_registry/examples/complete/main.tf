resource "azurerm_resource_group" "example" {
  name     = "dx-u-itn-example-images-rg-01"
  location = local.environment.location
  tags     = local.tags
}

# Existing core networking: the VNet containing the PEP subnet and the ACR Private DNS zone.
data "azurerm_virtual_network" "common" {
  name                = "dx-u-itn-common-vnet-01"
  resource_group_name = "dx-u-itn-network-rg-01"
}

# Apply this once, in the single state that owns the product registry.
module "container_registry" {
  source  = "pagopa-dx/azure-container-registry/azurerm"
  version = "~> 0.1"

  environment         = local.environment
  resource_group_name = azurerm_resource_group.example.name

  # Optional. Public network access stays enabled for GitHub-hosted release runners.
  networking = {
    virtual_network_id = data.azurerm_virtual_network.common.id
  }

  tags = local.tags
}

resource "azurerm_user_assigned_identity" "release" {
  name                = "dx-u-itn-example-release-id-01"
  location            = local.environment.location
  resource_group_name = azurerm_resource_group.example.name
  tags                = local.tags
}

data "azurerm_client_config" "current" {}

locals {
  # Role assignment keys must be known at plan time, so build the ID from known values.
  registry_id = "/subscriptions/${data.azurerm_client_config.current.subscription_id}/resourceGroups/${azurerm_resource_group.example.name}/providers/Microsoft.ContainerRegistry/registries/${module.container_registry.name}"
}

# The release identity can push only images under pagopa/example/, the default
# <owner>/<repository>/ namespace of the Nx container plugin.
module "release_registry_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id    = azurerm_user_assigned_identity.release.principal_id
  subscription_id = data.azurerm_client_config.current.subscription_id

  container_registry = [{
    id                  = local.registry_id
    role                = "writer"
    repository_prefixes = ["pagopa/example/"]
    description         = "Push example images from the release workflow"
  }]
}
