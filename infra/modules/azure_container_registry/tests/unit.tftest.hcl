variables {
  environment = {
    prefix          = "dx"
    env_short       = "u"
    location        = "italynorth"
    domain          = "core"
    app_name        = "images"
    instance_number = "1"
  }

  tags = {
    CostCenter  = "TS720 - DEV EX"
    Environment = "Uat"
    Owner       = "DevEx"
    Source      = "https://github.com/pagopa/dx/infra/modules/azure_container_registry/tests"
  }

  resource_group_name = "dx-u-itn-core-rg-01"
}

mock_provider "azurerm" {
  mock_resource "azurerm_container_registry" {
    defaults = {
      id           = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-core-rg-01/providers/Microsoft.ContainerRegistry/registries/dxuitncoreimagescr01"
      login_server = "dxuitncoreimagescr01-abcdefgh.azurecr.io"
    }
  }
}

run "registry_secure_defaults" {
  command = plan

  assert {
    condition     = azurerm_container_registry.this.name == "dxuitncoreimagescr01"
    error_message = "Registry name must follow DX ordering without hyphens"
  }

  assert {
    condition     = azurerm_container_registry.this.sku == "Premium"
    error_message = "Registry must use the Premium SKU"
  }

  assert {
    condition     = azurerm_container_registry.this.role_assignment_mode == "AbacRepositoryPermissions"
    error_message = "Registry must use ABAC repository permissions"
  }

  assert {
    condition     = azurerm_container_registry.this.azuread_authentication_as_arm_policy_enabled == true
    error_message = "Registry must accept ARM-audience tokens for Container Apps image pulls"
  }

  assert {
    condition     = azurerm_container_registry.this.admin_enabled == false && azurerm_container_registry.this.anonymous_pull_enabled == false
    error_message = "Admin user and anonymous pull must be disabled"
  }

  assert {
    condition     = azurerm_container_registry.this.tags["ModuleName"] == "azure_container_registry"
    error_message = "Registry must carry the DX module tags"
  }
}

run "login_server_comes_from_azure" {
  command = apply

  assert {
    condition     = output.login_server == "dxuitncoreimagescr01-abcdefgh.azurecr.io"
    error_message = "login_server must be the value returned by Azure, not a derived hostname"
  }

  assert {
    condition     = output.id == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-core-rg-01/providers/Microsoft.ContainerRegistry/registries/dxuitncoreimagescr01"
    error_message = "id must expose the registry resource ID"
  }
}

run "domain_is_optional" {
  command = plan

  variables {
    environment = {
      prefix          = "io"
      env_short       = "u"
      location        = "westeurope"
      app_name        = "shared-images"
      instance_number = "01"
    }
  }

  assert {
    condition     = azurerm_container_registry.this.name == "iopweusharedimagescr01"
    error_message = "Registry name must skip a missing domain and drop hyphens from app_name"
  }
}

run "registry_maps_short_location" {
  command = plan

  variables {
    environment = merge(var.environment, { location = "itn" })
  }

  assert {
    condition     = azurerm_container_registry.this.location == "italynorth"
    error_message = "Short location codes must map to the Azure region name"
  }

  assert {
    condition     = azurerm_container_registry.this.name == "dxuitncoreimagescr01"
    error_message = "Short and full location names must produce the same registry name"
  }
}

run "private_endpoint_is_optional" {
  command = plan

  assert {
    condition     = length(azurerm_private_endpoint.this) == 0
    error_message = "No private endpoint must be created unless private_endpoint is set"
  }

  assert {
    condition     = azurerm_container_registry.this.public_network_access_enabled
    error_message = "Public network access must stay enabled"
  }
}

run "private_endpoint_keeps_public_access" {
  command = plan

  variables {
    private_endpoint = {
      subnet_id           = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-u-itn-common-vnet-01/subnets/dx-u-itn-pep-snet-01"
      private_dns_zone_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-u-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/privatelink.azurecr.io"
    }
  }

  assert {
    condition     = azurerm_private_endpoint.this[0].name == "dx-u-itn-core-images-cr-pep-01"
    error_message = "Private endpoint name must follow DX naming"
  }

  assert {
    condition     = azurerm_private_endpoint.this[0].subnet_id == var.private_endpoint.subnet_id
    error_message = "Private endpoint must use the given subnet"
  }

  assert {
    condition     = one(azurerm_private_endpoint.this[0].private_service_connection[0].subresource_names) == "registry"
    error_message = "Private endpoint must target the registry subresource"
  }

  assert {
    condition     = one(azurerm_private_endpoint.this[0].private_dns_zone_group[0].private_dns_zone_ids) == var.private_endpoint.private_dns_zone_id
    error_message = "Private endpoint must register in the given Private DNS zone"
  }

  assert {
    condition     = azurerm_container_registry.this.public_network_access_enabled
    error_message = "Public network access must stay enabled with a private endpoint"
  }
}
