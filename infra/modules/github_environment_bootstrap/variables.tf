variable "repository" {
  type = object({
    name                            = string
    description                     = string
    visibility                      = optional(string, "public")
    topics                          = list(string)
    default_branch_name             = optional(string, "main")
    pull_request_creation_policy    = optional(string, "collaborators_only")
    reviewers_teams                 = list(string)
    infra_cd_policy_branches        = optional(set(string), ["main"])
    opex_cd_policy_branches         = optional(set(string), ["main"])
    app_cd_policy_branches          = optional(set(string), ["main"])
    bootstrapper_cd_policy_branches = optional(set(string), ["main"])
    infra_cd_policy_tags            = optional(set(string), [])
    opex_cd_policy_tags             = optional(set(string), [])
    app_cd_policy_tags              = optional(set(string), [])
    bootstrapper_cd_policy_tags     = optional(set(string), [])
    jira_boards_ids                 = optional(list(string), [])
    pages_enabled                   = optional(bool, false)
    # The `has_downloads` property will be removed in the next major release. See https://github.com/orgs/community/discussions/102145#discussioncomment-8351756
    has_downloads          = optional(bool, false)
    has_issues             = optional(bool, false)
    has_projects           = optional(bool, false)
    homepage_url           = optional(string, null)
    pull_request_bypassers = optional(list(string), [])
    environments           = optional(list(string), ["prod"])
  })

  description = <<-EOT
    GitHub Repository configuration with:
    - `name`, `description`, `topics`: repository metadata.
    - `default_branch_name`: the main integration branch (default: "main").
    - `pull_request_creation_policy`: who can open pull requests, either "all" or "collaborators_only" (default: "collaborators_only").
    - `visibility`: repository visibility, either "public" or "private" (default: "public").
    - `reviewers_teams`: up to six distinct teams required to review and approve deployments.
    - `pull_request_bypassers`: users/teams allowed to merge without approval.
    - `*_cd_policy_branches`: enabled branches for continuous deployments.
    - `*_cd_policy_tags`: enabled tags for continuous deployments.
    - `jira_boards_ids`: linked Jira board identifiers.
    - `pages_enabled`, `has_issues`, `has_projects`, `has_downloads`, `homepage_url`: GitHub repository feature toggles.
    - `environments`: list of deployment environments (e.g., dev, prod).
  EOT

  validation {
    condition     = length(toset(var.repository.reviewers_teams)) <= 6
    error_message = "The reviewers_teams list must contain no more than six distinct team slugs, matching GitHub's environment reviewer limit."
  }

  validation {
    condition     = contains(["public", "private"], var.repository.visibility)
    error_message = "repository.visibility must be either \"public\" or \"private\"."
  }

  validation {
    condition     = contains(["all", "collaborators_only"], var.repository.pull_request_creation_policy)
    error_message = "repository.pull_request_creation_policy must be either \"all\" or \"collaborators_only\"."
  }
}
