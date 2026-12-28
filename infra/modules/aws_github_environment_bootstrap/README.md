# DX - AWS GitHub Environment Bootstrap

![Terraform Module Downloads](https://img.shields.io/terraform/module/dm/pagopa-dx/aws-github-environment-bootstrap/aws?logo=terraform&label=downloads&cacheSeconds=5000&link=https%3A%2F%2Fregistry.terraform.io%2Fmodules%2Fpagopa-dx%2Faws-github-environment-bootstrap%2Faws%2Flatest)

The AWS GitHub Environment Bootstrap module is designed for users who have just created a new GitHub repository and want to quickly focus on their goals without spending hours on setup. It is particularly useful for repositories that need to deploy to AWS infrastructure.

The module performs the following actions:

- Creates **AWS IAM Roles** for GitHub Actions to assume when deploying:
  1. Infrastructure resources (IaC) - both CI (read-only) and CD (admin) roles.
  2. Application resources - both CI (read-only) and CD (admin) roles.
- Sets up **OpenID Connect (OIDC)** integration between GitHub Actions and AWS.
- Creates **GitHub environment secrets** with the deployment IAM role ARNs for workflows to use.
- Creates a dedicated **ECR Public login role** and the repository-level `ECR_PUBLIC_ROLE_ARN` secret, ignoring subsequent secret value changes.
- Uses the **pagopa-dx AWS provider** for consistent resource naming conventions.
- Deploys a **GitHub self-hosted runner** on AWS CodeBuild for private CI/CD workflows.

## Quick Start

Use this module in your bootstrapper configuration to create all necessary GitHub-AWS integration resources:

```hcl
module "github_bootstrap" {
  source  = "pagopa-dx/aws-github-environment-bootstrap/aws"
  version = "~> 2.4"

  environment = {
    prefix          = "dx"
    env_short       = "d"
    region          = "eu-south-1"
    domain          = "common"
    app_name        = "github"
    instance_number = "01"
  }

  repository = {
    owner = "pagopa"
    name  = "my-repository"
  }

  vpc = {
    id              = "vpc-0123456789abcdef0"
    private_subnets = ["subnet-0123456789abcdef0", "subnet-0123456789abcdef1"]
  }

  github_private_runner = {
    personal_access_token = {
      ssm_parameter_name = "/github/pat"
    }
    secrets = {}
  }

  oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"

  tags = {
    CostCenter  = "TS000"
    Environment = "Dev"
    Owner       = "DevEx"
    Source      = "Terraform"
  }
}
```

## Variables Reference

| Variable                            | Description                                               | Required |
| ----------------------------------- | --------------------------------------------------------- | :------: |
| `environment`                       | Resource naming and location configuration                |    ✅    |
| `repository`                        | GitHub repository details (owner, name)                   |    ✅    |
| `vpc`                               | VPC configuration for self-hosted runner                  |    ✅    |
| `github_private_runner`             | Self-hosted runner configuration                          |    ✅    |
| `oidc_provider_arn`                 | ARN of the GitHub OIDC provider                           |    ✅    |
| `tags`                              | Resource tags for cost allocation and management          |    ✅    |
| `github_environment_prefix_enabled` | Prefix GitHub environment names with `environment.prefix` | Optional |

### Detailed Variable Explanations

#### `environment`

Defines resource naming conventions. All fields are mandatory except `domain`:

```hcl
environment = {
  prefix          = "dx"         # Organization/project prefix
  env_short       = "d"          # Environment: d=dev, u=uat, p=prod
  region          = "eu-south-1" # AWS region
  domain          = "common"     # Optional: domain for multi-domain setups
  app_name        = "github"     # Application identifier
  instance_number = "01"         # Instance number for uniqueness
}
```

Set `github_environment_prefix_enabled = true` to prefix GitHub environment
secrets with `environment.prefix`; for example, `prefix = "ced"` and
`env_short = "p"` produce `infra-ced-prod-ci` and `infra-ced-prod-cd`. The flag
defaults to `false`, preserving the existing `env_short` mapping
(`d`/`u`/`p` to `dev`/`uat`/`prod`). Deployment-role OIDC trust follows the same
base environment names, allowing additional tenant or other qualifiers as
described below. The resource prefix is not an automatically detected tenant:
with the flag disabled, `env_name` contains only the lifecycle. The flag does
not change AWS resource names or the repository-scoped trust of the dedicated
ECR Public login role.

#### `repository`

GitHub repository information for OIDC trust and secret creation:

```hcl
repository = {
  owner = "pagopa"           # GitHub organization (default: "pagopa")
  name  = "my-repository"    # Repository name
}
```

The module reads the numeric owner and repository IDs from GitHub and trusts
**both** OIDC subject formats: the name-based one used by repositories created
before **2026-07-15** and the immutable one
(`repo:OWNER@OWNER-ID/REPO@REPO-ID:...`) used by repositories created or renamed
after that date.

#### `vpc`

VPC configuration for the GitHub self-hosted runner on CodeBuild:

```hcl
vpc = {
  id              = "vpc-0123456789abcdef0"                    # VPC ID
  private_subnets = ["subnet-abc123", "subnet-def456"]         # Private subnet IDs for runner
}
```

#### `github_private_runner`

Configuration for the GitHub Actions self-hosted runner. You must provide **either** `codeconnection_arn` **or** `personal_access_token`, but not both:

```hcl
github_private_runner = {
  tier = "m"                    # Optional: Runner size (default: "m")

  # Option 1: Use AWS CodeConnection
  codeconnection_arn = "arn:aws:codestar-connections:..."

  # Option 2: Use Personal Access Token
  personal_access_token = {
    ssm_parameter_name = "/github/pat"  # SSM parameter containing the PAT
    # OR
    value = "ghp_..."                   # Direct PAT value (not recommended)
  }

  env_variables = {                     # Optional: Environment variables for runner
    NODE_VERSION = "20"
  }

  secrets = {                           # Secrets to inject into runner environment
    "NPM_TOKEN" = {
      ssm_parameter_name = "/npm/token"
    }
    "DATABASE_PASSWORD" = {
      secrets_manager_name = "prod/db/password"
    }
  }
}
```

#### `oidc_provider_arn`

The ARN of the GitHub OIDC provider in your AWS account. This is typically created once per AWS account and shared across repositories:

```hcl
oidc_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
```

#### `tags`

Standard AWS tags for resource management and cost allocation:

```hcl
tags = {
  CostCenter  = "TS000"
  Environment = "Dev"
  Owner       = "DevEx"
  Source      = "Terraform"
}
```

### ECR Public Login

Every AWS bootstrap instance creates a dedicated IAM role and publishes its ARN
as the **repository Actions secret** `ECR_PUBLIC_ROLE_ARN`; no additional input
or AWS access keys are required. The role grants only `ecr-public:GetAuthorizationToken` and
`sts:GetServiceBearerToken`. Both token APIs require `Resource = "*"`.
The STS permission has no service-name condition, matching the
[documented AWS ECR Public policy](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AmazonElasticContainerRegistryPublicReadOnly.html).
It is not restricted to ECR Public bearer tokens, but grants no additional
service APIs or repository write permissions.
The existing app/infra roles and environment-level `ROLE_ARN` secrets are
unchanged.

The role has its own OIDC trust: the configured GitHub repository only, in both
name-based and immutable subject formats, with the GitHub issuer and
`sts.amazonaws.com` audience. The repository-scoped subject
wildcard covers PR jobs without an environment, branch/tag jobs and jobs using
any GitHub environment, including environments managed by other instances.
It does not match subjects belonging to another repository.

Workflows must preserve the validation workflow's fork gate and GitHub's
restriction on exposing repository secrets to fork PRs. The default OIDC
subject does not distinguish a same-repository PR from a fork PR running in the
base repository context; the IAM trust alone is **not** a fork-PR filter.
Do not expose this role through `pull_request_target` workflows that execute
untrusted fork code.

`validate-v2.yaml` must receive the secret via `secrets: inherit` or an explicit
`ECR_PUBLIC_ROLE_ARN` mapping. Each code-review job checks whether the secret is
available before attempting OIDC authentication to `public.ecr.aws`. A repository
secret enables login in both jobs; an environment-only secret can enable login
only in the job using that environment. Without the secret in a job, ECR Public
authentication is skipped. `AWS_REGION` and `ROLE_ARN` used for Terraform remain
independent.

In `validate-v2.yaml`, authentication uses the official AWS actions and is
optional: failed assume-role/registry login does not stop validation. Docker
stores credentials per registry, so ECR Public and GHCR logins can coexist.
The workflow does not isolate or clear existing Docker credentials. When login
is skipped or fails, pulls are anonymous only if no ECR Public credentials
already exist; self-hosted runner provisioning must manage those credentials.
Nx, Trivy and downstream pull failures, including those caused by stale
credentials or anonymous rate limits, remain blocking.

**Regional prerequisite:** ECR Public authorization uses `us-east-1`, regardless
of the bootstrap resources' region. The AWS organization must permit the
required calls in that region (and the workflow's STS calls) for authenticated
pulls to work. An explicit SCP or other regional Deny overrides this role's
Allow. This module does not change SCPs or regional restrictions. Anonymous
access remains subject to rate limits and does not guarantee successful pulls.

**Shared secret lifecycle:** The repository secret uses
`ignore_changes = [plaintext_value]`. Each environment can bootstrap its own
role without repeatedly reconciling the shared secret to a different ARN.
This is not cross-state locking: the first creation by **each** state can
overwrite an existing secret, and simultaneous initial creations are
last-writer-wins. Subsequent plans in those states ignore changes to the
desired ARN.

Destroying or recreating a module instance can still delete or overwrite the
shared secret. Coordinate retirement across states: remove the shared-secret
resource from the retiring state without destroying it if other environments
still depend on it, and keep the role referenced by the secret alive. If that
role is renamed, replaced with a different ARN or retired, update the repository
secret deliberately; `ignore_changes` will not rotate it automatically.
For an existing secret, importing it into
`github_actions_secret.repo_secrets["ECR_PUBLIC_ROLE_ARN"]` before applying avoids
an initial overwrite. The `ecr_public_role_arn` output always identifies this
instance's role, not necessarily the role currently stored in the shared secret.

## Gotchas

### Ensure Necessary AWS Permissions

The AWS principal (user or IAM role) executing the `terraform apply` command must have sufficient permissions to:

- Create and manage IAM roles and policies
- Create OIDC identity providers
- Attach policies to roles

This typically requires `IAMFullAccess` or equivalent permissions.

### GitHub Actions Workflow Configuration

After deploying this module, configure your GitHub Actions workflows to assume the created IAM roles. Here's an example workflow configuration:

```yaml
name: Deploy Infrastructure
on:
  push:
    branches: [main]

permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: infra-dev-cd
    steps:
      - name: Checkout
        uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7.0.0

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.ROLE_ARN }}
          aws-region: eu-south-1

      - name: Deploy with Terraform
        run: |
          ...
```

## Accessing the Created IAM Role ARNs

The module outputs the IAM role ARNs that can be used in your workflows:

```hcl
output "infra_cd_role_arn" {
  value = module.aws_github_bootstrap.identities.infra.cd.id
}

output "app_cd_role_arn" {
  value = module.aws_github_bootstrap.identities.app.cd.id
}
```

## IAM Roles Created

The module creates five IAM roles:

1. **Infrastructure CI Role** (`infra-ci`): Read-only access for infrastructure testing and validation
2. **Infrastructure CD Role** (`infra-cd`): Full admin access for infrastructure deployment
3. **Application CI Role** (`app-ci`): Read-only access for application testing
4. **Application CD Role** (`app-cd`): Full admin access for application deployment
5. **ECR Public Login Role** (`ecr-public-login`): Token-only permissions for registry authentication, separate from deployment roles

### OIDC Trust Boundaries

Each infrastructure and application role requires its own scope, configured
environment and CI/CD suffix in the configured repository:

| Role | GitHub environment |
| ---- | ------------------ |
| Infrastructure CI | `infra-<env>-ci`, `bootstrapper-<env>-ci` |
| Infrastructure CD | `infra-<env>-cd`, `bootstrapper-<env>-cd` |
| Application CI | `app-<env>-ci` |
| Application CD | `app-<env>-cd` |

`<env>` is `dev`, `uat` or `prod`, prefixed with `environment.prefix` when
`github_environment_prefix_enabled = true`. `StringLike` accepts all four
forms, retaining the literal hyphen boundaries around `<env>`:

```text
<scope>-<env>-<ci|cd>
<scope>-*-<env>-<ci|cd>
<scope>-<env>-*-<ci|cd>
<scope>-*-<env>-*-<ci|cd>
```

The variants are separate because IAM `*` can match an empty string but does
not remove the adjacent hyphens. For example, the default dev infrastructure
CD role accepts `infra-dev-cd`, `infra-ced-dev-cd`, `infra-dev-ced-cd` and
`infra-ced-dev-west-cd`, in both name-based and immutable repository subjects.
The allowed subject patterns never wildcard the scope, repository or CI/CD
suffix. When the prefix flag is enabled, the configured prefix remains required
inside `<env>`.

Lifecycle names are reserved tokens: a `StringNotLike` condition rejects
environment names containing another lifecycle as a hyphen-delimited token.
For example, `infra-notdev-cd` does not match the dev role, while
`infra-dev-prod-cd` is rejected by both dev and prod roles. Do not use
`dev`, `uat` or `prod` as qualifier tokens for another lifecycle.
When prefixing is enabled, this also applies to `environment.prefix`: the
module rejects conflicting prefixes during planning, before trust policies
can be applied. For example, `prefix = "prod"` with `env_short = "d"` is invalid.

Qualifiers are **not tenant authorization boundaries**: multiple tenants with
matching scope, environment and suffix may assume the same role. All matching
environments need equivalent protection rules. The module still publishes
`ROLE_ARN` only to the base environment names in the table; provision that
secret separately for any additional matching environments.

The generic `github_environment_bootstrap` module creates `infra`, `app`,
`opex` and `bootstrapper` environments for CI/CD, plus `automation` for CD.
This AWS module manages only the four infra/app deployment roles above:
`automation`, `opex` and `bootstrapper` are not implicit aliases for them.
In particular, Azure's automation-to-infra identity sharing does not grant
the equivalent AWS access.

CI jobs cannot assume CD roles, other scopes and lifecycle tokens are
rejected, and jobs without an environment cannot assume deployment roles.
Only the dedicated token-only ECR Public login role keeps repository-wide
subject matching.

GitHub environment protection rules still control which branches, tags and
approvals can enter an environment. This trust separation does not isolate
steps within a job: every step in a matching job with `id-token: write` can
request an OIDC token, including dependency installation before Cloud Login.

### Upgrading to 2.4

Version 2.4 keeps the module's inputs and outputs unchanged, but removes
repository-wide trust from the infrastructure and application roles.
Existing constraints such as `~> 2.3` already allow this minor release; review
the authorization changes before applying the upgrade:

1. Update module references to `~> 2.4`.
2. Audit workflows assuming these roles and set each job's `environment` to the
   matching scope, environment and CI/CD suffix above, including the prefix
   when enabled. Qualifiers may appear before and/or after `<env>`, but must
   not contain another lifecycle token. Jobs without an environment, with
   unsupported scopes or with names outside these patterns no longer match.
   Provide `ROLE_ARN` separately for additional qualified environments.
3. Check branch/tag restrictions and required reviewers on **every** matching
   environment, especially tenant-qualified CD environments. Keep CI
   environments automatic if PR plans must remain automatic.
4. Apply the bootstrapper upgrade using an authorized principal that can update
   IAM trust policies. Do not rely on an environment whose access the upgrade
   removes.

If a required resource prefix conflicts with the lifecycle, renaming only the
GitHub environment cannot fix it. Either disable
`github_environment_prefix_enabled` and prepare the unprefixed GitHub
environments and their protections, or plan a separate resource-prefix
migration. Changing `environment.prefix` changes AWS resource names and can
replace IAM roles and other resources; inspect the plan and migrate ARN
references and secrets using an authorized principal.

With unchanged resource naming inputs, role names, ARNs, attached permissions,
outputs and secret names are unchanged. No IAM role replacement or Terraform
state move is required. The dedicated ECR Public role and shared repository
secret retain their existing behavior.
Publishing the new module alone does not update deployed trust: each consumer
must upgrade and apply its bootstrapper configuration.

## Resource Naming Convention

This module uses the pagopa-dx AWS provider for consistent resource naming. Resource names follow the pattern:

```
{prefix}-{env_short}-{region_short}-{domain}-{name}-{resource_type}-{instance_number}
```

For example: `myapp-d-use1-core-infra-github-ci-iam-role-01`

## Integration with AWS Core Values Exporter

When using this module within the DX bootstrapper pattern, you can leverage the `aws_core_values_exporter` module to automatically retrieve infrastructure values from the core Terraform state. This simplifies configuration by eliminating hardcoded values.

### AWS Core Values Exporter Output Mapping

The following table shows how to map AWS Core Values Exporter outputs to this module's inputs:

| Bootstrap Module Input                                           | Core Values Exporter Output                       | Description                           |
| ---------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------- |
| `vpc.id`                                                         | `vpc_id`                                          | VPC ID for the self-hosted runner     |
| `vpc.private_subnets`                                            | `private_subnet_ids`                              | Private subnets for runner deployment |
| `oidc_provider_arn`                                              | `oidc_provider_arn`                               | GitHub OIDC provider ARN              |
| `github_private_runner.personal_access_token.ssm_parameter_name` | `github_personal_access_token_ssm_parameter_name` | SSM parameter with GitHub PAT         |

### Complete Integration Example

```hcl
module "core_values" {
  source  = "pagopa-dx/aws-core-values-exporter/aws"
  version = "~> 0.0"

  core_state = {
    bucket         = "my-terraform-state-bucket"
    key            = "core/terraform.tfstate"
    region         = "eu-south-1"
    dynamodb_table = "terraform-locks"
  }
}

module "bootstrap" {
  source  = "pagopa-dx/aws-github-environment-bootstrap/aws"
  version = "~> 2.4"

  environment = var.environment

  repository = {
    owner = "pagopa"
    name  = "my-repository"
  }

  vpc = {
    id              = module.core_values.vpc_id
    private_subnets = module.core_values.private_subnet_ids
  }

  github_private_runner = {
    personal_access_token = {
      ssm_parameter_name = module.core_values.github_personal_access_token_ssm_parameter_name
    }
    secrets = {}
  }

  oidc_provider_arn = module.core_values.oidc_provider_arn

  tags = var.tags
}
```

### Using Azure Storage Backend for Core State

If your core infrastructure state is stored in Azure Storage (hybrid cloud scenario):

```hcl
module "core_values" {
  source  = "pagopa-dx/aws-core-values-exporter/aws"
  version = "~> 0.0"

  core_state = {
    key                  = "core/terraform.tfstate"
    storage_account_name = "mystorageaccount"
    container_name       = "tfstate"
    resource_group_name  = "my-terraform-rg"
  }
}
```

## Extending the module for custom needs

The module provides the basic configuration adhering to DX and Technology standards. However, it can be extended according to new needs. The module exports all the IDs and names of the resources it creates, making it straightforward to add further resources.

### Adding Custom IAM Policies

If you need to attach additional policies to the created roles:

```hcl
resource "aws_iam_role_policy_attachment" "app_cd_custom" {
  role       = module.aws_github_bootstrap.identities.app.cd.name
  policy_arn = aws_iam_policy.custom_app_policy.arn
}

resource "aws_iam_policy" "custom_app_policy" {
  name = "custom-app-policy"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject"
        ]
        Resource = "arn:aws:s3:::my-app-bucket/*"
      }
    ]
  })
}
```

<!-- markdownlint-disable -->
<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.15.0 |
| <a name="requirement_aws"></a> [aws](#requirement\_aws) | >= 5.0, < 7.0 |
| <a name="requirement_dx"></a> [dx](#requirement\_dx) | ~> 0.0 |
| <a name="requirement_github"></a> [github](#requirement\_github) | ~> 6.12 |

## Modules

| Name | Source | Version |
| ---- | ------ | ------- |
| <a name="module_github_runner"></a> [github\_runner](#module\_github\_runner) | pagopa-dx/github-selfhosted-runner-on-codebuild/aws | ~> 3.0 |

## Resources

| Name | Type |
| ---- | ---- |
| [aws_iam_policy.ecr_push_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_policy) | resource |
| [aws_iam_policy.ro_ecs](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_policy) | resource |
| [aws_iam_role.app_cd](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role.app_ci](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role.ecr_public_login](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role.infra_cd](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role.infra_ci](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role) | resource |
| [aws_iam_role_policy.ecr_public_login](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy) | resource |
| [aws_iam_role_policy_attachment.app_cd_admin_ecs](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.app_cd_admin_lambda](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.app_cd_ecr_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.app_ci_ro_ecs](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.app_ci_ro_lambda](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.infra_cd_admin](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [aws_iam_role_policy_attachment.infra_ci_ro](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/iam_role_policy_attachment) | resource |
| [github_actions_environment_secret.app_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_environment_secret) | resource |
| [github_actions_environment_secret.app_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_environment_secret) | resource |
| [github_actions_environment_secret.infra_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_environment_secret) | resource |
| [github_actions_environment_secret.infra_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_environment_secret) | resource |
| [github_actions_secret.repo_secrets](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_secret) | resource |
| [aws_iam_policy.admin_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy) | data source |
| [aws_iam_policy.ecs_admin_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy) | data source |
| [aws_iam_policy.lambda_admin_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy) | data source |
| [aws_iam_policy.lambda_read_only_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy) | data source |
| [aws_iam_policy.read_only_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy) | data source |
| [aws_iam_policy_document.ecr_public_assume_role_policy](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy_document) | data source |
| [aws_iam_policy_document.ecr_push_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy_document) | data source |
| [aws_iam_policy_document.ecs_read_only_access](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy_document) | data source |
| [aws_iam_policy_document.github_environment_assume_role_policy](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/iam_policy_document) | data source |
| [github_organization.owner](https://registry.terraform.io/providers/integrations/github/latest/docs/data-sources/organization) | data source |
| [github_repository.this](https://registry.terraform.io/providers/integrations/github/latest/docs/data-sources/repository) | data source |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_environment"></a> [environment](#input\_environment) | Values used to generate resource names and region short names. | <pre>object({<br/>    prefix          = string<br/>    env_short       = string<br/>    region          = string<br/>    domain          = string<br/>    app_name        = string<br/>    instance_number = string<br/>  })</pre> | n/a | yes |
| <a name="input_github_environment_prefix_enabled"></a> [github\_environment\_prefix\_enabled](#input\_github\_environment\_prefix\_enabled) | Prefix GitHub environment names with environment.prefix. | `bool` | `false` | no |
| <a name="input_github_private_runner"></a> [github\_private\_runner](#input\_github\_private\_runner) | Configuration for the GitHub self-hosted runner, including tier, code connection ARN, personal access token, environment variables, and secrets. Either codeconnection\_arn or personal\_access\_token must be set, but not both. | <pre>object({<br/>    tier               = optional(string, "m")<br/>    codeconnection_arn = optional(string, null)<br/>    personal_access_token = optional(object({<br/>      ssm_parameter_name = optional(string, null)<br/>      value              = optional(string, null)<br/>    }), null)<br/>    env_variables = optional(map(string), {})<br/>    secrets = map(object({<br/>      ssm_parameter_name   = optional(string, null)<br/>      secrets_manager_name = optional(string, null)<br/>    }))<br/>  })</pre> | n/a | yes |
| <a name="input_oidc_provider_arn"></a> [oidc\_provider\_arn](#input\_oidc\_provider\_arn) | The ARN of the OIDC provider for GitHub Actions. | `string` | n/a | yes |
| <a name="input_repository"></a> [repository](#input\_repository) | Details about the GitHub repository, including owner and name. | <pre>object({<br/>    owner = optional(string, "pagopa")<br/>    name  = string<br/>  })</pre> | n/a | yes |
| <a name="input_tags"></a> [tags](#input\_tags) | A map of tags to assign to the resources. | `map(string)` | n/a | yes |
| <a name="input_vpc"></a> [vpc](#input\_vpc) | The VPC used to deploy the resources | <pre>object({<br/>    id              = string<br/>    private_subnets = list(string)<br/>  })</pre> | n/a | yes |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_ecr_public_role_arn"></a> [ecr\_public\_role\_arn](#output\_ecr\_public\_role\_arn) | ARN of this instance's dedicated ECR Public login role. The shared repository secret may retain a different instance's ARN because value changes are ignored. |
| <a name="output_github_private_runner"></a> [github\_private\_runner](#output\_github\_private\_runner) | Details of the GitHub private runner, including security group and IAM role. |
| <a name="output_identities"></a> [identities](#output\_identities) | Details of the IAM roles for app, infra, including ARNs and names. |
| <a name="output_repository"></a> [repository](#output\_repository) | Details of the GitHub repository. |
<!-- END_TF_DOCS -->
