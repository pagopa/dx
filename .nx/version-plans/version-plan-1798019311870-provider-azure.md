---
provider-azure: minor
---

Add `container_registry` (`cr`) and `container_registry_private_endpoint` (`cr-pep`) resource types to `resource_name`. Container registry names drop hyphens to satisfy the Azure Container Registry alphanumeric-only constraint.
