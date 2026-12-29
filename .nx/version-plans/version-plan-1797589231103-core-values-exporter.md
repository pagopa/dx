---
azure_core_values_exporter: minor
---

Add the `container_registry` output (`id`, `name`, `resource_group_name`, `login_server`) read from the core state.

The output is `null` until the core state is applied with the `azure_core_infra` version that creates the registry, so release and apply core first.
