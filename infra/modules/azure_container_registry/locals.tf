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

  # The DX naming provider has no ACR resource type; follow the same order and drop hyphens.
  registry_name = lower(join("", [
    var.environment.prefix,
    var.environment.env_short,
    local.location_short,
    replace(var.environment.domain == null ? "" : var.environment.domain, "-", ""),
    replace(var.environment.app_name, "-", ""),
    "cr",
    format("%02d", tonumber(var.environment.instance_number)),
  ]))
}
