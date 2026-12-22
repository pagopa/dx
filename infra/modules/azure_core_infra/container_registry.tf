# One Premium registry per core state, named from the core environment values.
module "container_registry" {
  source  = "pagopa-dx/azure-container-registry/azurerm"
  version = "~> 0.1"

  environment         = var.environment
  resource_group_name = azurerm_resource_group.common.name

  # Core owns the private endpoint subnet and the privatelink.azurecr.io zone; public access
  # stays enabled in the registry module for GitHub-hosted release runners.
  private_endpoint = {
    subnet_id           = module.network.pep_snet.id
    private_dns_zone_id = module.dns.private_dns_zones.acr.id
  }

  tags = local.tags
}
