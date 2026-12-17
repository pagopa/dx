# DX - Azure Core Infrastructure

![Terraform Module Downloads](https://img.shields.io/terraform/module/dm/pagopa-dx/azure-core-infra/azurerm?logo=terraform&label=downloads&cacheSeconds=5000&link=https%3A%2F%2Fregistry.terraform.io%2Fmodules%2Fpagopa-dx%2Fazure-core-infra%2Fazurerm%2Flatest)

This Terraform module provisions the core infrastructure required for the initial configuration of an Azure subscription.

## Features

- **Virtual Network (VNet)**: Creates a virtual network with subnets for private endpoints.
- **VPN Support**: Optionally provisions a VPN with configurable settings.
- **Resource Groups**: Creates resource groups for the VNet, common resources, and testing environments.
- **Key Vault**: Deploys a common Key Vault with a private endpoint for secure storage.
- **Private DNS Zones**: Configures private DNS zones for all resource types.
- **Log Analytics Workspace**: Creates a Log Analytics Workspace for monitoring and diagnostics.
- **GitHub Runner**: Provisions a GitHub Runner for CI/CD workflows.
- **Merged Custom Roles**: Creates subscription-scoped merged custom roles for DX CI/CD identities and Function App storage access, including opt-in state-safe Infra CI/CD roles.

## Custom Role Naming

Merged custom roles are created at subscription scope and their display name is prefixed with the current Azure subscription display name.

This keeps the role names readable in the Azure portal while avoiding tenant-wide collisions when the same core module is deployed in multiple subscriptions of the same Microsoft Entra tenant.

Example role names:

- `<subscription display name> DX App CI Resource Groups`
- `<subscription display name> DX Infra CD Subscription`
- `<subscription display name> DX Infra CI Subscription (No Storage Key Access)`
- `<subscription display name> DX Infra CD Subscription (No RBAC Admin)`
- `<subscription display name> DX Function Host Storage`

The two additional Infra roles are intended for the bootstrap's opt-in per-container mode; the legacy subscription roles remain unchanged. The CI role omits `Reader and Data Access`, and the CD role omits subscription RBAC administration.

### Publishing private images to ACR

Before enabling ACR publishing in application release workflows, upgrade and re-apply the core infrastructure in each subscription to update its `DX App CD Resource Groups` role. Existing assignments to the GitHub OIDC `app_cd` identity then inherit `AcrPush`; `app_ci` is unchanged.

The `app_cd` federated credential matches the repository and its App CD GitHub environment, not the workflow name. Any job that can use that environment and request an OIDC token can assume `app_cd` and get the same registry permissions. Before re-applying core, restrict each App CD environment's **Deployment branches and tags** to trusted release refs. With `github_environment_bootstrap`, use `repository.app_cd_policy_branches` and `repository.app_cd_policy_tags` (defaults: `main` and no tags). Protect the allowed branches and restrict who can create or update any allowed release tags.

The bootstrap assigns this role on the application's resource group and any groups in `additional_resource_group_ids`. If your registry is in another resource group, add that group to `additional_resource_group_ids` and re-apply the bootstrap. This grants the bootstrap's usual group-level permissions, not just registry access. Use only groups in the application's trust domain.

With **RBAC Registry Permissions**, the role lets App CD push and pull images in every registry in those resource groups. Use one image repository per application for organization, not access isolation. Per-repository ABAC is not supported by this configuration.

In workload infrastructure, grant `AcrPull` separately on the registry to the managed identity that actually pulls the image:

- **Container Apps:** Set `acr_registry` to the registry hostname used in the image name. The `azure_container_app` module uses the identity identified by `user_assigned_identity_id` when set and the app's system-assigned identity when it is `null`.
- **App Service and Function Apps:** Grant access to the identity configured for image pulls. If a deployment slot pulls from ACR using its own system-assigned identity, grant access to that identity too; the app's grant does not cover the slot.

## Usage Example

For detailed usage examples, refer to the [examples folder](https://github.com/pagopa-dx/terraform-azurerm-azure-core-infra/tree/main/example), which includes:

- A [complete example](https://github.com/pagopa-dx/terraform-azurerm-azure-core-infra/tree/main/example/complete) that demonstrates all features and provisions the core infrastructure.
- A [develop example](https://github.com/pagopa-dx/terraform-azurerm-azure-core-infra/tree/main/example/develop) that extends the basic infrastructure with additional resources to bootstrap a development environment on Azure.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.16.0 |
| <a name="requirement_azurerm"></a> [azurerm](#requirement\_azurerm) | ~> 5.0 |
| <a name="requirement_dx"></a> [dx](#requirement\_dx) | ~> 0.12 |

## Modules

| Name | Source | Version |
| ---- | ------ | ------- |
| <a name="module_application_insights"></a> [application\_insights](#module\_application\_insights) | ./modules/application_insights | n/a |
| <a name="module_common_log_analytics"></a> [common\_log\_analytics](#module\_common\_log\_analytics) | ./modules/log_analytics | n/a |
| <a name="module_custom_roles"></a> [custom\_roles](#module\_custom\_roles) | ./modules/custom_roles | n/a |
| <a name="module_dns"></a> [dns](#module\_dns) | ./modules/dns | n/a |
| <a name="module_github_runner"></a> [github\_runner](#module\_github\_runner) | ./modules/github_runner | n/a |
| <a name="module_key_vault"></a> [key\_vault](#module\_key\_vault) | ./modules/key_vault | n/a |
| <a name="module_nat_gateway"></a> [nat\_gateway](#module\_nat\_gateway) | ./modules/nat_gateway | n/a |
| <a name="module_network"></a> [network](#module\_network) | ./modules/networking | n/a |
| <a name="module_vpn"></a> [vpn](#module\_vpn) | ./modules/vpn | n/a |

## Resources

| Name | Type |
| ---- | ---- |
| [azurerm_resource_group.common](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/resource_group) | resource |
| [azurerm_resource_group.gh_runner](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/resource_group) | resource |
| [azurerm_resource_group.network](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/resource_group) | resource |
| [azurerm_resource_group.opex](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/resource_group) | resource |
| [azurerm_resource_group.test](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/resource_group) | resource |
| [azurerm_client_config.current](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/data-sources/client_config) | data source |
| [azurerm_subscription.current](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/data-sources/subscription) | data source |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_ai_mask_ip_address"></a> [ai\_mask\_ip\_address](#input\_ai\_mask\_ip\_address) | Whether to mask IP addresses in Application Insights telemetry data | `bool` | `false` | no |
| <a name="input_cross_cloud_dns_enabled"></a> [cross\_cloud\_dns\_enabled](#input\_cross\_cloud\_dns\_enabled) | Enable cross-cloud DNS resolution with AWS. | `bool` | `false` | no |
| <a name="input_environment"></a> [environment](#input\_environment) | Values which are used to generate resource names and location short names. They are all mandatory except for domain, which should not be used only in the case of a resource used by multiple domains. | <pre>object({<br/>    prefix          = string<br/>    env_short       = string<br/>    location        = string<br/>    domain          = optional(string)<br/>    app_name        = string<br/>    instance_number = string<br/>  })</pre> | n/a | yes |
| <a name="input_nat_enabled"></a> [nat\_enabled](#input\_nat\_enabled) | A boolean flag to enable or disable the creation of a NAT gateway. | `bool` | `false` | no |
| <a name="input_tags"></a> [tags](#input\_tags) | A map of tags to assign to the resources. | `map(any)` | n/a | yes |
| <a name="input_test_enabled"></a> [test\_enabled](#input\_test\_enabled) | A boolean flag to enable or disable the creation of testing resources. | `bool` | `false` | no |
| <a name="input_virtual_network_cidr"></a> [virtual\_network\_cidr](#input\_virtual\_network\_cidr) | The CIDR block defining the IP address range for the virtual network. | `string` | `"10.0.0.0/16"` | no |
| <a name="input_vpn_enabled"></a> [vpn\_enabled](#input\_vpn\_enabled) | A boolean flag to enable or disable the creation of a VPN. | `bool` | `true` | no |
| <a name="input_vpn_use_case"></a> [vpn\_use\_case](#input\_vpn\_use\_case) | Site-to-Site VPN use case. Allowed values: 'default'. | `string` | `"default"` | no |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_application_insights"></a> [application\_insights](#output\_application\_insights) | Details of the Application Insights instance, including its ID, name, and instrumentation key. |
| <a name="output_common_key_vault"></a> [common\_key\_vault](#output\_common\_key\_vault) | Details of the common Key Vault, including its name, ID, and resource group name. |
| <a name="output_common_log_analytics_workspace"></a> [common\_log\_analytics\_workspace](#output\_common\_log\_analytics\_workspace) | Details of the common Log Analytics Workspace, including its ID, name, and workspace ID. |
| <a name="output_common_nat_gateways"></a> [common\_nat\_gateways](#output\_common\_nat\_gateways) | A list of NAT gateways, including their IDs and names. |
| <a name="output_common_pep_snet"></a> [common\_pep\_snet](#output\_common\_pep\_snet) | Details of the private endpoint subnet, including its name and ID. |
| <a name="output_common_resource_group_id"></a> [common\_resource\_group\_id](#output\_common\_resource\_group\_id) | The ID of the common resource group. |
| <a name="output_common_resource_group_name"></a> [common\_resource\_group\_name](#output\_common\_resource\_group\_name) | The name of the common resource group. |
| <a name="output_common_test_snet"></a> [common\_test\_snet](#output\_common\_test\_snet) | Details of the test subnet, including its name and ID. |
| <a name="output_common_vnet"></a> [common\_vnet](#output\_common\_vnet) | Details of the common virtual network, including its name and ID. |
| <a name="output_common_vpn_snet"></a> [common\_vpn\_snet](#output\_common\_vpn\_snet) | Details of the VPN subnet, including its name and ID. |
| <a name="output_dns_forwarder"></a> [dns\_forwarder](#output\_dns\_forwarder) | DNS forwarder configuration and endpoints |
| <a name="output_github_runner"></a> [github\_runner](#output\_github\_runner) | Details of the GitHub runner, including environment ID, resource group name, and subnet ID. |
| <a name="output_network_resource_group_id"></a> [network\_resource\_group\_id](#output\_network\_resource\_group\_id) | The ID of the network resource group. |
| <a name="output_network_resource_group_name"></a> [network\_resource\_group\_name](#output\_network\_resource\_group\_name) | The name of the network resource group. |
| <a name="output_opex_resource_group_id"></a> [opex\_resource\_group\_id](#output\_opex\_resource\_group\_id) | The ID of the OPEX resource group. |
| <a name="output_opex_resource_group_name"></a> [opex\_resource\_group\_name](#output\_opex\_resource\_group\_name) | The name of the OPEX resource group. |
| <a name="output_private_dns_zones"></a> [private\_dns\_zones](#output\_private\_dns\_zones) | List of private DNS zones linked to the virtual network. |
| <a name="output_subscription_id"></a> [subscription\_id](#output\_subscription\_id) | The ID of the Azure subscription. |
| <a name="output_tenant_id"></a> [tenant\_id](#output\_tenant\_id) | The ID of the Azure tenant. |
| <a name="output_test_resource_group_id"></a> [test\_resource\_group\_id](#output\_test\_resource\_group\_id) | The ID of the test resource group (null if testing is disabled). |
| <a name="output_test_resource_group_name"></a> [test\_resource\_group\_name](#output\_test\_resource\_group\_name) | The name of the test resource group (null if testing is disabled). |
| <a name="output_vpn_fqdns"></a> [vpn\_fqdns](#output\_vpn\_fqdns) | The FQDNs for virtual network gateway. |
| <a name="output_vpn_gateway_id"></a> [vpn\_gateway\_id](#output\_vpn\_gateway\_id) | The ID of the virtual network gateway. |
| <a name="output_vpn_public_ips"></a> [vpn\_public\_ips](#output\_vpn\_public\_ips) | The public IP addresses associated with the virtual network gateway. |
<!-- END_TF_DOCS -->
