resource "azurerm_container_app" "this" {
  name                         = local.container_app_name
  container_app_environment_id = var.container_app_environment_id
  resource_group_name          = var.resource_group_name
  revision_mode                = local.revision_mode
  workload_profile_name        = "Consumption"

  identity {
    type         = local.container_app_identity_type
    identity_ids = local.container_app_identity_ids
  }

  ingress {
    allow_insecure_connections = false
    external_enabled           = !var.allow_access_from_environment_only
    target_port                = local.container_port
    traffic_weight {
      percentage      = 100
      latest_revision = true
    }
  }

  dynamic "registry" {
    for_each = var.acr_registry == null ? [] : [var.acr_registry]
    content {
      server   = registry.value
      identity = local.container_app_secret_identity
    }
  }

  dynamic "registry" {
    for_each = var.private_registries
    content {
      server               = registry.value.server
      username             = registry.value.username
      password_secret_name = "registry-${registry.key}"
    }
  }

  dynamic "secret" {
    for_each = var.private_registries
    content {
      name                = "registry-${secret.key}"
      key_vault_secret_id = secret.value.password_key_vault_secret_id
      identity            = local.container_app_secret_identity
    }
  }

  dynamic "secret" {
    for_each = {
      for name, key_vault_secret_ids in local.key_vault_secret_ids_by_name :
      name => key_vault_secret_ids[0]
    }
    content {
      name                = secret.key
      key_vault_secret_id = secret.value
      identity            = local.container_app_secret_identity
    }
  }

  # Add the Entra ID client secret only when a Key Vault reference is configured.
  dynamic "secret" {
    for_each = var.authentication == null || var.authentication.azure_active_directory.client_secret_key_vault_id == null ? [] : [var.authentication.azure_active_directory.client_secret_key_vault_id]
    content {
      name                = "entra-id-client-secret"
      key_vault_secret_id = secret.value
      identity            = local.container_app_secret_identity
    }
  }

  template {
    termination_grace_period_seconds = 30

    min_replicas = local.replica_minimum
    max_replicas = local.replica_maximum

    dynamic "azure_queue_scale_rule" {
      for_each = try(var.autoscaler.azure_queue_scalers, [])
      content {
        name         = azure_queue_scale_rule.value.queue_name
        queue_name   = azure_queue_scale_rule.value.queue_name
        queue_length = azure_queue_scale_rule.value.queue_length

        authentication {
          secret_name       = replace(lower(azure_queue_scale_rule.value.authentication.secret_name), "_", "-")
          trigger_parameter = azure_queue_scale_rule.value.authentication.trigger_parameter
        }
      }
    }

    dynamic "http_scale_rule" {
      for_each = try(var.autoscaler.http_scalers, [])
      content {
        name                = http_scale_rule.value.name
        concurrent_requests = http_scale_rule.value.concurrent_requests
      }
    }

    dynamic "custom_scale_rule" {
      for_each = try(var.autoscaler.custom_scalers, [])
      content {
        name             = custom_scale_rule.value.name
        custom_rule_type = custom_scale_rule.value.custom_rule_type
        metadata         = custom_scale_rule.value.metadata

        dynamic "authentication" {
          for_each = custom_scale_rule.value.authentication == null ? [] : [custom_scale_rule.value.authentication]

          content {
            secret_name       = replace(lower(authentication.value.secret_name), "_", "-")
            trigger_parameter = authentication.value.trigger_parameter
          }
        }
      }
    }

    dynamic "container" {
      for_each = local.containers
      content {
        # get the name from the image if not set according to formats: registry.name/org/name:sha-value - nginix:latest
        name   = container.value.name == "" && container.value.image != null ? split(":", split("/", container.value.image)[length(split("/", container.value.image)) - 1])[0] : container.value.name
        image  = container.value.image
        cpu    = local.cpu_size
        memory = local.memory_size

        dynamic "env" {
          for_each = concat(
            contains([for environment_variable in container.value.environment_variables : environment_variable.name], "OTEL_SERVICE_NAME") ? [] : [{
              name  = "OTEL_SERVICE_NAME"
              value = local.container_app_name
            }],
            container.value.environment_variables,
          )

          content {
            name        = env.value.name
            value       = can(regex(local.key_vault_secret_uri_pattern, env.value.value)) ? null : env.value.value
            secret_name = can(regex(local.key_vault_secret_uri_pattern, env.value.value)) ? replace(lower(env.value.name), "_", "-") : null
          }
        }

        dynamic "liveness_probe" {
          for_each = container.value.liveness_probe == null ? [] : [container.value.liveness_probe]

          content {
            port                    = local.container_port
            transport               = liveness_probe.value.transport
            failure_count_threshold = liveness_probe.value.failure_count_threshold
            initial_delay           = liveness_probe.value.initial_delay
            interval_seconds        = liveness_probe.value.interval_seconds
            path                    = liveness_probe.value.path
            timeout                 = liveness_probe.value.timeout

            dynamic "header" {
              for_each = liveness_probe.value.header == null ? [] : [liveness_probe.value.header]

              content {
                name  = header.value.name
                value = header.value.value
              }
            }
          }
        }

        dynamic "readiness_probe" {
          for_each = container.value.readiness_probe == null ? [] : [container.value.readiness_probe]

          content {
            port                    = local.container_port
            transport               = readiness_probe.value.transport
            failure_count_threshold = readiness_probe.value.failure_count_threshold
            interval_seconds        = readiness_probe.value.interval_seconds
            initial_delay           = readiness_probe.value.initial_delay
            path                    = readiness_probe.value.path
            success_count_threshold = readiness_probe.value.success_count_threshold
            timeout                 = readiness_probe.value.timeout

            dynamic "header" {
              for_each = readiness_probe.value.header == null ? [] : [readiness_probe.value.header]

              content {
                name  = header.value.name
                value = header.value.value
              }
            }
          }
        }

        dynamic "startup_probe" {
          for_each = container.value.startup_probe == null ? [] : [container.value.startup_probe]

          content {
            port                    = local.container_port
            transport               = startup_probe.value.transport
            failure_count_threshold = startup_probe.value.failure_count_threshold
            interval_seconds        = startup_probe.value.interval_seconds
            path                    = startup_probe.value.path
            timeout                 = startup_probe.value.timeout

            dynamic "header" {
              for_each = startup_probe.value.header == null ? [] : [startup_probe.value.header]

              content {
                name  = header.value.name
                value = header.value.value
              }
            }
          }
        }
      }
    }
  }

  lifecycle {
    precondition {
      condition     = length(var.private_registries) == 0 || var.user_assigned_identity_id != null
      error_message = "A user_assigned_identity_id must be provided when private_registries are configured so Key Vault access is available during Container App provisioning."
    }

    precondition {
      condition     = var.acr_registry == null || !contains([for registry in values(var.private_registries) : registry.server], lower(var.acr_registry))
      error_message = "A registry server cannot be configured in both acr_registry and private_registries."
    }

    precondition {
      condition     = length(setintersection(toset(local.private_registry_secret_names), toset(keys(local.key_vault_secret_ids_by_name)))) == 0
      error_message = "Generated private registry secret names must not collide with Key Vault-backed environment variable secret names."
    }

    precondition {
      condition     = alltrue([for key_vault_secret_ids in values(local.key_vault_secret_ids_by_name) : length(toset(key_vault_secret_ids)) == 1])
      error_message = "Environment variables with the same normalized name must use the same Key Vault secret URI."
    }

    precondition {
      condition     = var.authentication == null || var.authentication.azure_active_directory.client_secret_key_vault_id == null || !contains(keys(local.key_vault_secret_ids_by_name), "entra-id-client-secret")
      error_message = "The normalized environment variable name 'entra-id-client-secret' is reserved when authentication is configured."
    }

    ignore_changes = [
      # The image is not managed by Terraform, but instead updated by CD pipelines
      template[0].container[0].image,
      ingress[0].traffic_weight
    ]
  }

  tags = local.tags
}

resource "azurerm_container_app_custom_domain" "this" {
  count = var.custom_domain != null ? 1 : 0

  container_app_id = azurerm_container_app.this.id
  # azurerm_container_app_custom_domain uses the full FQDN (with dots) as its name, which is
  # the expected format per the provider documentation ("The hostname of the Custom Domain").
  name = var.custom_domain.host_name

  # When a pre-uploaded certificate is provided via certificate_id, bind with SniEnabled directly.
  # When using an auto-provisioned managed certificate (managed_certificate azapi resource),
  # start Disabled; azapi_update_resource.bind_certificate later changes it to SniEnabled.
  # ignore_changes prevents Terraform from reverting the binding on subsequent applies.
  certificate_binding_type                 = var.custom_domain.certificate_id != null ? "SniEnabled" : "Disabled"
  container_app_environment_certificate_id = var.custom_domain.certificate_id

  lifecycle {
    ignore_changes = [
      certificate_binding_type,
      container_app_environment_certificate_id,
    ]
  }

  depends_on = [
    azurerm_dns_cname_record.this,
    azurerm_dns_txt_record.validation,
    time_sleep.dns_propagation,
  ]
}
