module "container_registry" {
  source  = "pagopa-dx/azure-container-registry/azurerm"
  version = "~> 0.1"

  environment         = var.environment
  resource_group_name = azurerm_resource_group.common.name

  tags = local.tags
}
