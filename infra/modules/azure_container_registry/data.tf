data "azurerm_private_dns_zone" "this" {
  count = var.networking == null ? 0 : 1

  name                = "privatelink.azurecr.io"
  resource_group_name = coalesce(var.networking.private_dns_zone_resource_group_name, local.vnet_resource_group_name)
}
