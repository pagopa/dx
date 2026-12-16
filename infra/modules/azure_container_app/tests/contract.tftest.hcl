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
    CostCenter     = "TS720 - DEV EX"
    CreatedBy      = "Terraform"
    Environment    = "Uat"
    BusinessUnit   = "DevEx"
    Source         = "https://github.com/pagopa/dx/infra/modules/azure_container_app/tests"
    ManagementTeam = "Developer Experience"
    Test           = "true"
    TestName       = "Container App contract tests"
  }

  resource_group_name          = "rg-test"
  container_app_environment_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.App/managedEnvironments/cae-test"
  log_analytics_workspace_id   = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.OperationalInsights/workspaces/law-test"

  containers = [
    {
      image = "nginx:latest"
      liveness_probe = {
        path = "/"
      }
    }
  ]
}

mock_provider "azurerm" {}
mock_provider "azapi" {}
mock_provider "dx" {}
mock_provider "time" {}

run "bootstrap_image_rejects_incompatible_port" {
  command = plan

  variables {
    container_port = 8080
    containers     = [{ name = "app", liveness_probe = { path = "/" } }]
  }

  expect_failures = [var.container_port]
}

run "bootstrap_image_accepts_explicit_port_80" {
  command = plan

  variables {
    container_port = 80
    containers     = [{ name = "app", liveness_probe = { path = "/" } }]
  }
}

run "explicit_image_accepts_custom_port" {
  command = plan

  variables {
    container_port = 3000
  }
}

run "sidecar_requires_an_image" {
  command = plan

  variables {
    containers = [
      { name = "app", liveness_probe = { path = "/" } },
      { name = "sidecar", liveness_probe = { path = "/" } },
    ]
  }

  expect_failures = [var.containers]
}

# --- use_case validation ---

run "invalid_use_case" {
  command = plan

  variables {
    use_case = "invalid-value"
  }

  expect_failures = [
    var.use_case,
  ]
}

# --- deployment_strategy validation ---

run "invalid_deployment_strategy" {
  command = plan

  variables {
    deployment_strategy = "invalid-mode"
  }

  expect_failures = [
    var.deployment_strategy,
  ]
}

# --- size validation ---

run "invalid_size_wrong_memory_mapping" {
  command = plan

  variables {
    size = {
      cpu    = 2.5
      memory = "6Gi"
    }
  }

  expect_failures = [
    var.size,
  ]
}

run "invalid_size_too_small" {
  command = plan

  variables {
    size = {
      cpu    = 0.1
      memory = "0.2Gi"
    }
  }

  expect_failures = [
    var.size,
  ]
}

run "invalid_size_wrong_step" {
  command = plan

  variables {
    size = {
      cpu    = 0.6
      memory = "1.2Gi"
    }
  }

  expect_failures = [
    var.size,
  ]
}

run "invalid_size_too_large" {
  command = plan

  variables {
    size = {
      cpu    = 5
      memory = "10Gi"
    }
  }

  expect_failures = [
    var.size,
  ]
}

run "valid_size_minimum_boundary" {
  command = plan

  variables {
    size = {
      cpu    = 0.25
      memory = "0.5Gi"
    }
  }

  assert {
    condition     = local.cpu_size == 0.25 && local.memory_size == "0.5Gi"
    error_message = "Minimum valid size (0.25 cpu, 0.5Gi) must be accepted"
  }
}

run "valid_size_maximum_boundary" {
  command = plan

  variables {
    size = {
      cpu    = 4
      memory = "8Gi"
    }
  }

  assert {
    condition     = local.cpu_size == 4 && local.memory_size == "8Gi"
    error_message = "Maximum valid size (4 cpu, 8Gi) must be accepted"
  }
}

# --- autoscaler validation ---

run "invalid_autoscaler_replicas_max_zero" {
  command = plan

  variables {
    autoscaler = {
      replicas = {
        minimum = 0
        maximum = 0
      }
    }
  }

  expect_failures = [
    var.autoscaler,
  ]
}

run "invalid_autoscaler_replicas_min_greater_than_max" {
  command = plan

  variables {
    autoscaler = {
      replicas = {
        minimum = 5
        maximum = 2
      }
    }
  }

  expect_failures = [
    var.autoscaler,
  ]
}

# --- log_analytics_workspace_id validation ---

run "log_analytics_required_for_non_development_use_case" {
  command = plan

  variables {
    use_case                   = "default"
    log_analytics_workspace_id = null
  }

  expect_failures = [
    var.log_analytics_workspace_id,
  ]
}

# --- private registry validation ---

run "private_registry_requires_user_assigned_identity" {
  command = plan

  variables {
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    azurerm_container_app.this,
  ]
}

run "private_registry_rejects_invalid_server" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "https://ghcr.io/org"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_invalid_key" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr_invalid = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_overlong_key" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      (format("%0245d", 0)) = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_blank_username" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "   "
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_versioned_key_vault_secret" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat/0123456789abcdef0123456789abcdef"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_duplicate_servers" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
      another-ghcr = {
        server                       = "ghcr.io"
        username                     = "another-user"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/another-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_invalid_key_vault_uri" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://example.com/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    var.private_registries,
  ]
}

run "private_registry_rejects_acr_server_collision" {
  command = plan

  variables {
    acr_registry              = "GHCR.IO"
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
  }

  expect_failures = [
    azurerm_container_app.this,
  ]
}

run "private_registry_rejects_environment_secret_name_collision" {
  command = plan

  variables {
    user_assigned_identity_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-test"
    private_registries = {
      ghcr = {
        server                       = "ghcr.io"
        username                     = "github-actions"
        password_key_vault_secret_id = "https://kv-test.vault.azure.net/secrets/ghcr-pat"
      }
    }
    containers = [{
      image = "nginx:latest"
      environment_variables = [{
        name  = "REGISTRY_GHCR"
        value = "https://kv-test.vault.azure.net/secrets/other-secret"
      }]
      liveness_probe = {
        path = "/"
      }
    }]
  }

  expect_failures = [
    azurerm_container_app.this,
  ]
}

# --- environment variable contract validation ---

run "environment_variable_names_must_be_unique" {
  command = plan

  variables {
    containers = [{
      image = "nginx:latest"
      environment_variables = [
        { name = "DUPLICATE", value = "one" },
        { name = "DUPLICATE", value = "two" },
      ]
      liveness_probe = {
        path = "/"
      }
    }]
  }

  expect_failures = [
    var.containers,
  ]
}

run "normalized_environment_variable_name_cannot_reference_multiple_key_vault_secrets" {
  command = plan

  variables {
    containers = [
      {
        image = "nginx:latest"
        environment_variables = [{
          name  = "APP_SECRET"
          value = "https://kv-test.vault.azure.net/secrets/app-secret"
        }]
        liveness_probe = {
          path = "/"
        }
      },
      {
        image = "sidecar:latest"
        environment_variables = [{
          name  = "app-secret"
          value = "https://kv-test.vault.azure.net/secrets/different-app-secret"
        }]
        liveness_probe = {
          path = "/"
        }
      }
    ]
  }

  expect_failures = [
    azurerm_container_app.this,
  ]
}

run "authentication_secret_alias_cannot_collide_with_environment_variable_secret" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id                  = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id                  = "ffffffff-0000-1111-2222-333333333333"
        client_secret_key_vault_id = "https://kv-test.vault.azure.net/secrets/entra-id-secret"
        allowed_callers_client_ids = ["11111111-2222-3333-4444-555555555555"]
      }
    }
    containers = [{
      image = "nginx:latest"
      environment_variables = [{
        name  = "ENTRA_ID_CLIENT_SECRET"
        value = "https://kv-test.vault.azure.net/secrets/another-secret"
      }]
      liveness_probe = {
        path = "/"
      }
    }]
  }

  expect_failures = [
    azurerm_container_app.this,
  ]
}

# --- custom_domain validation ---

run "custom_domain_requires_public_access" {
  command = plan

  variables {
    allow_access_from_environment_only = true
    custom_domain = {
      host_name = "api.example.com"
      dns = {
        zone_name                = "example.com"
        zone_resource_group_name = "rg-dns"
      }
    }
  }

  expect_failures = [
    var.custom_domain,
  ]
}

run "custom_domain_requires_cert_or_dns" {
  command = plan

  variables {
    custom_domain = {
      host_name = "api.example.com"
    }
  }

  expect_failures = [
    var.custom_domain,
  ]
}

run "custom_domain_hostname_must_be_subdomain_of_zone" {
  command = plan

  variables {
    custom_domain = {
      host_name = "other.com"
      dns = {
        zone_name                = "example.com"
        zone_resource_group_name = "rg-dns"
      }
    }
  }

  expect_failures = [
    var.custom_domain,
  ]
}

run "custom_domain_apex_domain_not_supported" {
  command = plan

  variables {
    custom_domain = {
      host_name = "example.com"
      dns = {
        zone_name                = "example.com"
        zone_resource_group_name = "rg-dns"
      }
    }
  }

  expect_failures = [
    var.custom_domain,
  ]
}

run "custom_domain_with_cert_id_only_is_valid" {
  command = plan

  variables {
    custom_domain = {
      host_name      = "api.example.com"
      certificate_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg/providers/Microsoft.App/managedEnvironments/env/certificates/cert"
    }
  }

  assert {
    condition     = length(azurerm_dns_cname_record.this) == 0
    error_message = "No CNAME record should be created when dns block is not provided"
  }

  assert {
    condition     = length(azurerm_dns_txt_record.validation) == 0
    error_message = "No TXT validation record should be created when dns block is not provided"
  }
}

run "custom_domain_cert_and_dns_together_is_valid" {
  command = plan

  variables {
    custom_domain = {
      host_name      = "api.example.com"
      certificate_id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg/providers/Microsoft.App/managedEnvironments/env/certificates/cert"
      dns = {
        zone_name                = "example.com"
        zone_resource_group_name = "rg-dns"
      }
    }
  }

  assert {
    condition     = length(azurerm_dns_cname_record.this) == 1
    error_message = "CNAME record must be created when dns is provided alongside certificate_id"
  }

  assert {
    condition     = length(azurerm_dns_txt_record.validation) == 0
    error_message = "TXT validation record must NOT be created when certificate_id is provided"
  }

  assert {
    condition     = length(azapi_resource.managed_certificate) == 0
    error_message = "Managed certificate must NOT be provisioned when certificate_id is already provided"
  }
}

# --- authentication validation ---

run "authentication_invalid_kv_uri" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id                  = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id                  = "ffffffff-0000-1111-2222-333333333333"
        client_secret_key_vault_id = "not-a-valid-kv-uri"
        allowed_callers_client_ids = ["11111111-2222-3333-4444-555555555555"]
      }
    }
  }

  expect_failures = [
    var.authentication,
  ]
}

run "authentication_invalid_kv_host" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id                  = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id                  = "ffffffff-0000-1111-2222-333333333333"
        client_secret_key_vault_id = "https://example.com/secrets/client-secret"
        allowed_callers_client_ids = ["11111111-2222-3333-4444-555555555555"]
      }
    }
  }

  expect_failures = [
    var.authentication,
  ]
}

run "authentication_invalid_unauthenticated_client_action" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id                     = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id                     = "ffffffff-0000-1111-2222-333333333333"
        allowed_callers_client_ids    = ["11111111-2222-3333-4444-555555555555"]
        unauthenticated_client_action = "InvalidAction"
      }
    }
  }

  expect_failures = [
    var.authentication,
  ]
}

run "authentication_rejects_empty_allowed_callers" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id                  = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id                  = "ffffffff-0000-1111-2222-333333333333"
        allowed_callers_client_ids = []
      }
    }
  }

  expect_failures = [
    var.authentication,
  ]
}

run "authentication_configures_allowed_callers" {
  command = plan

  variables {
    authentication = {
      azure_active_directory = {
        client_id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        tenant_id = "ffffffff-0000-1111-2222-333333333333"
        allowed_callers_client_ids = [
          "11111111-2222-3333-4444-555555555555",
          "66666666-7777-8888-9999-000000000000",
        ]
      }
    }
  }

  assert {
    condition     = azapi_resource.auth[0].body.properties.identityProviders.azureActiveDirectory.validation.defaultAuthorizationPolicy.allowedApplications == var.authentication.azure_active_directory.allowed_callers_client_ids
    error_message = "Entra allowed applications must use the configured caller client IDs"
  }
}

# --- probe transport validation ---

run "invalid_liveness_probe_transport" {
  command = plan

  variables {
    containers = [
      {
        image = "nginx:latest"
        liveness_probe = {
          path      = "/"
          transport = "INVALID"
        }
      }
    ]
  }

  expect_failures = [
    var.containers,
  ]
}
