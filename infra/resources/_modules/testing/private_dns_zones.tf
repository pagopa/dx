locals {
  private_dns_zone_map = {
    for pair in flatten([
      for value in var.private_dns_zone_names : [
        for test_mode in var.test_modes : {
          key = "${value}-${test_mode}"
          value = {
            private_dns_zone = value
            test_mode        = test_mode
          }
        }
      ]
    ]) : pair.key => pair.value
  }
}

data "azurerm_private_dns_zone" "tests_peps" {
  for_each = toset(var.private_dns_zone_names)

  name                = each.value
  resource_group_name = var.vnet_common.resource_group_name
}

resource "azurerm_private_dns_zone_virtual_network_link" "tests_peps" {
  for_each = local.private_dns_zone_map

  name                  = azurerm_virtual_network.tests[each.value.test_mode].name
  private_dns_zone_id   = data.azurerm_private_dns_zone.tests_peps[each.value.private_dns_zone].id
  virtual_network_id    = azurerm_virtual_network.tests[each.value.test_mode].id
  registration_enabled  = false

  tags = var.tags
}
