locals {
  container_app_name           = provider::dx::resource_name(merge(var.environment, { resource_type = "container_app" }))
  key_vault_secret_uri_pattern = "^https://[a-z0-9-]+\\.vault\\.azure\\.net/secrets/[a-zA-Z0-9-]+(/[a-zA-Z0-9]+)?$"

  tags = merge(var.tags, { ModuleSource = "DX", ModuleVersion = try(jsondecode(file("${path.module}/project.json")).metadata.version, "unknown"), ModuleName = try(jsondecode(file("${path.module}/project.json")).name, "unknown") })

  use_cases = {
    default = {
      cpu    = 1.25
      memory = "2.5Gi"
      replicas = {
        min = 1
        max = 8
      }
    },
    development = {
      cpu    = 0.5
      memory = "1Gi"
      replicas = {
        min = 0
        max = 2
      }
    }
  }

  use_case_features = local.use_cases[var.use_case]

  cpu_size    = var.size != null ? var.size.cpu : local.use_case_features.cpu
  memory_size = var.size != null ? var.size.memory : local.use_case_features.memory

  replica_minimum = try(var.autoscaler.replicas.minimum, local.use_case_features.replicas.min)
  replica_maximum = try(var.autoscaler.replicas.maximum, local.use_case_features.replicas.max)

  revision_mode = var.deployment_strategy == "Latest" ? "Single" : "Multiple"

  use_bootstrap_image = try(var.containers[0].image == null, false)
  container_port      = coalesce(var.container_port, local.use_bootstrap_image ? 80 : 8080)
  containers = [
    for index, container in var.containers : merge(container, {
      image = index == 0 && local.use_bootstrap_image ? "mcr.microsoft.com/k8se/quickstart:latest" : container.image
    })
  ]

  container_app_identity_type = var.user_assigned_identity_id == null ? "SystemAssigned" : "SystemAssigned, UserAssigned"
  container_app_identity_ids  = var.user_assigned_identity_id == null ? null : [var.user_assigned_identity_id]
  container_app_secret_identity = (
    var.user_assigned_identity_id == null ? "System" : var.user_assigned_identity_id
  )

  private_registry_secret_names = [
    for name in keys(var.private_registries) : "registry-${name}"
  ]

  key_vault_secret_ids_by_name = {
    for environment_variable in flatten([
      for container in var.containers : container.environment_variables
    ]) : replace(lower(environment_variable.name), "_", "-") => environment_variable.value...
    if can(regex(local.key_vault_secret_uri_pattern, environment_variable.value))
  }
}
