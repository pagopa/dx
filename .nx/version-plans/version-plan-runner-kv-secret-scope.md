---
github_selfhosted_runner_on_container_app_jobs: minor
---

Scope the runner's `Key Vault Secrets User` role to the GitHub credential secrets instead of the whole Key Vault when `use_rbac = true`

The runner identity can no longer read other secrets in the vault. Grant any additional secret explicitly if a workload relied on that access.
