# DX - Azure Container Registry

This module provisions one product-level [Azure Container Registry](https://learn.microsoft.com/azure/container-registry/) (ACR) for private application images. Release workflows publish images and Container Apps pull them with managed identities.

## Features

- **Premium SKU**, admin user and anonymous pull disabled.
- **ABAC repository permissions** (`role_assignment_mode = "AbacRepositoryPermissions"`): grant access per repository or repository prefix. Legacy `AcrPull` and `AcrPush` are not honored.
- **ARM-audience authentication** enabled, so Container Apps managed identities can pull images.
- **Exact `login_server` output** returned by Azure. Use it as the image hostname; do not derive it from the registry name.

## Where to instantiate it

[`azure_core_infra`](https://registry.terraform.io/modules/pagopa-dx/azure-core-infra/azurerm/latest) uses this module, so every core instance already has its own registry. Do not add another one next to core.

The module is standalone: repositories that don't use `azure_core_infra`, such as `io-infra`, can use it directly. Create one registry per product, not per application, in the Terraform state that owns the product's shared resources. Pass the outputs (`id`, `login_server`) to application states through remote state, data sources, or variables.

The registry name follows DX ordering without hyphens, for example `dxpitncoreimagescr01`. Registry names are globally unique and limited to 5-50 alphanumeric characters.

## Granting access

The registry and its consumers usually live in different states, so this module does not create role assignments. Use the `container_registry` input of [`azure_role_assignments`](https://registry.terraform.io/modules/pagopa-dx/azure-role-assignments/azurerm/latest) (`~> 5.1`) where each identity is owned:

| Identity                                        | Role     | Built-in role                        |
| ----------------------------------------------- | -------- | ------------------------------------ |
| Release identity that publishes images (App CD) | `writer` | Container Registry Repository Writer |
| Each Container App's system-assigned identity   | `reader` | Container Registry Repository Reader |

Each assignment is restricted to repositories by an ABAC condition. Use one repository prefix per application, such as `my-app/`, and grant each identity only its own prefix.

The module grants no registry-wide role. `az acr login --name <login_server>` needs Azure Resource Manager read on the registry, such as subscription Reader when the identity is in the same subscription. ABAC mode affects only data-plane roles. Otherwise, log in to `login_server` with a Microsoft Entra token exchange.

### Writer identity boundary

Federated credentials do not restrict which workflow uses the release identity: any job in the authorized repository that targets its GitHub environment can obtain Writer access. Restrict that environment to trusted release branches or tags with deployment protection rules. ABAC still limits the identity to its granted repositories.

### Validation status

Only mocked Terraform tests cover this module. Before production use, validate in a real subscription that:

- the Writer condition, which follows Microsoft's Reader pattern extended to all four Writer data actions, allows pushes to the granted prefix and denies others;
- a Container App pulls an image with its system-assigned identity and a Reader assignment.
- the release identity can log in to `login_server` and push with the Writer assignment plus ARM read on the registry.

## Usage Example

See the [complete example](https://github.com/pagopa-dx/terraform-azurerm-azure-container-registry/tree/main/examples/complete).

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.16.0 |
| <a name="requirement_azurerm"></a> [azurerm](#requirement\_azurerm) | >= 4.81, < 6.0.0 |

## Modules

No modules.

## Resources

| Name | Type |
| ---- | ---- |
| [azurerm_container_registry.this](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/container_registry) | resource |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_environment"></a> [environment](#input\_environment) | Values used to generate the registry name. Registry names are global and alphanumeric, so hyphens are removed. Instantiate the module once per product, in the single Terraform state that owns the registry. | <pre>object({<br/>    prefix          = string<br/>    env_short       = string<br/>    location        = string<br/>    domain          = optional(string)<br/>    app_name        = string<br/>    instance_number = string<br/>  })</pre> | n/a | yes |
| <a name="input_resource_group_name"></a> [resource\_group\_name](#input\_resource\_group\_name) | The name of the resource group where the registry is created. | `string` | n/a | yes |
| <a name="input_tags"></a> [tags](#input\_tags) | A map of tags to assign to the resources. | `map(any)` | n/a | yes |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_id"></a> [id](#output\_id) | The resource ID of the container registry. Use it as the scope of repository role assignments. |
| <a name="output_login_server"></a> [login\_server](#output\_login\_server) | The login server returned by Azure. Use it as the image hostname and the Container Apps registry server; do not derive it from the registry name. |
| <a name="output_name"></a> [name](#output\_name) | The name of the container registry. |
| <a name="output_resource_group_name"></a> [resource\_group\_name](#output\_resource\_group\_name) | The name of the resource group containing the container registry. |
| <a name="output_role_assignment_mode"></a> [role\_assignment\_mode](#output\_role\_assignment\_mode) | The role assignment mode of the container registry. AbacRepositoryPermissions requires the Container Registry Repository roles. |
| <a name="output_sku"></a> [sku](#output\_sku) | The SKU of the container registry. |
<!-- END_TF_DOCS -->
