variable "principal_id" {
  description = "The ID of the principal to which assign roles. It can be a managed identity."
  type        = string
}

variable "container_registry" {
  description = "A list of repository-scoped role assignments for ABAC-enabled Azure Container Registries"
  type = list(object({
    id                   = string
    role                 = string
    description          = string
    repositories         = optional(list(string), [])
    repository_prefixes  = optional(list(string), [])
    az_acr_login_enabled = optional(bool, false)
  }))

  default = []
}
