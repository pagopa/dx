# DX - GitHub Environment Bootstrap

![Terraform Module Downloads](https://img.shields.io/terraform/module/dm/pagopa-dx/github-environment-bootstrap/github?logo=terraform&label=downloads&cacheSeconds=5000&link=https%3A%2F%2Fregistry.terraform.io%2Fmodules%2Fpagopa-dx%2Fgithub-environment-bootstrap%2Fgithub%2Flatest)

## Overview

The `github_environment_bootstrap` module simplifies the process of creating and configuring GitHub repositories. It ensures consistency and compliance with organizational standards.

For more information on setting up and managing infrastructure in a monorepository, refer to the [DX Monorepository Setup Guide](https://dx.pagopa.it/docs/monorepository-setup).

### Features

- Automates the creation and configuration of GitHub repositories.
- Sets up default branches and enforces branch protection rules.
- Integrates with Jira by adding autolink references for specified boards.
- Allows customization of repository topics and descriptions.

### Supported GitHub Environments

This module creates the following GitHub environments:

- `infra-ci`: For continuous integration of infrastructure code.
- `infra-cd`: For continuous deployment of infrastructure code (requires manual approval).
- `automation-ci`: For continuous integration of automated tasks.
- `automation-cd`: For continuous deployment of automated tasks.
- `opex-ci`: For continuous integration of operational expenditure code.
- `opex-cd`: For continuous deployment of operational expenditure code (requires manual approval).
- `app-ci`: For continuous integration of application code.
- `app-cd`: For continuous deployment of application code (requires manual approval).
- `bootstrapper-ci`: For continuous integration of bootstrapper code.
- `bootstrapper-cd`: For continuous deployment of bootstrapper code (requires manual approval).

### Usage Example

```hcl
terraform {
  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.0"
    }
  }

  backend "azurerm" {
    resource_group_name  = "" # Set the terraform state's storage account resource group name
    storage_account_name = "" # Set the terraform state's storage account name
    container_name       = "terraform-state"
    key                  = "<repository name>.repository.tfstate"
  }
}

# GitHub provider configuration
provider "github" {
  owner = "pagopa"
}

module "github_environment_bootstrap" {
  source  = "pagopa-dx/github-environment-bootstrap/github"
  version = "~> 1.1"

  repository = {
    name                = "example-repo"
    description         = "An example repository"
    topics              = ["terraform", "github", "automation"]
    default_branch_name = "main"
    jira_boards_ids     = ["CES", "CAI"]
    reviewers_teams     = ["team1", "team2"]
  }
}
```

This example demonstrates how to use the module to create a GitHub repository with a custom name, description, topics, and Jira board integrations.

Repositories are public by default. Set `repository.visibility = "private"` to
create a private repository. Changing an existing private repository to public
makes its contents publicly accessible. GitHub plan and organization settings
may limit the availability of branch protection and deployment protection
rules for private repositories.

For additional support, refer to the [GitHub Provider Documentation](https://registry.terraform.io/providers/integrations/github/latest/docs).

## Gotchas

### Pull request creation policy

By default, `repository.pull_request_creation_policy = "collaborators_only"`
restricts new pull requests to repository collaborators. This is a
repository-level permission, not a check for membership in the `pagopa`
organization.

To keep accepting pull requests from external contributors, including when
upgrading from a previous version, set this property in the existing
`repository` object:

```hcl
pull_request_creation_policy = "all"
```

The GitHub provider does not expose this setting yet, so the module applies it
through the [GitHub REST API](https://docs.github.com/en/rest/repos/repos#update-a-repository)
using `gh`. The command explicitly targets the host from the repository's HTTPS
clone URL. Terraform must run with GitHub CLI installed and authenticated on
that host with repository administration write permission. Provider credentials
are not automatically passed to `gh`.

The policy is applied after repository creation and reapplied when the configured
policy or repository identity changes. Out-of-band changes are not detected by
Terraform; to reapply the configured policy, replace the module's
`null_resource.pull_request_creation_policy` instance using `terraform apply
-replace=...`. Removing the module does not reset this setting.

This setting does not block workflows on existing pull requests or configure
GitHub Actions approval requirements. To accept external pull requests while
requiring approval for their workflows, configure the separate
[fork workflow approval policy](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/approve-runs-from-forks).

### Import GitHub repository in the Terraform state file

Remember to import the GitHub repository you are using in the Terraform
state:

```hcl
import {
  id = "<repository-name>"
  to = module.repo.module.github_repository.github_repository.this
}
```

### Set up GitHub Environments Policies and Default Branch Name

You can customize deployment policies on `x-cd` GitHub environment by using the
optional properties of the `repository` variable:

- `infra_cd_policy_branches`
- `opex_cd_policy_branches`
- `app_cd_policy_branches`
- `infra_cd_policy_tags`
- `opex_cd_policy_tags`
- `app_cd_policy_tags`
- `bootstrapper_cd_policy_branches`
- `bootstrapper_cd_policy_tags`

The default branch name can be changed via the `default_branch_name` property.

### Setting up a custom GitHub environment

If the GitHub repository configuration provided by the module is not sufficient to meet the team's requirements, it is possible to expand the capabilities using the information exported by the module. A custom GitHub environment can be set up with a specific deployment policy using module's outputs:

```hcl
resource "github_repository_environment" "release" {
  environment = "release"
  repository  = module.github_environment_bootstrap.name

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "release_branch" {
  repository     = module.github_environment_bootstrap.name
  environment    = github_repository_environment.release.environment
  branch_pattern = "main"
}
```

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
| ---- | ------- |
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.15.0 |
| <a name="requirement_github"></a> [github](#requirement\_github) | ~> 6.12 |

## Modules

No modules.

## Resources

| Name | Type |
| ---- | ---- |
| [github_actions_repository_permissions.repo](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/actions_repository_permissions) | resource |
| [github_branch.main](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/branch) | resource |
| [github_branch_default.main](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/branch_default) | resource |
| [github_branch_protection.main](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/branch_protection) | resource |
| [github_repository.this](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository) | resource |
| [github_repository_autolink_reference.jira_board](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_autolink_reference) | resource |
| [github_repository_environment.app_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.app_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.automation_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.automation_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.bootstrapper_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.bootstrapper_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.infra_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.infra_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.opex_cd](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment.opex_ci](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment) | resource |
| [github_repository_environment_deployment_policy.app_cd_branch](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.app_cd_tag](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.automation_cd_branch](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.automation_cd_tag](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.bootstrapper_cd_branch](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.bootstrapper_cd_tag](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.infra_cd_branch](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.infra_cd_tag](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.opex_cd_branch](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_environment_deployment_policy.opex_cd_tag](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_environment_deployment_policy) | resource |
| [github_repository_vulnerability_alerts.repository](https://registry.terraform.io/providers/integrations/github/latest/docs/resources/repository_vulnerability_alerts) | resource |
| [null_resource.pull_request_creation_policy](https://registry.terraform.io/providers/hashicorp/null/latest/docs/resources/resource) | resource |
| [null_resource.workflow_permissions](https://registry.terraform.io/providers/hashicorp/null/latest/docs/resources/resource) | resource |
| [github_organization_teams.all](https://registry.terraform.io/providers/integrations/github/latest/docs/data-sources/organization_teams) | data source |

## Inputs

| Name | Description | Type | Default | Required |
| ---- | ----------- | ---- | ------- | :------: |
| <a name="input_repository"></a> [repository](#input\_repository) | GitHub Repository configuration with:<br/>- `name`, `description`, `topics`: repository metadata.<br/>- `default_branch_name`: the main integration branch (default: "main").<br/>- `pull_request_creation_policy`: who can open pull requests, either "all" or "collaborators\_only" (default: "collaborators\_only").<br/>- `visibility`: repository visibility, either "public" or "private" (default: "public").<br/>- `reviewers_teams`: up to six distinct teams required to review and approve deployments.<br/>- `pull_request_bypassers`: users/teams allowed to merge without approval.<br/>- `*_cd_policy_branches`: enabled branches for continuous deployments.<br/>- `*_cd_policy_tags`: enabled tags for continuous deployments.<br/>- `jira_boards_ids`: linked Jira board identifiers.<br/>- `pages_enabled`, `has_issues`, `has_projects`, `has_downloads`, `homepage_url`: GitHub repository feature toggles.<br/>- `environments`: list of deployment environments (e.g., dev, prod). | <pre>object({<br/>    name                            = string<br/>    description                     = string<br/>    visibility                      = optional(string, "public")<br/>    topics                          = list(string)<br/>    default_branch_name             = optional(string, "main")<br/>    pull_request_creation_policy    = optional(string, "collaborators_only")<br/>    reviewers_teams                 = list(string)<br/>    infra_cd_policy_branches        = optional(set(string), ["main"])<br/>    opex_cd_policy_branches         = optional(set(string), ["main"])<br/>    app_cd_policy_branches          = optional(set(string), ["main"])<br/>    bootstrapper_cd_policy_branches = optional(set(string), ["main"])<br/>    infra_cd_policy_tags            = optional(set(string), [])<br/>    opex_cd_policy_tags             = optional(set(string), [])<br/>    app_cd_policy_tags              = optional(set(string), [])<br/>    bootstrapper_cd_policy_tags     = optional(set(string), [])<br/>    jira_boards_ids                 = optional(list(string), [])<br/>    pages_enabled                   = optional(bool, false)<br/>    # The `has_downloads` property will be removed in the next major release. See https://github.com/orgs/community/discussions/102145#discussioncomment-8351756<br/>    has_downloads          = optional(bool, false)<br/>    has_issues             = optional(bool, false)<br/>    has_projects           = optional(bool, false)<br/>    homepage_url           = optional(string, null)<br/>    pull_request_bypassers = optional(list(string), [])<br/>    environments           = optional(list(string), ["prod"])<br/>  })</pre> | n/a | yes |

## Outputs

| Name | Description |
| ---- | ----------- |
| <a name="output_id"></a> [id](#output\_id) | The ID of the GitHub repository. |
| <a name="output_name"></a> [name](#output\_name) | The name of the GitHub repository. |
<!-- END_TF_DOCS -->
