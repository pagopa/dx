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
