---
provider-azure: minor
---

Add `container_registry` (`cr`) and `container_registry_private_endpoint` (`cr-pep`) resource types to `resource_name`. Container registry names drop hyphens to satisfy the Azure Container Registry alphanumeric-only constraint.

Extend `resource_name` location validation to all short codes and full region names supported by the `convert_location_to_short_format` and `convert_location_to_long_format` functions (`gwc`, `itn`, `neu`, `spc`, `swc`, `weu` and their full Azure region names).
