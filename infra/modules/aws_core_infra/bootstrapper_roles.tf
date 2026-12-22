# Dedicated roles for the bootstrapper Terraform projects. They are kept apart
# from the infra roles created by `aws_github_environment_bootstrap` because the
# bootstrapper manages those roles, and must not depend on a trust policy it
# can modify.

data "aws_iam_policy" "read_only_access" {
  name = "ReadOnlyAccess"
}

data "aws_iam_policy" "admin_access" {
  name = "AdministratorAccess"
}

data "aws_iam_policy_document" "github_bootstrapper_assume_role_policy" {
  for_each = toset(["ci", "cd"])

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.this.arn]
    }

    # Exact match only: no wildcards, no other environments.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${local.github_bootstrapper_repository}:environment:bootstrapper-${local.github_bootstrapper_environment}-${each.key}"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "github_bootstrapper_ci" {
  name = provider::dx::resource_name(merge(local.naming_config, {
    name          = "bootstrapper-github-ci"
    resource_type = "iam_role"
  }))
  description        = "Role to assume to run CI on the bootstrapper via GitHub Actions"
  assume_role_policy = data.aws_iam_policy_document.github_bootstrapper_assume_role_policy["ci"].json
}

resource "aws_iam_role_policy_attachment" "github_bootstrapper_ci_ro" {
  role       = aws_iam_role.github_bootstrapper_ci.name
  policy_arn = data.aws_iam_policy.read_only_access.arn
}

resource "aws_iam_role" "github_bootstrapper_cd" {
  name = provider::dx::resource_name(merge(local.naming_config, {
    name          = "bootstrapper-github-cd"
    resource_type = "iam_role"
  }))
  description        = "Role to assume to run CD on the bootstrapper via GitHub Actions"
  assume_role_policy = data.aws_iam_policy_document.github_bootstrapper_assume_role_policy["cd"].json
}

resource "aws_iam_role_policy_attachment" "github_bootstrapper_cd_admin" {
  role       = aws_iam_role.github_bootstrapper_cd.name
  policy_arn = data.aws_iam_policy.admin_access.arn
}
