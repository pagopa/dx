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
