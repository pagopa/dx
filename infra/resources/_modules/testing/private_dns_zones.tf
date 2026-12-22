locals {
  private_dns_zone_names_by_id = { for id in var.private_dns_zone_ids : id => provider::azurerm::parse_resource_id(id)["resource_name"] }

  private_dns_zone_map = {
    for pair in flatten([
      for id, name in local.private_dns_zone_names_by_id : [
        for test_mode in var.test_modes : {
          key = "${name}-${test_mode}"
          value = {
            private_dns_zone_id = id
            test_mode           = test_mode
          }
        }
      ]
    ]) : pair.key => pair.value
  }
}

resource "azurerm_private_dns_zone_virtual_network_link" "tests_peps" {
  for_each = local.private_dns_zone_map

  name                 = azurerm_virtual_network.tests[each.value.test_mode].name
  private_dns_zone_id  = each.value.private_dns_zone_id
  virtual_network_id   = azurerm_virtual_network.tests[each.value.test_mode].id
  registration_enabled = false

  tags = var.tags
}
