# One Premium registry per core state, named from the core environment values.
module "container_registry" {
  source  = "pagopa-dx/azure-container-registry/azurerm"
  version = "~> 0.1"

  environment         = var.environment
  resource_group_name = azurerm_resource_group.common.name

  # Core owns the VNet/PEP subnet and the privatelink.azurecr.io zone; public access
  # stays enabled in the registry module for GitHub-hosted release runners.
  networking = {
    virtual_network_id = module.network.vnet.id
  }

  tags = local.tags
}
