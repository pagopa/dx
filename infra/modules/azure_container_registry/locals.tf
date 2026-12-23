locals {
  tags = merge(var.tags, {
    ModuleSource  = "DX"
    ModuleVersion = try(jsondecode(file("${path.module}/project.json")).metadata.version, "unknown")
    ModuleName    = try(jsondecode(file("${path.module}/project.json")).name, "unknown")
  })

  # azure-dx provider functions validate and convert either short codes or full region names.
  location = try(provider::dx::convert_location_to_long_format(lower(var.environment.location)), lower(var.environment.location))

  # The container_registry resource type produces an alphanumeric-only DX name (ACR names
  # allow 5-50 alphanumerics); the registry precondition enforces the length limit.
  registry_name = provider::dx::resource_name(merge(var.environment, {
    resource_type = "container_registry"
  }))

  vnet_id                  = var.networking == null ? null : provider::azurerm::normalise_resource_id(var.networking.virtual_network_id)
  parsed_vnet              = var.networking == null ? null : provider::azurerm::parse_resource_id(local.vnet_id)
  vnet_name                = var.networking == null ? null : local.parsed_vnet.resource_name
  vnet_resource_group_name = var.networking == null ? null : local.parsed_vnet.resource_group_name
  vnet_instance_number     = var.networking == null ? null : element(split("-", local.vnet_name), length(split("-", local.vnet_name)) - 1)

  subnet_pep_id = var.networking == null ? null : provider::azurerm::normalise_resource_id("${local.vnet_id}/subnets/${local.pep_subnet_name}")
  pep_subnet_name = var.networking == null ? null : provider::dx::resource_name(merge(var.environment, {
    domain          = "",
    app_name        = "pep",
    resource_type   = "subnet"
    instance_number = local.vnet_instance_number
  }))

  private_dns_zone_id = var.networking == null ? null : try(data.azurerm_private_dns_zone.this[0].id, null)

  private_endpoint_name = provider::dx::resource_name(merge(var.environment, {
    resource_type = "container_registry_private_endpoint"
  }))
}
