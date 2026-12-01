resource "github_repository_environment" "npm_prod_cd" {
  environment = "npm-prod-cd"
  repository  = module.github_repository.name

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

