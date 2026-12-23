---
azure_container_registry: minor
---

Add the `azure_container_registry` module for one product-level Premium Azure Container Registry.

The registry uses ABAC repository permissions (`role_assignment_mode = "AbacRepositoryPermissions"`), ARM-audience authentication, and disables admin user and anonymous pull. It can optionally create a private endpoint in an existing subnet and register it in an existing `privatelink.azurecr.io` Private DNS zone while keeping public network access enabled for GitHub-hosted runners. Outputs expose the registry ID, name, resource group, and the `login_server` returned by Azure. Requires AzureRM >= 4.81. `azure_core_infra` uses it; repositories without core, such as `io-infra`, can instantiate it directly once per product.
