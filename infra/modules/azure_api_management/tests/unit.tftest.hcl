variables {
  environment = {
    prefix          = "dx"
    env_short       = "d"
    location        = "italynorth"
    domain          = "modules"
    app_name        = "test"
    instance_number = "01"
  }

  tags = {
    CostCenter  = "TS000 - Tecnologia e Servizi"
    Environment = "Dev"
    Owner       = "DevEx"
    Source      = "https://github.com/pagopa/dx/infra/modules/azure_api_management/tests"
    Test        = "true"
    TestName    = "Azure API Management unit tests"
  }

  resource_group_name        = "rg-test"
  use_case                   = "cost_optimized"
  publisher_email            = "example@pagopa.it"
  publisher_name             = "Example Publisher"
  log_analytics_workspace_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-observability/providers/Microsoft.OperationalInsights/workspaces/law-test"

  virtual_network = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-d-itn-common-vnet-01"
}

mock_provider "azurerm" {}
mock_provider "dx" {}
override_data {
  target = data.azurerm_application_insights.this
  values = {
    id                = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-observability/providers/Microsoft.Insights/components/appi-test"
    name              = "appi-test"
    connection_string = "InstrumentationKey=00000000-0000-0000-0000-000000000000;IngestionEndpoint=https://italynorth-0.in.applicationinsights.azure.com/"
  }
}

override_resource {
  target          = dx_available_subnet_cidr.apim
  override_during = plan

  values = {
    id                 = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-d-itn-common-vnet-01/24/10.50.100.0_24"
    virtual_network_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-d-itn-common-vnet-01"
    prefix_length      = 24
    cidr_block         = "10.50.100.0/24"
  }
}

override_resource {
  target          = azurerm_subnet.apim
  override_during = plan

  values = {
    id                   = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/virtualNetworks/dx-d-itn-common-vnet-01/subnets/dx-d-itn-test-apim-snet-01"
    name                 = "dx-d-itn-test-apim-snet-01"
    address_prefixes     = ["10.50.100.0/24"]
    virtual_network_name = "dx-d-itn-common-vnet-01"
    resource_group_name  = "dx-d-itn-network-rg-01"
  }
}

override_resource {
  target          = azurerm_public_ip.apim
  override_during = plan

  values = {
    id                = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/publicIPAddresses/dx-d-itn-test-pip-01"
    name              = "dx-d-itn-test-pip-01"
    allocation_method = "Static"
    sku               = "Standard"
    zones             = ["1", "2"]
  }
}

run "azure_api_management_cost_optimized_defaults" {
  command = plan

  variables {
    action_group_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Insights/actionGroups/ag-test"
  }

  assert {
    condition     = azurerm_api_management.this.sku_name == "StandardV2_1"
    error_message = "cost_optimized must use StandardV2_1."
  }

  assert {
    condition     = azurerm_api_management.this.virtual_network_type == "External"
    error_message = "cost_optimized must use External virtual networking."
  }

  assert {
    condition     = azurerm_api_management.this.public_network_access_enabled == false
    error_message = "cost_optimized must disable public network access."
  }

  assert {
    condition     = length(azurerm_public_ip.apim) == 0
    error_message = "cost_optimized must not create a public IP."
  }

  assert {
    condition     = length(data.azurerm_application_insights.this) == 0 && length(azurerm_api_management_logger.this) == 0 && length(azurerm_api_management_diagnostic.applicationinsights) == 0
    error_message = "Application Insights integration must be disabled when its configuration is omitted."
  }

  assert {
    condition     = length(azurerm_private_endpoint.apim_pep) == 1
    error_message = "cost_optimized must create a private endpoint."
  }

  assert {
    condition     = azurerm_subnet.apim.delegation[0].service_delegation[0].name == "Microsoft.Web/serverFarms"
    error_message = "cost_optimized must delegate its subnet for Standard v2 outbound VNet integration."
  }

  assert {
    condition = (
      azurerm_private_dns_a_record.apim_azure_api_net.private_dns_zone_id == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/azure-api.net" &&
      azurerm_private_dns_a_record.apim_management_azure_api_net.private_dns_zone_id == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/management.azure-api.net" &&
      azurerm_private_dns_a_record.apim_scm_azure_api_net.private_dns_zone_id == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/scm.azure-api.net"
    )
    error_message = "APIM DNS A records must use the fixed zone IDs in the VNet subscription and DNS resource group."
  }

  assert {
    condition     = azurerm_private_endpoint.apim_pep[0].private_dns_zone_group[0].private_dns_zone_ids[0] == "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/dx-d-itn-network-rg-01/providers/Microsoft.Network/privateDnsZones/privatelink.azure-api.net"
    error_message = "The private endpoint must use the computed private DNS zone ID."
  }

  assert {
    condition     = length(azurerm_monitor_diagnostic_setting.apim) == 1
    error_message = "cost_optimized must enable diagnostic settings."
  }

  assert {
    condition     = length(azurerm_management_lock.this) == 1
    error_message = "cost_optimized must enable the management lock."
  }

  assert {
    condition     = length(azurerm_monitor_metric_alert.this) == 7
    error_message = "StandardV2 APIM must create supported request, duration, CPU, and memory alerts."
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["successful_requests"].criteria[0].metric_name == "Requests" &&
      azurerm_monitor_metric_alert.this["successful_requests"].criteria[0].dimension[0].name == "GatewayResponseCodeCategory" &&
      contains(azurerm_monitor_metric_alert.this["successful_requests"].criteria[0].dimension[0].values, "2xx")
    )
    error_message = "Successful requests must use Requests with response-code dimensions."
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].dimension[0].name == "GatewayResponseCodeCategory" &&
      length(azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].dimension[0].values) == 1 &&
      contains(azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].dimension[0].values, "5xx")
    )
    error_message = "Failed request alerts must include only server-side failures."
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].dimension[0].name == "GatewayResponseCode" &&
      length(azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].dimension[0].values) == 2 &&
      contains(azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].dimension[0].values, "401") &&
      contains(azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].dimension[0].values, "403")
    )
    error_message = "Unauthorized request alerts must include only 401 and 403 response codes."
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["cpu_percent_gateway"].criteria[0].metric_name == "CpuPercent_Gateway" &&
      azurerm_monitor_metric_alert.this["memory_percent_gateway"].criteria[0].metric_name == "MemoryPercent_Gateway" &&
      azurerm_monitor_metric_alert.this["total_requests"].criteria[0].threshold == 10000 &&
      azurerm_monitor_metric_alert.this["successful_requests"].criteria[0].threshold == 9500 &&
      azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].threshold == 100 &&
      azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].threshold == 50 &&
      azurerm_monitor_metric_alert.this["response_time"].criteria[0].threshold == 500
    )
    error_message = "StandardV2 alerts must preserve the supported metrics and baseline thresholds."
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["total_requests"].enabled &&
      one(azurerm_monitor_metric_alert.this["total_requests"].action).action_group_id == var.action_group_id
    )
    error_message = "Default alerts must remain enabled and route to the configured Action Group."
  }
}

run "azure_api_management_cost_optimized_public_access_bootstrap" {
  command = plan

  variables {
    enable_public_network_access = true
  }

  assert {
    condition     = azurerm_api_management.this.public_network_access_enabled && length(azurerm_private_endpoint.apim_pep) == 1
    error_message = "Bootstrap must allow public access while still creating the private endpoint."
  }
}

run "azure_api_management_cost_optimized_public_access_disabled" {
  command = plan

  variables {
    enable_public_network_access = false
  }

  assert {
    condition     = !azurerm_api_management.this.public_network_access_enabled
    error_message = "The second apply must allow explicitly disabling public access."
  }
}

run "azure_api_management_subnet_created_from_dx_cidr" {
  command = plan

  assert {
    condition     = local.virtual_network_name == "dx-d-itn-common-vnet-01" && local.virtual_network_resource_group_name == "dx-d-itn-network-rg-01"
    error_message = "The virtual network ID must be parsed into its name and resource group."
  }

  assert {
    condition     = local.private_dns_zone_resource_group_name == "dx-d-itn-network-rg-01"
    error_message = "The private DNS zone resource group must default to the parsed VNet resource group."
  }

  assert {
    condition     = dx_available_subnet_cidr.apim.prefix_length == 24
    error_message = "APIM must request an available /24 subnet CIDR."
  }

  assert {
    condition     = length(azurerm_subnet.apim.address_prefixes) == 1 && contains(azurerm_subnet.apim.address_prefixes, "10.50.100.0/24")
    error_message = "APIM subnet must use the DX provider CIDR block."
  }

  assert {
    condition     = azurerm_api_management.this.virtual_network_configuration[0].subnet_id == azurerm_subnet.apim.id
    error_message = "APIM must use the module-managed subnet."
  }
}

run "azure_api_management_private_dns_resource_group_override" {
  command = plan

  variables {
    virtual_network                      = "/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/rg-network/providers/Microsoft.Network/virtualNetworks/vnet-test"
    private_dns_zone_resource_group_name = "rg-dns"
  }

  assert {
    condition = (
      azurerm_private_dns_a_record.apim_azure_api_net.private_dns_zone_id == "/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/rg-dns/providers/Microsoft.Network/privateDnsZones/azure-api.net" &&
      azurerm_private_dns_a_record.apim_management_azure_api_net.private_dns_zone_id == "/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/rg-dns/providers/Microsoft.Network/privateDnsZones/management.azure-api.net" &&
      azurerm_private_dns_a_record.apim_scm_azure_api_net.private_dns_zone_id == "/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/rg-dns/providers/Microsoft.Network/privateDnsZones/scm.azure-api.net"
    )
    error_message = "DNS IDs must follow the VNet subscription and overridden DNS resource group."
  }
}

run "azure_api_management_high_load_public_ip_and_autoscale" {
  command = plan

  variables {
    use_case = "high_load"
  }

  assert {
    condition     = azurerm_api_management.this.sku_name == "Premium_2"
    error_message = "high_load must use Premium_2."
  }

  assert {
    condition     = azurerm_api_management.this.virtual_network_type == "Internal"
    error_message = "high_load must use Internal virtual networking."
  }

  assert {
    condition     = length(azurerm_public_ip.apim) == 1
    error_message = "high_load must create a module-managed public IP."
  }

  assert {
    condition     = azurerm_api_management.this.public_ip_address_id == azurerm_public_ip.apim[0].id
    error_message = "high_load must attach the module-managed public IP."
  }

  assert {
    condition     = length(azurerm_subnet.apim.delegation) == 0
    error_message = "high_load must keep its classic injection subnet undelegated."
  }

  assert {
    condition     = azurerm_public_ip.apim[0].allocation_method == "Static" && azurerm_public_ip.apim[0].sku == "Standard"
    error_message = "APIM public IP must be static and Standard SKU."
  }

  assert {
    condition     = length(azurerm_public_ip.apim[0].zones) == 2 && contains(azurerm_public_ip.apim[0].zones, "1") && contains(azurerm_public_ip.apim[0].zones, "2")
    error_message = "APIM public IP zones must follow the high_load use case."
  }

  assert {
    condition     = azurerm_monitor_autoscale_setting.this[0].profile[0].capacity[0].default == 2 && azurerm_monitor_autoscale_setting.this[0].profile[0].capacity[0].maximum == 10
    error_message = "high_load autoscale defaults must be zone-aware."
  }

  assert {
    condition     = azurerm_monitor_autoscale_setting.this[0].profile[0].capacity[0].minimum == 2 && azurerm_monitor_autoscale_setting.this[0].profile[0].rule[0].scale_action[0].value == 2 && azurerm_monitor_autoscale_setting.this[0].profile[0].rule[1].scale_action[0].value == 2
    error_message = "high_load autoscale minimum and increments must follow the two availability zones."
  }

  assert {
    condition = (
      length(azurerm_monitor_metric_alert.this) == 6 &&
      azurerm_monitor_metric_alert.this["capacity"].criteria[0].metric_name == "Capacity" &&
      azurerm_monitor_metric_alert.this["total_requests"].criteria[0].threshold == 20000 &&
      azurerm_monitor_metric_alert.this["successful_requests"].criteria[0].threshold == 19000 &&
      azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].threshold == 200 &&
      azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].threshold == 100 &&
      azurerm_monitor_metric_alert.this["response_time"].criteria[0].threshold == 500 &&
      azurerm_monitor_metric_alert.this["capacity"].criteria[0].threshold == 80
    )
    error_message = "Premium APIM must preserve its supported default alerts and two-unit thresholds."
  }
}

run "azure_api_management_development_defaults" {
  command = plan

  variables {
    use_case                   = "development"
    log_analytics_workspace_id = null
  }

  assert {
    condition     = azurerm_api_management.this.sku_name == "Developer_1"
    error_message = "development must use Developer_1."
  }

  assert {
    condition     = azurerm_api_management.this.public_network_access_enabled == true
    error_message = "development must keep public network access enabled."
  }

  assert {
    condition     = length(azurerm_subnet.apim.delegation) == 0
    error_message = "development must keep its classic injection subnet undelegated."
  }

  assert {
    condition     = length(azurerm_monitor_diagnostic_setting.apim) == 0
    error_message = "development must not enable diagnostic settings by default."
  }

  assert {
    condition     = length(azurerm_management_lock.this) == 0
    error_message = "development must not enable the management lock."
  }

  assert {
    condition     = length(azurerm_public_ip.apim) == 0
    error_message = "development must not create a public IP."
  }

  assert {
    condition     = length(azurerm_monitor_metric_alert.this) == 0
    error_message = "development must not create default metric alerts."
  }
}

run "azure_api_management_hostname_certificate_normalization" {
  command = plan

  variables {
    hostname_configuration = {
      proxy = {
        use_resource_name_as_default = true
      }
      management = [
        {
          host_name                = "management.example.com"
          key_vault_certificate_id = "https://dx-d-itn-common-kv-01.vault.azure.net/secrets/cert1/1234567890"
        }
      ]
      portal = [{
        host_name                = "portal.example.com"
        key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-portal"
      }]
      developer_portal = [{
        host_name                = "developer.example.com"
        key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-developer"
      }]
      scm = [{
        host_name                = "scm.example.com"
        key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-scm"
      }]
    }
  }

  assert {
    condition     = azurerm_api_management.this.hostname_configuration[0].proxy[0].host_name == "${azurerm_api_management.this.name}.azure-api.net"
    error_message = "Proxy hostname must be managed from the APIM resource name."
  }

  assert {
    condition     = azurerm_api_management.this.hostname_configuration[0].proxy[0].default_ssl_binding == true
    error_message = "use_resource_name_as_default must drive proxy default SSL binding."
  }

  assert {
    condition     = azurerm_api_management.this.hostname_configuration[0].management[0].key_vault_certificate_id == "https://dx-d-itn-common-kv-01.vault.azure.net/secrets/cert1"
    error_message = "Versioned Key Vault certificate IDs must be normalized internally."
  }

  assert {
    condition     = length(azurerm_api_management.this.hostname_configuration[0].portal) == 1 && length(azurerm_api_management.this.hostname_configuration[0].developer_portal) == 1 && length(azurerm_api_management.this.hostname_configuration[0].scm) == 1
    error_message = "All supported custom-domain endpoint types must remain configurable."
  }

  assert {
    condition = (
      azurerm_api_management.this.hostname_configuration[0].portal[0].key_vault_certificate_id == "https://kv-test.vault.azure.net/secrets/cert-portal" &&
      azurerm_api_management.this.hostname_configuration[0].developer_portal[0].key_vault_certificate_id == "https://kv-test.vault.azure.net/secrets/cert-developer" &&
      azurerm_api_management.this.hostname_configuration[0].scm[0].key_vault_certificate_id == "https://kv-test.vault.azure.net/secrets/cert-scm"
    )
    error_message = "All custom-domain certificate values must map to the AzureRM v5 certificate ID argument."
  }
}

run "azure_api_management_preserves_custom_proxy_hostnames" {
  command = plan

  variables {
    hostname_configuration = {
      proxy = {
        custom_hostnames = [
          {
            host_name                = "api-internal.example.com"
            key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-internal"
            default_ssl_binding      = true
          },
          {
            host_name                = "api-app.example.com"
            key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-app/1234567890"
          },
        ]
      }
    }
  }

  assert {
    condition = jsonencode([
      for proxy in azurerm_api_management.this.hostname_configuration[0].proxy : {
        host_name                = proxy.host_name
        default_ssl_binding      = proxy.default_ssl_binding
        key_vault_certificate_id = proxy.key_vault_certificate_id
      }
      ]) == jsonencode([
      {
        host_name                = "${azurerm_api_management.this.name}.azure-api.net"
        default_ssl_binding      = false
        key_vault_certificate_id = null
      },
      {
        host_name                = "api-internal.example.com"
        default_ssl_binding      = true
        key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-internal"
      },
      {
        host_name                = "api-app.example.com"
        default_ssl_binding      = false
        key_vault_certificate_id = "https://kv-test.vault.azure.net/secrets/cert-app"
      },
    ])
    error_message = "The generated hostname and both custom proxy hostnames must retain their exact SSL bindings and versionless certificate IDs."
  }
}

run "azure_api_management_application_insights_by_id" {
  command = plan

  variables {
    application_insights = {
      id                  = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-observability/providers/Microsoft.Insights/components/appi-test"
      sampling_percentage = 50
      verbosity           = "information"
    }
  }

  assert {
    condition     = length(azurerm_api_management_logger.this) == 1
    error_message = "Application Insights logger must be created when application_insights.id is set."
  }

  assert {
    condition     = azurerm_api_management_logger.this[0].application_insights[0].connection_string == data.azurerm_application_insights.this[0].connection_string
    error_message = "Application Insights connection string must be resolved from the resource ID."
  }

  assert {
    condition     = azurerm_api_management_diagnostic.applicationinsights[0].sampling_percentage == 50 && azurerm_api_management_diagnostic.applicationinsights[0].verbosity == "information"
    error_message = "Application Insights diagnostic settings must use the configured sampling and verbosity."
  }
}

run "azure_api_management_high_load_autoscale_overrides" {
  command = plan

  variables {
    use_case = "high_load"
    autoscale = {
      minimum_instances = 2
      default_instances = 4
      maximum_instances = 8
      scale_out_value   = "2"
      scale_in_value    = "2"
    }
  }

  assert {
    condition     = azurerm_monitor_autoscale_setting.this[0].profile[0].capacity[0].default == 4
    error_message = "high_load must retain the configured autoscale capacity."
  }
}

run "azure_api_management_overrides_selected_default_alert_thresholds" {
  command = plan

  variables {
    metric_alert_thresholds = {
      failed_requests       = 500
      unauthorized_requests = 250
      response_time         = 1000
    }
  }

  assert {
    condition = (
      azurerm_monitor_metric_alert.this["failed_requests"].criteria[0].threshold == 500 &&
      azurerm_monitor_metric_alert.this["unauthorized_requests"].criteria[0].threshold == 250 &&
      azurerm_monitor_metric_alert.this["response_time"].criteria[0].threshold == 1000 &&
      azurerm_monitor_metric_alert.this["total_requests"].criteria[0].threshold == 10000
    )
    error_message = "Threshold overrides must update only the selected built-in alerts."
  }
}

run "azure_api_management_disables_selected_default_alerts" {
  command = plan

  variables {
    metric_alert_thresholds = {
      failed_requests     = null
      cpu_percent_gateway = null
      response_time       = 1000
    }
  }

  assert {
    condition = (
      length(azurerm_monitor_metric_alert.this) == 5 &&
      !contains(keys(azurerm_monitor_metric_alert.this), "failed_requests") &&
      !contains(keys(azurerm_monitor_metric_alert.this), "cpu_percent_gateway") &&
      azurerm_monitor_metric_alert.this["response_time"].criteria[0].threshold == 1000 &&
      azurerm_monitor_metric_alert.this["total_requests"].criteria[0].threshold == 10000
    )
    error_message = "Null thresholds must disable only the selected alerts."
  }
}

run "azure_api_management_accepts_null_thresholds_for_other_sku_alerts" {
  command = plan

  variables {
    use_case = "high_load"
    metric_alert_thresholds = {
      total_requests         = null
      successful_requests    = null
      failed_requests        = null
      unauthorized_requests  = null
      response_time          = null
      cpu_percent_gateway    = null
      memory_percent_gateway = null
      capacity               = null
    }
  }

  assert {
    condition     = length(azurerm_monitor_metric_alert.this) == 0
    error_message = "Null overrides must be accepted even for alerts unavailable to the selected SKU."
  }
}

run "azure_api_management_explicitly_disables_default_alerts" {
  command = plan

  variables {
    metric_alerts = {}
  }

  assert {
    condition     = length(azurerm_monitor_metric_alert.this) == 0
    error_message = "An explicit empty metric_alerts map must disable default alerts."
  }
}

run "azure_api_management_development_honors_explicit_alerts" {
  command = plan

  variables {
    use_case = "development"
    metric_alerts = {
      custom_requests = {
        description      = "Custom development request alert."
        frequency        = "PT5M"
        window_size      = "PT5M"
        severity         = 2
        auto_mitigate    = false
        dynamic_criteria = []
        criteria = [{
          aggregation            = "Total"
          dimension              = []
          metric_name            = "Requests"
          metric_namespace       = "Microsoft.ApiManagement/service"
          operator               = "GreaterThan"
          skip_metric_validation = false
          threshold              = 10
        }]
      }
    }
  }

  assert {
    condition     = length(azurerm_monitor_metric_alert.this) == 1 && azurerm_monitor_metric_alert.this["custom_requests"].criteria[0].metric_name == "Requests"
    error_message = "Explicit metric alerts must be honored for development."
  }

}

run "azure_api_management_normalizes_apim_subnet_name" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "d"
      location        = "italynorth"
      domain          = "modules"
      app_name        = "apim"
      instance_number = "01"
    }
  }

  assert {
    condition     = local.apim_subnet_name == "dx-d-itn-modules-apim-snet-01"
    error_message = "The APIM subnet name must not include a redundant apim app-name prefix."
  }
}
