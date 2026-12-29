locals {
  # Repository targeted by the data-plane request, e.g. "my-app/api" for my-app/api:1.0.
  repository_name_attribute = "@Request[Microsoft.ContainerRegistry/registries/repositories:name]"

  # All DataActions of each built-in role. The condition applies only to the actions it
  # names, so any action left out here would be granted on every repository.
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

  norm_registries = [for registry in var.container_registry : merge(registry, {
    id   = provider::azurerm::normalise_resource_id(registry.id)
    role = lower(registry.role)
    # ABAC condition v2 with this shape:
    #   (!(ActionMatches{a1}) AND ... AND !(ActionMatches{aN}))
    #   OR (<repository> StringStartsWithIgnoreCase '<prefix>' OR <repository> StringEqualsIgnoreCase '<name>' ...)
    # The first group is true only when the request is none of the role's data actions, so
    # those requests pass unchanged. Every listed data action must instead match one of the
    # granted prefixes or repository names. Repository names are case-insensitive in ACR,
    # hence the IgnoreCase operators. Prefixes end with "/" (enforced in the root variable
    # validation) so "my-app/" cannot match "my-app-other/..."; the same validation only
    # allows [a-z0-9._/-], which keeps quotes out of the condition string.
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

  # Keyed by the normalised registry ID and role, so the ID must be known at plan time:
  # pass an existing registry ID rather than one created in the same apply.
  repository_assignments = {
    for registry in local.norm_registries : "${lower(registry.id)}|${registry.role}" => registry
  }
}
