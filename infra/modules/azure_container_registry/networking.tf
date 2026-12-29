resource "azurerm_private_endpoint" "this" {
  count = var.networking == null ? 0 : 1

  name                = local.private_endpoint_name
  location            = local.location
  resource_group_name = var.resource_group_name
  subnet_id           = local.subnet_pep_id

  private_service_connection {
    name                           = local.private_endpoint_name
    private_connection_resource_id = azurerm_container_registry.this.id
    is_manual_connection           = false
    subresource_names              = ["registry"]
  }

  private_dns_zone_group {
    name                 = "private-dns-zone-group"
    private_dns_zone_ids = [local.private_dns_zone_id]
  }

  tags = local.tags
}
