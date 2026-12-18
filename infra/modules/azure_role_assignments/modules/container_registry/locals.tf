locals {
  repository_name_attribute = "@Request[Microsoft.ContainerRegistry/registries/repositories:name]"

  # Conditions must gate every DataAction of the role; an omitted action stays unconditioned.
  data_actions = {
    reader = [
      "Microsoft.ContainerRegistry/registries/repositories/content/read",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/read",
    ]
    writer = [
      "Microsoft.ContainerRegistry/registries/repositories/content/read",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/read",
      "Microsoft.ContainerRegistry/registries/repositories/content/write",
      "Microsoft.ContainerRegistry/registries/repositories/metadata/write",
    ]
  }

  role_definition_name = {
    reader = "Container Registry Repository Reader"
    writer = "Container Registry Repository Writer"
  }

  # Grants the control-plane registry read used by `az acr login`; it is not repository scoped.
  login_role_definition_name = "Container Registry Configuration Reader and Data Access Configuration Reader"

  norm_registries = [for registry in var.container_registry : merge(registry, {
    id   = provider::azurerm::normalise_resource_id(registry.id)
    role = lower(registry.role)
    condition = join("", [
      "((",
      join(" AND ", [for action in local.data_actions[lower(registry.role)] : "!(ActionMatches{'${action}'})"]),
      ") OR (",
      join(" OR ", concat(
        [for prefix in sort(distinct(registry.repository_prefixes)) : "${local.repository_name_attribute} StringStartsWithIgnoreCase '${prefix}'"],
        [for repository in sort(distinct(registry.repositories)) : "${local.repository_name_attribute} StringEqualsIgnoreCase '${repository}'"],
      )),
      "))",
    ])
  })]

  repository_assignments = {
    for registry in local.norm_registries : "${lower(registry.id)}|${registry.role}" => registry
  }

  login_assignments = {
    for registry in local.norm_registries : lower(registry.id) => registry... if registry.az_acr_login_enabled
  }
}
