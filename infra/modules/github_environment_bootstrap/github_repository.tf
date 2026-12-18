#trivy:ignore:AVD-GIT-0001 Github repository shouldn't be public.
resource "github_repository" "this" {
  name        = var.repository.name
  description = var.repository.description
  topics      = var.repository.topics

  visibility = var.repository.visibility

  homepage_url = var.repository.homepage_url

  allow_auto_merge            = true
  allow_rebase_merge          = false
  allow_merge_commit          = false
  allow_squash_merge          = true
  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"

  delete_branch_on_merge = true
  auto_init              = true

  has_projects    = var.repository.has_projects
  has_wiki        = false
  has_discussions = false
  has_issues      = var.repository.has_issues

  archive_on_destroy  = true
  allow_update_branch = true

  dynamic "pages" {
    for_each = var.repository.pages_enabled ? [var.repository.pages_enabled] : []
    content {
      build_type = "workflow"
    }
  }

  lifecycle {
    # Since the security_and_analysis options are not managed by the DX Team, we
    # are ignoring any changes to them to avoid conflicts with the Terraform state.
    ignore_changes = [
      security_and_analysis
    ]
  }
}

resource "github_repository_autolink_reference" "jira_board" {
  for_each = toset(var.repository.jira_boards_ids)

  repository          = github_repository.this.name
  key_prefix          = format("%s-", each.value)
  target_url_template = "https://pagopa.atlassian.net/browse/${each.value}-<num>"
}

# The GitHub provider does not yet expose this repository setting.
resource "null_resource" "pull_request_creation_policy" {
  triggers = {
    hostname                     = regex("^https://([A-Za-z0-9.-]+)/", github_repository.this.http_clone_url)[0]
    repo                         = github_repository.this.full_name
    repository_id                = github_repository.this.repo_id
    pull_request_creation_policy = var.repository.pull_request_creation_policy
  }

  provisioner "local-exec" {
    environment = {
      GH_REPOSITORY_HOST    = self.triggers.hostname
      GH_REPOSITORY         = self.triggers.repo
      GH_PR_CREATION_POLICY = self.triggers.pull_request_creation_policy
    }

    command = <<-EOT
      gh api --hostname "$GH_REPOSITORY_HOST" --method PATCH "repos/$GH_REPOSITORY" \
        -H "X-GitHub-Api-Version: 2026-03-10" \
        -f pull_request_creation_policy="$GH_PR_CREATION_POLICY" \
        --silent
    EOT
  }
}

resource "github_repository_vulnerability_alerts" "repository" {
  repository = github_repository.this.name
  enabled    = true
}
