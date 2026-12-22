mock_provider "azuread" {}
mock_provider "azurerm" {}
mock_provider "dx" {}

override_data {
  target = data.azurerm_client_config.current
  values = {
    subscription_id = "00000000-0000-0000-0000-000000000000"
    tenant_id       = "11111111-1111-1111-1111-111111111111"
  }
}

override_data {
  target = data.azurerm_subscription.current
  values = {
    id              = "/subscriptions/00000000-0000-0000-0000-000000000000"
    subscription_id = "00000000-0000-0000-0000-000000000000"
    display_name    = "DX Test"
  }
}

variables {
  environment = {
    prefix          = "dx"
    env_short       = "u"
    location        = "italynorth"
    domain          = "modules"
    app_name        = "test"
    instance_number = "01"
  }

  tags = {
    Environment = "Uat"
  }

  vpn_enabled = false
}

run "core_infra_preserves_private_dns_zone_outputs" {
  command = plan

  assert {
    condition     = contains(output.private_dns_zones, "privatelink.vaultcore.azure.net")
    error_message = "The private DNS zone output must continue to include the Key Vault zone."
  }
}

run "core_infra_creates_product_container_registry" {
  command = plan

  assert {
    condition     = output.container_registry.name == "dxuitnmodulestestcr01"
    error_message = "Core must create the product registry named from its environment values."
  }

  assert {
    condition     = output.container_registry.resource_group_name == "dx-u-itn-common-rg-01"
    error_message = "Core must create the registry in the common resource group."
  }

  assert {
    condition     = module.container_registry.sku == "Premium"
    error_message = "Core must create a Premium registry."
  }

  assert {
    condition     = module.container_registry.role_assignment_mode == "AbacRepositoryPermissions"
    error_message = "Core must create the registry with ABAC repository permissions."
  }

  assert {
    condition     = contains(output.private_dns_zones, "privatelink.azurecr.io")
    error_message = "Core must own the privatelink.azurecr.io Private DNS zone."
  }

  assert {
    condition     = module.container_registry.private_endpoint_id != null
    error_message = "Core must create a private endpoint for the registry."
  }
}

run "core_infra_new_log_analytics_workspace_sku" {
  command = plan

  module {
    source = "./modules/log_analytics"
  }

  variables {
    naming_config = {
      prefix      = "dx"
      environment = "u"
      location    = "italynorth"
    }
    resource_group_name = "rg-test"
    location            = "italynorth"
  }

  assert {
    condition     = azurerm_log_analytics_workspace.this.sku == "PerGB2018"
    error_message = "New Log Analytics workspaces must use the PerGB2018 SKU."
  }
}
