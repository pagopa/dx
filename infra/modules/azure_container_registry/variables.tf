variable "tags" {
  type        = map(any)
  description = "A map of tags to assign to the resources."
}

variable "environment" {
  type = object({
    prefix          = string
    env_short       = string
    location        = string
    domain          = optional(string)
    app_name        = string
    instance_number = string
  })

  description = "Values used to generate the registry name through the DX provider `resource_name` function (`container_registry` resource type, alphanumeric-only). Instantiate the module once per product, in the single Terraform state that owns the registry."
}

variable "resource_group_name" {
  type        = string
  description = "The name of the resource group where the registry is created."
}

variable "networking" {
  type = object({
    virtual_network_id                   = string
    private_dns_zone_resource_group_name = optional(string, null)
  })
  default     = null
  description = <<-EOT
    Optional networking configuration for the Container Registry.
    - virtual_network_id: Azure Resource ID of the Virtual Network containing the existing PEP subnet; when set, a private endpoint is created in that subnet.
    - private_dns_zone_resource_group_name: Resource group containing the `privatelink.azurecr.io` Private DNS Zone. If not set, the zone is looked up in the VNet's resource group.
    Public network access stays enabled so GitHub-hosted runners can push.
  EOT
}
