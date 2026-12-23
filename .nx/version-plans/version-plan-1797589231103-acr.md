---
azure_container_registry: minor
---

Add the `azure_container_registry` module for one product-level Premium Azure Container Registry.

The registry uses ABAC repository permissions (`role_assignment_mode = "AbacRepositoryPermissions"`), ARM-audience authentication, and disables admin user and anonymous pull. It can optionally create a private endpoint in the VNet PEP subnet and register it in an existing `privatelink.azurecr.io` Private DNS zone while keeping public network access enabled for GitHub-hosted runners. Registry and private endpoint names are generated via the `container_registry` and `container_registry_private_endpoint` resource types of the DX Azure provider `resource_name` function. Outputs expose the registry ID, name, resource group, and the `login_server` returned by Azure.

**Release `provider-azure` first**: this module requires `pagopa-dx/azure ~> 0.13` for the new resource types, so init fails until the provider is published.
