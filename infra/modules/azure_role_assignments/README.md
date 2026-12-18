# DX - Azure Role Assignments

![Terraform Module Downloads](https://img.shields.io/terraform/module/dm/pagopa-dx/azure-role-assignments/azurerm?label=downloads&cacheSeconds=5000&link=https%3A%2F%2Fregistry.terraform.io%2Fmodules%2Fpagopa-dx%2Fazure-role-assignments%2Fazurerm%2Flatest&logo=terraform)

This module abstracts the complexity of Azure IAM roles by providing a streamlined, developer-friendly way to assign permissions to various Azure resources.

Instead of memorizing dozens of Azure Built-in Role names (like _"Storage Blob Data Contributor"_ or _"Cosmos DB Built-in Data Reader"_), this module allows you to simply request `"reader"`, `"writer"`, or `"owner"` for a specific resource, and it handles the exact mapping under the hood.

## 🌟 Features

- **Standardized Abstraction**: Exposes only three generic roles (`"reader"`, `"writer"`, `"owner"`) across all supported services.
- **Granular Scoping**: Assign roles at the account/namespace level, or drill down to specific queues, topics, containers, or collections.
- **Multi-Resource Batching**: Pass lists of assignments for different services simultaneously to a single principal.
- **Supported Resources**: Cosmos DB, Redis (Azure Cache for Redis & Azure Managed Redis), Key Vault, Storage (Table, Blob, Queue), Event Hub, Service Bus, API Management, App Configuration, Container Registry (ABAC repository permissions).
- **Observability via description**: Each assignment requires a `description` to provide context on why the permission is needed, improving auditability and maintainability.

## 🚀 Quick Usage Example

Assign multiple roles to a managed identity (e.g., an App Service) using our simplified abstraction:

```hcl
module "role_assignments" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 1.0" # Always check for the latest version

  principal_id    = azurerm_user_assigned_identity.app_identity.principal_id
  subscription_id = data.azurerm_subscription.current.subscription_id

  # Give write access to a specific Blob Container
  storage_blob = [
    {
      storage_account_name = "mystorageacct"
      resource_group_name  = "rg-storage"
      container_name       = "documents"
      role                 = "writer"
      description          = "Allow web app to write documents"
    }
  ]

  # Give read/write access to Key Vault secrets, but no access to keys
  key_vault = [
    {
      name                = "mykeyvault"
      resource_group_name = "rg-security"
      description         = "Allow web app to read configuration secrets and write certificates"
      roles = {
        secrets      = "reader"
        certificates = "writer"
      }
    }
  ]

  # Grant data-plane access to Azure Managed Redis instances
  managed_redis = [
    {
      id          = azurerm_managed_redis.cache.id
      role        = "writer"
      description = "Allow web app to write data to the managed Redis cache"
    },
  ]
}
```

## Usage Examples

For usage examples, refer to the [examples folder](https://github.com/pagopa-dx/terraform-azurerm-azure-role-assignments/tree/main/examples), which includes:

- A [Function App example](https://github.com/pagopa-dx/terraform-azurerm-azure-role-assignments/tree/main/examples/function_app) demonstrating role assignments for a Function App.
- A [Service Bus example](https://github.com/pagopa-dx/terraform-azurerm-azure-role-assignments/tree/main/examples/service_bus) demonstrating role assignments for a Service Bus.
- A [Users Assigned Identity example](https://github.com/pagopa-dx/terraform-azurerm-azure-role-assignments/tree/main/examples/users_assigned_identity) showcasing role assignments for Storage Blobs, Queues, and Tables to a user.

## Redis support

This module supports both Redis flavors through two distinct inputs:

- `redis` — assignments for **Azure Cache for Redis** (legacy). Uses the
  built-in `Data Owner` / `Data Contributor` / `Data Reader` access policies
  and supports the `reader`, `writer`, and `owner` roles.
- `managed_redis` — assignments for **Azure Managed Redis (AMR)**. Supports three
  roles: `reader` (control-plane read-only via _Azure Managed Redis Reader_),
  `writer` (data-plane access via the built-in `default` access policy), and
  `owner` (both control-plane via _Azure Managed Redis Contributor_ and data-plane
  access). Input is a list of objects with `id` (AMR resource ID), `role`, and
  `description`.

## Container Registry support

`container_registry` grants repository-scoped access on registries configured
with `role_assignment_mode = "AbacRepositoryPermissions"`, such as those created
by the `azure_container_registry` module:

- `reader` → _Container Registry Repository Reader_ (pull). Assign it to the
  identity that pulls images, such as a Container App's system-assigned identity.
- `writer` → _Container Registry Repository Writer_ (push and pull). Assign it
  to the release identity that publishes images.

Every assignment carries a version 2.0 ABAC condition that gates all data
actions of the role by repository name, so set `repository_prefixes` (ending
with `/`), `repositories`, or both. Registry-wide access is rejected. Legacy
`AcrPull` and `AcrPush` are not honored by ABAC-enabled registries and are not
used. The `id` must be known at plan time: when the registry is created in the
same state, build the ID from known values.

```hcl
module "app_registry_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id    = module.container_app.principal_id
  subscription_id = data.azurerm_subscription.current.subscription_id

  container_registry = [{
    id                  = var.registry_id
    role                = "reader"
    repository_prefixes = ["my-app/"]
    description         = "Pull my-app images"
  }]
}
```

`az acr login` reads registry configuration through Azure Resource Manager,
which the repository roles do not grant. Set `az_acr_login_enabled = true` to
also assign _Container Registry Configuration Reader and Data Access
Configuration Reader_ on the registry. That role is not repository scoped and
includes other registry configuration reads.

The Writer condition follows Microsoft's published Reader pattern extended to
all four Writer data actions. Microsoft documents only Reader examples, so
compare it with the condition the Azure portal generates and test a push
before relying on it in production.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.16.0 |
| <a name="requirement_azurerm"></a> [azurerm](#requirement\_azurerm) | >= 4.60, < 6.0.0 |

## Modules

| Name | Source | Version |
| ---- | ------ | ------- |
| <a name="module_apim"></a> [apim](#module\_apim) | ./modules/apim | n/a |
| <a name="module_app_config"></a> [app\_config](#module\_app\_config) | ./modules/app_config | n/a |
| <a name="module_container_registry"></a> [container\_registry](#module\_container\_registry) | ./modules/container_registry | n/a |
| <a name="module_cosmos"></a> [cosmos](#module\_cosmos) | ./modules/cosmos | n/a |
| <a name="module_event_hub"></a> [event\_hub](#module\_event\_hub) | ./modules/event_hub | n/a |
| <a name="module_key_vault"></a> [key\_vault](#module\_key\_vault) | ./modules/key_vault | n/a |
| <a name="module_managed_redis"></a> [managed\_redis](#module\_managed\_redis) | ./modules/managed_redis | n/a |
| <a name="module_redis"></a> [redis](#module\_redis) | ./modules/redis | n/a |
| <a name="module_service_bus"></a> [service\_bus](#module\_service\_bus) | ./modules/service_bus | n/a |
| <a name="module_storage_account"></a> [storage\_account](#module\_storage\_account) | ./modules/storage_account | n/a |

## Resources

No resources.

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_apim"></a> [apim](#input\_apim) | List of role assignments for Azure API Management (APIM) instances.<br/><br/>REQUIRED FIELDS:<br/>- name: Name of the API Management instance<br/>- resource\_group\_name: Resource group containing the APIM instance<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose | <pre>list(object({<br/>    name                = string<br/>    resource_group_name = string<br/>    role                = string<br/>    description         = string<br/>  }))</pre> | `[]` | no |
| <a name="input_app_config"></a> [app\_config](#input\_app\_config) | List of role assignments for Azure App Configuration stores.<br/><br/>REQUIRED FIELDS:<br/>- name: Name of the App Configuration store<br/>- resource\_group\_name: Resource group containing the App Configuration store<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose | <pre>list(object({<br/>    name                = string<br/>    resource_group_name = string<br/>    role                = string<br/>    description         = string<br/>  }))</pre> | `[]` | no |
| <a name="input_container_registry"></a> [container\_registry](#input\_container\_registry) | List of repository-scoped role assignments for Azure Container Registries<br/>configured with role\_assignment\_mode = "AbacRepositoryPermissions".<br/><br/>REQUIRED FIELDS:<br/>- id: Full Azure resource ID of the container registry<br/>  (e.g., /subscriptions/{subId}/resourceGroups/{rgName}/providers/Microsoft.ContainerRegistry/registries/{name})<br/>- role: Permission level - MUST be one of: "reader", "writer"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>REPOSITORY SCOPE (at least one entry is required):<br/>- repository\_prefixes: Repository prefixes ending with "/" (e.g., "my-app/")<br/>- repositories: Exact repository names (e.g., "my-app/api")<br/><br/>OPTIONAL FIELDS:<br/>- az\_acr\_login\_enabled: Also assign "Container Registry Configuration Reader and<br/>  Data Access Configuration Reader" on the registry so `az acr login` can read<br/>  registry configuration through ARM (default: false). This role is not<br/>  repository scoped.<br/><br/>Role mapping:<br/>- reader → Container Registry Repository Reader (pull)<br/>- writer → Container Registry Repository Writer (push and pull)<br/><br/>Each assignment has an ABAC condition that gates all role data actions by<br/>repository name. Legacy AcrPull and AcrPush roles are not honored by<br/>ABAC-enabled registries and are not used. | <pre>list(object({<br/>    id                   = string<br/>    role                 = string<br/>    description          = string<br/>    repositories         = optional(list(string), [])<br/>    repository_prefixes  = optional(list(string), [])<br/>    az_acr_login_enabled = optional(bool, false)<br/>  }))</pre> | `[]` | no |
| <a name="input_cosmos"></a> [cosmos](#input\_cosmos) | List of role assignments for Azure Cosmos DB accounts.<br/><br/>REQUIRED FIELDS:<br/>- account\_name: Name of the Cosmos DB account<br/>- resource\_group\_name: Resource group containing the account<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- database: Database name (default: "*" for all databases)<br/>- collections: List of collection names (default: ["*"] for all collections) | <pre>list(object({<br/>    account_name        = string<br/>    resource_group_name = string<br/>    role                = string<br/>    description         = string<br/>    database            = optional(string, "*")<br/>    collections         = optional(list(string), ["*"])<br/>  }))</pre> | `[]` | no |
| <a name="input_event_hub"></a> [event\_hub](#input\_event\_hub) | List of role assignments for Azure Event Hubs.<br/><br/>REQUIRED FIELDS:<br/>- namespace\_name: Name of the Event Hubs namespace<br/>- resource\_group\_name: Resource group containing the namespace<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- event\_hub\_names: List of specific Event Hub names within the namespace (default: ["*"] for all Event Hubs) | <pre>list(object({<br/>    namespace_name      = string<br/>    resource_group_name = string<br/>    event_hub_names     = optional(list(string), ["*"])<br/>    role                = string<br/>    description         = string<br/>  }))</pre> | `[]` | no |
| <a name="input_key_vault"></a> [key\_vault](#input\_key\_vault) | List of role assignments for Azure Key Vault instances.<br/><br/>REQUIRED FIELDS:<br/>- name: Name of the Key Vault<br/>- resource\_group\_name: Resource group containing the Key Vault<br/>- description: Human-readable description of the role assignment purpose<br/>- roles: Object specifying base permissions for each Key Vault functionality:<br/>  - secrets: Role for secrets - MUST be one of: "reader", "writer", "owner", or not set (empty for no access)<br/>  - certificates: Role for certificates - MUST be one of: "reader", "writer", "owner", or not set (empty for no access)<br/>  - keys: Role for keys - MUST be one of: "reader", "writer", "owner", or not set (empty for no access)<br/><br/>OPTIONAL FIELDS:<br/>- has\_rbac\_support: Set to true if Key Vault uses Azure RBAC for authorization (default: true, access policies will be created for vaults without RBAC support otherwise, role assignments for vaults with RBAC support)<br/>- override\_roles: Advanced - list of Access Policies permissions to override module-defined ones. Has no effect when has\_rbac\_support is true. | <pre>list(object({<br/>    name                = string<br/>    resource_group_name = string<br/>    has_rbac_support    = optional(bool, null)<br/>    description         = string<br/>    roles = object({<br/>      secrets      = optional(string, "")<br/>      certificates = optional(string, "")<br/>      keys         = optional(string, "")<br/>    })<br/><br/>    override_roles = optional(object({<br/>      secrets      = optional(list(string), [])<br/>      certificates = optional(list(string), [])<br/>      keys         = optional(list(string), [])<br/>      }), {<br/>      secrets      = []<br/>      certificates = []<br/>      keys         = []<br/>    })<br/>  }))</pre> | `[]` | no |
| <a name="input_managed_redis"></a> [managed\_redis](#input\_managed\_redis) | List of role assignments for Azure Managed Redis (AMR) instances.<br/><br/>REQUIRED FIELDS:<br/>- id: Full Azure resource ID of the Azure Managed Redis instance<br/>  (e.g., /subscriptions/{subId}/resourceGroups/{rgName}/providers/Microsoft.Cache/redisEnterprise/{name})<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>Role mapping:<br/>- reader → Azure Managed Redis Reader (control-plane read-only)<br/>- writer → data-plane "default" access policy (Redis commands)<br/>- owner  → Azure Managed Redis Contributor (control-plane) + data-plane "default" access policy<br/><br/>Note: this variable targets Azure Managed Redis. For legacy Azure Cache for<br/>Redis, use the `redis` variable instead. | <pre>list(object({<br/>    id          = string<br/>    role        = string<br/>    description = string<br/>  }))</pre> | `[]` | no |
| <a name="input_principal_id"></a> [principal\_id](#input\_principal\_id) | The ID of the principal (user, group, service principal, or managed identity) to which roles will be assigned.<br/>  For managed identities, use the principal\_id output from the identity resource. | `string` | n/a | yes |
| <a name="input_redis"></a> [redis](#input\_redis) | List of role assignments for Azure Cache for Redis instances.<br/><br/>REQUIRED FIELDS:<br/>- cache\_name: Name of the Redis cache instance<br/>- resource\_group\_name: Resource group containing the cache<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- username: Redis username for the access policy (used in Redis ACLs)<br/>- description: Human-readable description of the role assignment purpose | <pre>list(object({<br/>    cache_name          = string<br/>    resource_group_name = string<br/>    role                = string<br/>    username            = string<br/>    description         = string<br/>  }))</pre> | `[]` | no |
| <a name="input_service_bus"></a> [service\_bus](#input\_service\_bus) | List of role assignments for Azure Service Bus.<br/><br/>REQUIRED FIELDS:<br/>- namespace\_name: Name of the Service Bus namespace<br/>- resource\_group\_name: Resource group containing the namespace<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- queue\_names: List of specific queue names (default: [] for namespace-level access only)<br/>- topic\_names: List of specific topic names (default: [] for namespace-level access only)<br/>- subscriptions: Map of topic names to lists of subscription names. Each key is a topic name, each value is a list of subscription names under that topic. | <pre>list(object({<br/>    namespace_name      = string<br/>    resource_group_name = string<br/>    queue_names         = optional(list(string), [])<br/>    topic_names         = optional(list(string), [])<br/>    subscriptions       = optional(map(list(string)), {})<br/>    role                = string<br/>    description         = string<br/>  }))</pre> | `[]` | no |
| <a name="input_storage_blob"></a> [storage\_blob](#input\_storage\_blob) | List of role assignments for Azure Storage Blob containers.<br/><br/>REQUIRED FIELDS:<br/>- storage\_account\_name: Name of the Storage Account<br/>- resource\_group\_name: Resource group containing the Storage Account<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- container\_name: Specific container name (default: "*" for all containers)<br/>- container\_resource\_manager\_id: Azure Resource Manager ID of a specific container (alternative to container\_name for granular scope) | <pre>list(object({<br/>    storage_account_name          = string<br/>    resource_group_name           = string<br/>    container_name                = optional(string, "*")<br/>    container_resource_manager_id = optional(string, null)<br/>    role                          = string<br/>    description                   = string<br/>  }))</pre> | `[]` | no |
| <a name="input_storage_queue"></a> [storage\_queue](#input\_storage\_queue) | List of role assignments for Azure Storage Queues.<br/><br/>REQUIRED FIELDS:<br/>- storage\_account\_name: Name of the Storage Account<br/>- resource\_group\_name: Resource group containing the Storage Account<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- queue\_name: Specific queue name (default: "*" for all queues)<br/>- queue\_resource\_manager\_id: Azure Resource Manager ID of a specific queue (alternative to queue\_name for granular scope) | <pre>list(object({<br/>    storage_account_name      = string<br/>    resource_group_name       = string<br/>    queue_name                = optional(string, "*")<br/>    queue_resource_manager_id = optional(string, null)<br/>    role                      = string<br/>    description               = string<br/>  }))</pre> | `[]` | no |
| <a name="input_storage_table"></a> [storage\_table](#input\_storage\_table) | List of role assignments for Azure Storage Tables.<br/><br/>REQUIRED FIELDS:<br/>- storage\_account\_name: Name of the Storage Account<br/>- resource\_group\_name: Resource group containing the Storage Account<br/>- role: Permission level - MUST be one of: "reader", "writer", "owner"<br/>- description: Human-readable description of the role assignment purpose<br/><br/>OPTIONAL FIELDS:<br/>- table\_name: Specific table name (default: "*" for all tables)<br/>- table\_resource\_manager\_id: Azure Resource Manager ID of a specific table (alternative to table\_name for granular scope) | <pre>list(object({<br/>    storage_account_name      = string<br/>    resource_group_name       = string<br/>    table_name                = optional(string, "*")<br/>    table_resource_manager_id = optional(string, null)<br/>    role                      = string<br/>    description               = string<br/>  }))</pre> | `[]` | no |
| <a name="input_subscription_id"></a> [subscription\_id](#input\_subscription\_id) | The ID of the subscription where the target resources are located. | `string` | n/a | yes |

## Outputs

No outputs.
<!-- END_TF_DOCS -->
