---
azure_role_assignments: minor
---

Add repository-scoped Container Registry role assignments through the new `container_registry` input.

`reader` maps to Container Registry Repository Reader and `writer` maps to Container Registry Repository Writer. Each assignment carries an ABAC condition limited to `repository_prefixes` or `repositories`; registry-wide access is rejected. Requires an ABAC-enabled registry (`role_assignment_mode = "AbacRepositoryPermissions"`).
