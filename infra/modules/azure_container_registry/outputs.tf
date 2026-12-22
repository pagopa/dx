output "id" {
  description = "The resource ID of the container registry. Use it as the scope of repository role assignments."
  value       = azurerm_container_registry.this.id
}

output "name" {
  description = "The name of the container registry."
  value       = azurerm_container_registry.this.name
}

output "resource_group_name" {
  description = "The name of the resource group containing the container registry."
  value       = azurerm_container_registry.this.resource_group_name
}

output "login_server" {
  description = "The login server returned by Azure. Use it as the image hostname and the Container Apps registry server; do not derive it from the registry name."
  value       = azurerm_container_registry.this.login_server
}

output "sku" {
  description = "The SKU of the container registry."
  value       = azurerm_container_registry.this.sku
}

output "role_assignment_mode" {
  description = "The role assignment mode of the container registry. AbacRepositoryPermissions requires the Container Registry Repository roles."
  value       = azurerm_container_registry.this.role_assignment_mode
}

output "private_endpoint_id" {
  description = "The ID of the registry private endpoint, or null when private_endpoint is not set."
  value       = try(azurerm_private_endpoint.this[0].id, null)
}
