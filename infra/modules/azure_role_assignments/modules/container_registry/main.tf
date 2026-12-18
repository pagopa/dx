resource "azurerm_role_assignment" "repository" {
  for_each = local.repository_assignments

  role_definition_name = local.role_definition_name[each.value.role]
  scope                = each.value.id
  principal_id         = var.principal_id
  description          = each.value.description
  condition            = each.value.condition
  condition_version    = "2.0"
}
