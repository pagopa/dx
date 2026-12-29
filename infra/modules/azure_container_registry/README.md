# DX - Azure Container Registry

This module provisions one product-level [Azure Container Registry](https://learn.microsoft.com/azure/container-registry/) (ACR) for private application images. Release workflows publish images and Container Apps pull them with managed identities.

## Diagram

The following diagram illustrates the architecture and relationships between the main components of this module:

![diagram](https://raw.githubusercontent.com/pagopa/dx/refs/heads/main/infra/modules/azure_container_registry/diagram.svg)

## Features

- **Premium SKU**, admin user and anonymous pull disabled.
- **ABAC repository permissions** (`role_assignment_mode = "AbacRepositoryPermissions"`): grant access per repository or repository prefix. Legacy `AcrPull` and `AcrPush` are not honored.
- **ARM-audience authentication** enabled, so Container Apps managed identities can pull images.
- **Optional private endpoint** registered in a `privatelink.azurecr.io` Private DNS zone, with public network access kept enabled.
- **Exact `login_server` output** returned by Azure. Use it as the image hostname; do not derive it from the registry name.

## Where to instantiate it

[`azure_core_infra`](https://registry.terraform.io/modules/pagopa-dx/azure-core-infra/azurerm/latest) uses this module, so every core instance already has its own registry. Do not add another one next to core.

The module is standalone: repositories that don't use `azure_core_infra`, can use it directly. Create one registry per product, not per application, in the Terraform state that owns the product's shared resources. Pass the outputs (`id`, `login_server`) to application states through remote state, data sources, or variables.

The registry name follows DX ordering without hyphens, for example `dxuitncoreimagescr01`. Registry names are globally unique and limited to 5-50 alphanumeric characters.

## Granting access

The registry and its consumers usually live in different states, so this module does not create role assignments. Use the `container_registry` input of [`azure_role_assignments`](https://registry.terraform.io/modules/pagopa-dx/azure-role-assignments/azurerm/latest) (`~> 5.1`) where each identity is owned:

| Identity                                               | Role     | Built-in role                        |
| ------------------------------------------------------ | -------- | ------------------------------------ |
| Release identity that publishes images (App CD)        | `writer` | Container Registry Repository Writer |
| Build identity that reads images (App CI)              | `reader` | Container Registry Repository Reader |
| Container App pull identity (user- or system-assigned) | `reader` | Container Registry Repository Reader |

The [`azure_github_environment_bootstrap`](https://registry.terraform.io/modules/pagopa-dx/azure-github-environment-bootstrap/azurerm/latest) merged resource group roles already grant App CD `writer` and App CI `reader` on ABAC registries in its resource groups, limited to the repository's prefix. Use explicit `azure_role_assignments` entries for Container Apps and any consumer, registry, or resource group not covered by the bootstrap.

[`azure_container_app`](https://registry.terraform.io/modules/pagopa-dx/azure-container-app/azurerm/latest) authenticates its registry pull with `user_assigned_identity_id` when set; otherwise it uses the Container App's system-assigned identity (`principal_id` output). Azure pulls the first image while creating the app, before a system-assigned identity can receive a role. Start with a public placeholder image, grant `reader` to the app identity, then switch to the private image. With a pre-created user-assigned identity, grant `reader` before creating the app.

Each assignment is restricted to repositories by an ABAC condition. Images live under `<owner>/<repository>/<image>`, the default namespace of the Nx container plugin. Grant each identity only its own `<owner>/<repository>/` prefix; a custom `repositoryName` must keep it.

The module grants no registry-wide role. `az acr login --name <login_server>` needs Azure Resource Manager read on the registry, such as subscription Reader when the identity is in the same subscription. ABAC mode affects only data-plane roles. Otherwise, log in to `login_server` with a Microsoft Entra token exchange.

### Writer identity boundary

Federated credentials do not restrict which workflow uses the release identity: any job in the authorized repository that targets its GitHub environment can obtain Writer access. Restrict that environment to trusted release branches or tags with deployment protection rules. ABAC still limits the identity to its granted repositories.

## Private endpoint

Set `networking` to create a private endpoint for the registry. The module derives the existing PEP subnet from `virtual_network_id` (same pattern as `azure_container_app_environment`) and looks up the existing `privatelink.azurecr.io` Private DNS zone in the VNet resource group, unless `private_dns_zone_resource_group_name` is provided.

Public network access stays enabled either way. Images are built and pushed from GitHub-hosted runners, because the self-hosted runners cannot run Docker-in-Docker, so the registry cannot be private-only. The endpoint lets resources in the virtual network, such as Container Apps, pull over the private network. Access is still controlled by the repository roles.

## Usage Example

See the [complete example](https://github.com/pagopa-dx/terraform-azurerm-azure-container-registry/tree/main/examples/complete).

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.16.0 |
| <a name="requirement_azurerm"></a> [azurerm](#requirement\_azurerm) | ~> 5.0 |
| <a name="requirement_dx"></a> [dx](#requirement\_dx) | ~> 0.13 |

## Modules

No modules.

## Resources

| Name | Type |
| ---- | ---- |
| [azurerm_container_registry.this](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/container_registry) | resource |
| [azurerm_private_endpoint.this](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/private_endpoint) | resource |
| [azurerm_private_dns_zone.this](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/data-sources/private_dns_zone) | data source |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_environment"></a> [environment](#input\_environment) | Values used to generate the registry name through the DX provider `resource_name` function (`container_registry` resource type, alphanumeric-only). Instantiate the module once per product, in the single Terraform state that owns the registry. | <pre>object({<br/>    prefix          = string<br/>    env_short       = string<br/>    location        = string<br/>    domain          = optional(string)<br/>    app_name        = string<br/>    instance_number = string<br/>  })</pre> | n/a | yes |
| <a name="input_networking"></a> [networking](#input\_networking) | Optional networking configuration for the Container Registry.<br/>- virtual\_network\_id: Azure Resource ID of the Virtual Network containing the existing PEP subnet; when set, a private endpoint is created in that subnet.<br/>- private\_dns\_zone\_resource\_group\_name: Resource group containing the `privatelink.azurecr.io` Private DNS Zone. If not set, the zone is looked up in the VNet's resource group.<br/>Public network access stays enabled so GitHub-hosted runners can push. | <pre>object({<br/>    virtual_network_id                   = string<br/>    private_dns_zone_resource_group_name = optional(string, null)<br/>  })</pre> | `null` | no |
| <a name="input_resource_group_name"></a> [resource\_group\_name](#input\_resource\_group\_name) | The name of the resource group where the registry is created. | `string` | n/a | yes |
| <a name="input_tags"></a> [tags](#input\_tags) | A map of tags to assign to the resources. | `map(any)` | n/a | yes |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_id"></a> [id](#output\_id) | The resource ID of the container registry. Use it as the scope of repository role assignments. |
| <a name="output_login_server"></a> [login\_server](#output\_login\_server) | The login server returned by Azure. Use it as the image hostname and the Container Apps registry server; do not derive it from the registry name. |
| <a name="output_name"></a> [name](#output\_name) | The name of the container registry. |
| <a name="output_private_endpoint_id"></a> [private\_endpoint\_id](#output\_private\_endpoint\_id) | The ID of the registry private endpoint, or null when networking is not set. |
| <a name="output_resource_group_name"></a> [resource\_group\_name](#output\_resource\_group\_name) | The name of the resource group containing the container registry. |
| <a name="output_role_assignment_mode"></a> [role\_assignment\_mode](#output\_role\_assignment\_mode) | The role assignment mode of the container registry. AbacRepositoryPermissions requires the Container Registry Repository roles. |
| <a name="output_sku"></a> [sku](#output\_sku) | The SKU of the container registry. |
<!-- END_TF_DOCS -->
