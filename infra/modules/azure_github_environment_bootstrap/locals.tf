locals {
  tags = merge(var.tags, { ModuleSource = "DX", ModuleVersion = try(jsondecode(file("${path.module}/project.json")).metadata.version, "unknown"), ModuleName = try(jsondecode(file("${path.module}/project.json")).name, "unknown") })
  naming_config = {
    prefix          = var.environment.prefix,
    environment     = var.environment.env_short,
    location        = var.environment.location
    instance_number = tonumber(var.environment.instance_number),
  }

  base_environment_name = {
    "d" = "dev"
    "u" = "uat"
    "p" = "prod"
  }[var.environment.env_short]
  env_name = var.github_environment_prefix_enabled ? "${var.environment.prefix}-${local.base_environment_name}" : local.base_environment_name

  dx_runner_enabled = var.github_private_runner.enable_dx_runner || startswith(var.environment.prefix, "dx")
  dx_runner_label   = var.github_environment_prefix_enabled ? "${local.base_environment_name}-${var.environment.prefix}-dx" : "${local.base_environment_name}-dx"
  dx_runner_labels  = var.github_private_runner.enable_dx_runner ? [local.dx_runner_label] : concat(var.github_private_runner.labels, ["dx"])

  # GitHub emits immutable subject claims that embed the numeric owner and
  # repository IDs for repositories created or renamed after 2026-07-15, while
  # older repositories still emit name-based subjects. Credentials are created
  # for both formats: they are additive, so each repository matches exactly one
  # of them regardless of when it was created.
  immutable_repository_slug = "${var.repository.owner}@${var.repository.owner_id != null ? tostring(var.repository.owner_id) : data.github_organization.owner[0].id}/${var.repository.name}@${data.github_repository.this.repo_id}"

  resource_group = {
    name = provider::dx::resource_name(merge(local.naming_config, {
      name          = var.environment.domain
      resource_type = "resource_group"
    }))
    location = var.environment.location
  }

  resource_group_ids = merge(
    {
      "main" = azurerm_resource_group.main.id
    },
    {
      for rg in var.additional_resource_group_ids : rg => rg
    }
  )

  # Container Registry repository data actions granted by the merged App CI/CD
  # custom roles in azure_core_infra. Every data action of those roles must be
  # listed here, otherwise the ABAC condition below would allow it on any repository.
  container_registry_data_actions = {
    app_ci = [
      "Microsoft.ContainerRegistry/registries/repositories/content/read",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/read",
    ]
    app_cd = [
      "Microsoft.ContainerRegistry/registries/repositories/content/read",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/read",
      "Microsoft.ContainerRegistry/registries/repositories/content/write",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/write",
    ]
  }

  container_registry_repository_name_attribute = "@Request[Microsoft.ContainerRegistry/registries/repositories:name]"
  container_registry_repository_prefix         = "${lower(var.repository.owner)}/${lower(var.repository.name)}/"

  # ABAC condition v2 in the shape:
  #   ((!ActionMatches{role data actions}) OR (<repository> StringStartsWithIgnoreCase '<prefix>'))
  # Requests for other actions pass unchanged; repository data actions granted
  # by the merged custom role are limited to the repository's image prefix.
  container_registry_conditions = {
    for identity, actions in local.container_registry_data_actions : identity => join("", [
      "((",
      join(" AND ", [for action in actions : "!(ActionMatches{'${action}'})"]),
      ") OR (${local.container_registry_repository_name_attribute} StringStartsWithIgnoreCase '${local.container_registry_repository_prefix}'))",
    ])
  }

  # %s is replaced by `ci` or `cd`
  ids = {
    #e.g. io-p-itn-ipatente-app-github-cd-id-01
    infra_name = provider::dx::resource_name(merge(local.naming_config, {
      domain        = var.environment.domain
      name          = "infra-github-%s"
      resource_type = "managed_identity"
    }))
    app_name = provider::dx::resource_name(merge(local.naming_config, {
      domain        = var.environment.domain
      name          = "app-github-%s"
      resource_type = "managed_identity"
    }))
    opex_name = provider::dx::resource_name(merge(local.naming_config, {
      domain        = var.environment.domain
      name          = "opex-github-%s"
      resource_type = "managed_identity"
    }))

    # The prefix affects GitHub environment names only, not cloud resource names.
    infra_environment_name      = "infra-${local.env_name}-%s"
    automation_environment_name = "automation-${local.env_name}-%s"
    app_environment_name        = "app-${local.env_name}-%s"
    opex_environment_name       = "opex-${local.env_name}-%s"

    issuer   = "https://token.actions.githubusercontent.com"
    audience = ["api://AzureADTokenExchange"]

    federated_identity_name = "${var.repository.name}-environment-%s-${local.env_name}-%s"

    location = var.environment.location
  }

  tf_storage_account = {
    id = provider::azurerm::normalise_resource_id("${data.azurerm_subscription.current.id}/resourceGroups/${var.terraform_storage_account.resource_group_name}/providers/Microsoft.Storage/storageAccounts/${var.terraform_storage_account.name}")
  }

  terraform_state_resource_group_id = provider::azurerm::normalise_resource_id("${data.azurerm_subscription.current.id}/resourceGroups/${var.terraform_storage_account.resource_group_name}")
  terraform_state_scope             = var.terraform_state_container_access == null ? local.tf_storage_account.id : "${local.tf_storage_account.id}/blobServices/default/containers/${coalesce(try(var.terraform_state_container_access.container_name, null), "${var.environment.domain}-tf-state")}"

  terraform_state_identity_principal_ids = {
    infra_ci = azurerm_user_assigned_identity.infra_ci.principal_id
    infra_cd = azurerm_user_assigned_identity.infra_cd.principal_id
    app_ci   = azurerm_user_assigned_identity.app_ci.principal_id
    app_cd   = azurerm_user_assigned_identity.app_cd.principal_id
    opex_ci  = azurerm_user_assigned_identity.opex_ci.principal_id
    opex_cd  = azurerm_user_assigned_identity.opex_cd.principal_id
  }

  terraform_state_upstream_reader_assignments = {
    for assignment in flatten([
      for container, readers in try(var.terraform_state_container_access.upstream, {}) : concat(
        [
          for identity in readers.identities : {
            key          = jsonencode([container, "identity", identity])
            container    = container
            principal_id = local.terraform_state_identity_principal_ids[identity]
          }
        ],
        [
          for principal_id in readers.principal_ids : {
            key          = jsonencode([container, "principal", principal_id])
            container    = container
            principal_id = principal_id
          }
        ]
      )
    ]) : assignment.key => assignment
  }

  subscription_role_name_prefix = trimspace(data.azurerm_subscription.current.display_name)
  custom_role_definition_names = {
    dx_app_cd_resource_groups                = "${local.subscription_role_name_prefix} DX App CD Resource Groups"
    dx_app_ci_resource_groups                = "${local.subscription_role_name_prefix} DX App CI Resource Groups"
    dx_infra_cd_private_networking           = "${local.subscription_role_name_prefix} DX Infra CD Private Networking"
    dx_infra_cd_resource_groups              = "${local.subscription_role_name_prefix} DX Infra CD Resource Groups"
    dx_infra_cd_subscription                 = "${local.subscription_role_name_prefix} DX Infra CD Subscription"
    dx_infra_cd_subscription_no_rbac_admin   = "${local.subscription_role_name_prefix} DX Infra CD Subscription (No RBAC Admin)"
    dx_infra_ci_resource_groups              = "${local.subscription_role_name_prefix} DX Infra CI Resource Groups"
    dx_infra_ci_subscription                 = "${local.subscription_role_name_prefix} DX Infra CI Subscription"
    dx_infra_ci_subscription_no_storage_keys = "${local.subscription_role_name_prefix} DX Infra CI Subscription (No Storage Key Access)"
  }

  repo_secrets = {
    "ARM_TENANT_ID" = data.azurerm_subscription.current.tenant_id
  }

  infra_ci = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.infra_ci.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  automation_ci = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.infra_ci.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  app_ci = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.app_ci.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  opex_ci = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.opex_ci.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  infra_cd = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.infra_cd.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  automation_cd = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.infra_cd.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  app_cd = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.app_cd.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }

  opex_cd = {
    secrets = {
      "ARM_CLIENT_ID"       = azurerm_user_assigned_identity.opex_cd.client_id
      "ARM_SUBSCRIPTION_ID" = data.azurerm_subscription.current.subscription_id
    }
  }
}
