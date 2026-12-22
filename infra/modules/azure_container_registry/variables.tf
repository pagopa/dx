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

  description = "Values used to generate the registry name. Registry names are global and alphanumeric, so hyphens are removed. Instantiate the module once per product, in the single Terraform state that owns the registry."

  validation {
    condition     = contains(["italynorth", "westeurope", "itn", "weu"], lower(var.environment.location))
    error_message = "environment.location must be one of: italynorth, westeurope, itn, weu."
  }

  validation {
    condition     = can(tonumber(var.environment.instance_number))
    error_message = "environment.instance_number must be numeric."
  }
}

variable "resource_group_name" {
  type        = string
  description = "The name of the resource group where the registry is created."
}

variable "private_endpoint" {
  type = object({
    subnet_id           = string
    private_dns_zone_id = string
  })
  default     = null
  description = "Optional private endpoint for the registry. subnet_id is the subnet hosting private endpoints; private_dns_zone_id is the privatelink.azurecr.io Private DNS zone. Public network access stays enabled, so GitHub-hosted runners can still push."

  validation {
    condition = var.private_endpoint == null ? true : (
      lower(try(provider::azurerm::parse_resource_id(var.private_endpoint.subnet_id)["resource_type"], "")) == "subnets"
    )
    error_message = "private_endpoint.subnet_id must be a Microsoft.Network/virtualNetworks/subnets resource ID."
  }

  validation {
    condition = var.private_endpoint == null ? true : (
      lower(try(provider::azurerm::parse_resource_id(var.private_endpoint.private_dns_zone_id)["resource_type"], "")) == "privatednszones"
      && lower(try(provider::azurerm::parse_resource_id(var.private_endpoint.private_dns_zone_id)["resource_name"], "")) == "privatelink.azurecr.io"
    )
    error_message = "private_endpoint.private_dns_zone_id must be the ID of a privatelink.azurecr.io Private DNS zone."
  }
}
