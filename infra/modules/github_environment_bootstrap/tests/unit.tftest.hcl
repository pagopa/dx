variables {
  repository = {
    name            = "dx-test-monorepo-starter-pack"
    description     = "Devex repository for shared tools and pipelines."
    topics          = ["developer-experience"]
    reviewers_teams = ["engineering-team-devex"]
    environments    = ["dev", "prod"]
  }
}

mock_provider "github" {}

override_data {
  target = data.github_organization_teams.all
  values = {
    teams = [
      {
        description      = "Developer Experience team"
        id               = 123456
        members          = []
        name             = "Engineering Team DevEx"
        node_id          = "T_kwDODevEx"
        parent           = {}
        parent_team_id   = ""
        parent_team_slug = ""
        privacy          = "closed"
        repositories     = []
        slug             = "engineering-team-devex"
      }
    ]
  }
}

run "github_environment_bootstrap_repository_defaults" {
  command = plan

  override_resource {
    target          = github_repository.this
    override_during = plan
    values = {
      http_clone_url = "https://github.example.com/pagopa/dx-test-monorepo-starter-pack.git"
    }
  }

  assert {
    condition     = null_resource.pull_request_creation_policy.triggers.hostname == "github.example.com"
    error_message = "The policy must target the repository host rather than the GitHub CLI default"
  }

  assert {
    condition     = github_repository.this.name == "dx-test-monorepo-starter-pack"
    error_message = "The repository name is not correct"
  }

  assert {
    condition     = github_repository.this.description == "Devex repository for shared tools and pipelines."
    error_message = "The repository description is not correct"
  }

  assert {
    condition     = tolist(github_repository.this.topics) == tolist(["developer-experience"])
    error_message = "The repository topics are not correct"
  }

  assert {
    condition     = github_repository.this.visibility == "public"
    error_message = "The repository visibility is not correct"
  }

  assert {
    condition     = null_resource.pull_request_creation_policy.triggers.pull_request_creation_policy == "collaborators_only"
    error_message = "Pull request creation must be restricted to repository collaborators by default"
  }

  assert {
    condition     = github_repository.this.allow_rebase_merge == false
    error_message = "The repository PR merge setup is not correct"
  }

  assert {
    condition     = github_repository.this.allow_merge_commit == false
    error_message = "The repository PR merge setup is not correct"
  }

  assert {
    condition     = github_repository.this.allow_squash_merge == true
    error_message = "The repository PR merge setup is not correct"
  }
}

run "github_environment_bootstrap_branch_protection_defaults" {
  command = plan

  assert {
    condition     = github_branch_protection.main.pattern == "main"
    error_message = "The repository branch protection on main is not set"
  }

  assert {
    condition     = github_branch_protection.main.require_conversation_resolution == true
    error_message = "The main branch is not requiring conversation resolution"
  }

  assert {
    condition     = github_branch_protection.main.allows_force_pushes == false
    error_message = "The main branch is allowing force pushes"
  }
}

run "github_environment_bootstrap_allows_external_pull_requests" {
  command = plan

  variables {
    repository = {
      name                         = "dx-test-monorepo-starter-pack"
      description                  = "Devex repository for shared tools and pipelines."
      topics                       = ["developer-experience"]
      reviewers_teams              = ["engineering-team-devex"]
      pull_request_creation_policy = "all"
    }
  }

  assert {
    condition     = null_resource.pull_request_creation_policy.triggers.pull_request_creation_policy == "all"
    error_message = "The policy applied through the API must allow everyone when explicitly configured"
  }
}

run "github_environment_bootstrap_private_repository" {
  command = plan
  variables {
    repository = {
      name            = "dx-test-monorepo-starter-pack"
      description     = "Devex repository for shared tools and pipelines."
      topics          = ["developer-experience"]
      reviewers_teams = ["engineering-team-devex"]
      visibility      = "private"
    }
  }
  assert {
    condition     = github_repository.this.visibility == "private"
    error_message = "The repository visibility must be private when explicitly configured"
  }
}

run "github_environment_bootstrap_automation_ci_environments" {
  command = plan

  assert {
    condition     = github_repository_environment.automation_ci["dev"].environment == "automation-dev-ci"
    error_message = "The automation CI environment for dev is not configured"
  }

  assert {
    condition     = github_repository_environment.automation_ci["prod"].environment == "automation-prod-ci"
    error_message = "The automation CI environment for prod is not configured"
  }

  assert {
    condition     = github_repository_environment.automation_ci["dev"].deployment_branch_policy[0].custom_branch_policies
    error_message = "The automation CI environment must use the standard CI deployment branch policy"
  }
}
