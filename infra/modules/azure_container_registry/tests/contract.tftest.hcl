variables {
  environment = {
    prefix          = "dx"
    env_short       = "u"
    location        = "italynorth"
    domain          = "core"
    app_name        = "images"
    instance_number = "01"
  }

  tags = {
    CostCenter  = "TS720 - DEV EX"
    Environment = "Uat"
    Owner       = "DevEx"
    Source      = "https://github.com/pagopa/dx/infra/modules/azure_container_registry/tests"
  }

  resource_group_name = "dx-u-itn-core-rg-01"
}

mock_provider "azurerm" {}
mock_provider "dx" {}

override_data {
  target = data.azurerm_private_dns_zone.this
  values = {
    id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/privatelink.azurecr.io"
  }
}

# Unsupported locations and non-numeric instance numbers are rejected by the
# DX provider resource_name function (covered by provider-azure unit tests).

run "rejects_names_over_50_characters" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "u"
      location        = "italynorth"
      domain          = "averyveryverylongdomainname"
      app_name        = "averyverylongappname"
      instance_number = "01"
    }
  }

  expect_failures = [azurerm_container_registry.this]
}

run "accepts_private_endpoint_with_virtual_network" {
  command = plan

  variables {
    networking = {
      virtual_network_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-u-itn-common-vnet-01"
    }
  }

  assert {
    condition     = length(azurerm_private_endpoint.this) == 1
    error_message = "A private endpoint must be created when networking is set"
  }
}
