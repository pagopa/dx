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

run "rejects_unsupported_location" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "p"
      location        = "northeurope"
      app_name        = "images"
      instance_number = "01"
    }
  }

  expect_failures = [var.environment]
}

run "rejects_non_numeric_instance" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "u"
      location        = "italynorth"
      app_name        = "images"
      instance_number = "one"
    }
  }

  expect_failures = [var.environment]
}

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

run "rejects_private_endpoint_without_subnet_id" {
  command = plan

  variables {
    private_endpoint = {
      subnet_id           = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-u-itn-common-vnet-01"
      private_dns_zone_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/privatelink.azurecr.io"
    }
  }

  expect_failures = [var.private_endpoint]
}

run "rejects_private_endpoint_with_wrong_dns_zone" {
  command = plan

  variables {
    private_endpoint = {
      subnet_id           = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-u-itn-common-vnet-01/subnets/dx-u-itn-pep-snet-01"
      private_dns_zone_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/privatelink.vaultcore.azure.net"
    }
  }

  expect_failures = [var.private_endpoint]
}
