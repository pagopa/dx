variables {
  environment = {
    prefix          = "dx"
    env_short       = "p"
    location        = "italynorth"
    domain          = "core"
    app_name        = "images"
    instance_number = "1"
  }

  tags = {
    CostCenter     = "TS720 - DEV EX"
    CreatedBy      = "Terraform"
    Environment    = "Prod"
    Owner          = "DevEx"
    Source         = "https://github.com/pagopa/dx/infra/modules/azure_container_registry/tests"
    ManagementTeam = "Developer Experience"
    Test           = "true"
    TestName       = "Azure Container Registry unit tests"
  }

  resource_group_name = "dx-p-itn-core-rg-01"
}

mock_provider "azurerm" {
  mock_resource "azurerm_container_registry" {
    defaults = {
      id           = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-p-itn-core-rg-01/providers/Microsoft.ContainerRegistry/registries/dxpitncoreimagescr01"
      login_server = "dxpitncoreimagescr01-abcdefgh.azurecr.io"
    }
  }
}

run "registry_secure_defaults" {
  command = plan

  assert {
    condition     = azurerm_container_registry.this.name == "dxpitncoreimagescr01"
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
    condition     = output.login_server == "dxpitncoreimagescr01-abcdefgh.azurecr.io"
    error_message = "login_server must be the value returned by Azure, not a derived hostname"
  }

  assert {
    condition     = output.id == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-p-itn-core-rg-01/providers/Microsoft.ContainerRegistry/registries/dxpitncoreimagescr01"
    error_message = "id must expose the registry resource ID"
  }
}

run "domain_is_optional" {
  command = plan

  variables {
    environment = {
      prefix          = "io"
      env_short       = "p"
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
    condition     = azurerm_container_registry.this.name == "dxpitncoreimagescr01"
    error_message = "Short and full location names must produce the same registry name"
  }
}
