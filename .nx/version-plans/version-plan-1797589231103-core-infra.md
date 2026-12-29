---
azure_core_infra: minor
---

Create a Premium Azure Container Registry for every core instance through `azure_container_registry` and expose it in the new `container_registry` output.

The registry is created in the common resource group with ABAC repository permissions and a private endpoint registered in the core `privatelink.azurecr.io` Private DNS zone. Public network access remains enabled so GitHub-hosted runners can push images.

The merged `DX App CD Resource Groups` custom role now includes **Container Registry Repository Writer**, and `DX App CI Resource Groups` includes **Container Registry Repository Reader**. Existing resource group assignments inherit the data actions; the bootstrap restricts them with an ABAC condition to the repository prefix. Re-apply core in subscriptions using ACR publishing so the custom roles gain these data actions.

**Impact:** upgrading adds a Premium ACR to every core state (one per environment when you have one core state per environment) and introduces the related fixed cost. No inputs or existing outputs change. Core now also manages the `privatelink.azurecr.io` Private DNS zone in the network resource group: if an existing core state already has that zone created outside this module in the same resource group, import it before applying (`terraform import 'module.dns.azurerm_private_dns_zone.private_dns_zones["acr"]' /subscriptions/<subscription-id>/resourceGroups/<network-resource-group>/providers/Microsoft.Network/privateDnsZones/privatelink.azurecr.io`). **Release `azure_container_registry` first**: this version references it from the Terraform Registry, so core init fails until `azure_container_registry` is published.
