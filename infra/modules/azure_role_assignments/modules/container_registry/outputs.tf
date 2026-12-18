output "azurerm_role_assignment" {
  value = merge(azurerm_role_assignment.repository, { for key, value in azurerm_role_assignment.login : "${key}|login" => value })
}
