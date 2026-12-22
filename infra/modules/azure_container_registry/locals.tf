locals {
  tags = merge(var.tags, {
    ModuleSource  = "DX"
    ModuleVersion = try(jsondecode(file("${path.module}/project.json")).metadata.version, "unknown")
    ModuleName    = try(jsondecode(file("${path.module}/project.json")).name, "unknown")
  })

  location_short = {
    italynorth = "itn"
    itn        = "itn"
    westeurope = "weu"
    weu        = "weu"
  }[lower(var.environment.location)]

  # Azure requires the full region name; environment.location may be a short code.
  location = {
    itn = "italynorth"
    weu = "westeurope"
  }[local.location_short]

  # The DX naming provider has no ACR resource type, so build the name in the same order
  # (prefix, env, location, domain, app, "cr", instance). ACR names are global and allow only
  # alphanumerics, so hyphens are dropped; the registry precondition enforces 5-50 characters.
  registry_name = lower(join("", [
    var.environment.prefix,
    var.environment.env_short,
    local.location_short,
    replace(var.environment.domain == null ? "" : var.environment.domain, "-", ""),
    replace(var.environment.app_name, "-", ""),
    "cr",
    format("%02d", tonumber(var.environment.instance_number)),
  ]))

  private_endpoint_name = lower(join("-", compact([
    var.environment.prefix,
    var.environment.env_short,
    local.location_short,
    var.environment.domain,
    var.environment.app_name,
    "cr-pep",
    format("%02d", tonumber(var.environment.instance_number)),
  ])))
}
