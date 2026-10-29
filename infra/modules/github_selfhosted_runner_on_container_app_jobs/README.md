# DX Typescript - GitHub SelfHosted Runner on Azure Container App Job

![Terraform Module Downloads](https://img.shields.io/terraform/module/dm/pagopa-dx/github-selfhosted-runner-on-container-app-jobs/azurerm?logo=terraform&label=downloads&cacheSeconds=5000&link=https%3A%2F%2Fregistry.terraform.io%2Fmodules%2Fpagopa-dx%2Fgithub-selfhosted-runner-on-container-app-jobs%2Fazurerm%2Flatest)

This module creates a Container App Job to be used as a GitHub self-hosted runner. Using a self-hosted runner is essential when you need to reach private resources in terms of networking from a GitHub workflow.

## Diagram

![diagram](https://raw.githubusercontent.com/pagopa/dx/main/infra/modules/github_selfhosted_runner_on_container_app_jobs/diagram.svg)

## Features

- **Container App Job**: Deploys a Container App Job in the specified Azure Container App Environment.
- **Managed Identity**: Provides System Assigned Managed Identity for secure authentication with Azure resources.
- **Key Vault Access**: Grant read access to the GitHub credential secrets only (per-secret scope when `use_rbac = true`).
- **Auto GitHub Registration**: Automatically scale and register as self-hosted runner in the target repository.

## Authentication

This module authenticates with GitHub using a **GitHub App**. Before applying,
the Key Vault must contain the following secrets:

| Secret name                         | Description                                 |
| ----------------------------------- | ------------------------------------------- |
| `github-runner-app-id`              | The numeric GitHub App ID used by KEDA      |
| `github-runner-app-client-id`       | The GitHub App Client ID                    |
| `github-runner-app-installation-id` | The App installation ID on the organization |
| `github-runner-app-key`             | The App private key in PEM format           |

The DX runner image uses the Client ID to register. The default image
`ghcr.io/pagopa/github-self-hosted-runner-azure:latest` is maintained separately
and currently uses the App ID for registration; KEDA also requires the App ID.

The app-based E2E fixture uses the DX runner image. Its scheduled workflow
requires the `E2E_GITHUB_APP_CLIENT_ID` secret in the `automation-uat-cd`
GitHub environment.

Set `no_default_labels = true` when a runner must accept only its custom labels.
Enable `use_labels`, provide at least one non-blank label in `override_labels`,
and use the DX runner image (`ghcr.io/pagopa/dx-github-self-hosted-runner:latest`)
or a custom image that supports `RUNNER_NO_DEFAULT_LABELS`. The default image
does not support this option.

See [Obtaining GitHub App credentials](https://dx.pagopa.it/docs/monorepository-setup#obtaining-github-app-credentials)
for step-by-step instructions on how to create the App and populate these secrets.

## Usage Example

```hcl
module "github_runner" {
  source  = "pagopa-dx/github-selfhosted-runner-on-container-app-jobs/azurerm"
  version = "~> 1.0"

  environment = {
    prefix          = "dx"
    env_short       = "d"
    location        = "italynorth"
    instance_number = "01"
  }

  repository = {
    owner = "pagopa"
    name  = "my-repository"
  }

  container_app_environment = {
    id       = data.azurerm_container_app_environment.runner.id
    location = "italynorth"
  }

  key_vault = {
    name                = "my-keyvault"
    resource_group_name = "common-rg"
  }

  use_github_app = true

  tags = local.tags
}
```

<!-- markdownlint-disable -->
<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.16.0 |
| <a name="requirement_azurerm"></a> [azurerm](#requirement\_azurerm) | >= 5.0.0, < 6.0.0 |
| <a name="requirement_dx"></a> [dx](#requirement\_dx) | ~> 0.12 |

## Modules

No modules.

## Resources

| Name | Type |
| ---- | ---- |
| [azurerm_container_app_job.github_runner](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/container_app_job) | resource |
| [azurerm_key_vault_access_policy.keyvault_containerapp](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/key_vault_access_policy) | resource |
| [azurerm_role_assignment.keyvault_containerapp](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/role_assignment) | resource |
| [azurerm_client_config.current](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/data-sources/client_config) | data source |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_container_app_environment"></a> [container\_app\_environment](#input\_container\_app\_environment) | Configuration for the Container App Environment. | <pre>object({<br/>    id                          = string<br/>    location                    = string<br/>    replica_timeout_in_seconds  = optional(number, 1800)<br/>    polling_interval_in_seconds = optional(number, 30)<br/>    min_instances               = optional(number, 0)<br/>    max_instances               = optional(number, 30)<br/>    use_labels                  = optional(bool, false)<br/>    override_labels             = optional(list(string), [])<br/>    no_default_labels           = optional(bool, false)<br/>    cpu                         = optional(number, 1.5)<br/>    memory                      = optional(string, "3Gi")<br/>    image                       = optional(string, "ghcr.io/pagopa/github-self-hosted-runner-azure:latest")<br/>    env_vars                    = optional(map(string), {})<br/>    secrets                     = optional(map(string), {})<br/>  })</pre> | n/a | yes |
| <a name="input_environment"></a> [environment](#input\_environment) | Values which are used to generate resource names and location short names.<br/>They are all mandatory except for domain, which should not be used only in the case of a resource used by multiple domains. | <pre>object({<br/>    prefix          = string<br/>    env_short       = string<br/>    location        = string<br/>    instance_number = string<br/>  })</pre> | n/a | yes |
| <a name="input_key_vault"></a> [key\_vault](#input\_key\_vault) | Details of the Key Vault used to store GitHub credentials.<br/>The field 'secret\_name' is used only when 'use\_github\_app' is set to false. | <pre>object({<br/>    name                = string<br/>    resource_group_name = string<br/>    use_rbac            = optional(bool, false)<br/>    secret_name         = optional(string, "github-runner-pat")<br/>  })</pre> | n/a | yes |
| <a name="input_repository"></a> [repository](#input\_repository) | Details of the GitHub repository, including the owner and repository name. | <pre>object({<br/>    owner = optional(string, "pagopa")<br/>    name  = string<br/>  })</pre> | n/a | yes |
| <a name="input_resource_group_name"></a> [resource\_group\_name](#input\_resource\_group\_name) | The name of the resource group where the Container App Job will be deployed. Defaults to null. | `string` | `null` | no |
| <a name="input_tags"></a> [tags](#input\_tags) | A map of tags to assign to the resources. | `map(any)` | n/a | yes |
| <a name="input_use_github_app"></a> [use\_github\_app](#input\_use\_github\_app) | Set true to use GitHub App authentication instead of a Personal Access Token.<br/>If true, the module expects the Key Vault to contain the following secrets:<br/>  - github-runner-app-installation-id: GitHub App Installation ID<br/>  - github-runner-app-id: GitHub App ID for KEDA<br/>  - github-runner-app-client-id: GitHub App Client ID for runner authentication<br/>  - github-runner-app-key: GitHub App private key in PEM format | `bool` | `false` | no |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_container_app_job"></a> [container\_app\_job](#output\_container\_app\_job) | Details of the GitHub self-hosted runner container app job, including ID, name, and resource group name. |
<!-- END_TF_DOCS -->
