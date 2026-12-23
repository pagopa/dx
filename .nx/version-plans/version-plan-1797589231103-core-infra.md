---
azure_core_infra: minor
---

Create a Premium Azure Container Registry for every core instance through `azure_container_registry` and expose it in the new `container_registry` output.

The registry is created in the common resource group with ABAC repository permissions and a private endpoint registered in the core `privatelink.azurecr.io` Private DNS zone. Public network access remains enabled so GitHub-hosted runners can push images.

**Impact:** upgrading adds a Premium ACR to every core state (one per environment when you have one core state per environment) and introduces the related fixed cost. No inputs or existing outputs change. **Release `azure_container_registry` first**: this version references it from the Terraform Registry, so core init fails until `azure_container_registry` is published.
