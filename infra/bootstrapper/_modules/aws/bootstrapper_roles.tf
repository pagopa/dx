# Dedicated roles for the bootstrapper Terraform projects of this repository.
# They are kept apart from the roles created by `aws_github_environment_bootstrap`
# because the bootstrapper manages those, and must not depend on a trust policy it
# can modify. One pair of roles per repository keeps the trust policy small.

locals {
  github_environments = {
    "d" = "dev"
    "u" = "uat"
    "p" = "prod"
  }

  bootstrapper_environment = local.github_environments[var.environment.env_short]

  bootstrapper_roles = {
    ci = "ReadOnlyAccess"
    cd = "AdministratorAccess"
  }
}

data "aws_iam_policy" "bootstrapper" {
  for_each = local.bootstrapper_roles

  name = each.value
}

data "aws_iam_policy_document" "bootstrapper_assume_role" {
  for_each = local.bootstrapper_roles

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [module.core_values.oidc_provider_arn]
    }

    # Exact match only: no wildcards, no other environments.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.repository.owner}/${var.repository.name}:environment:bootstrapper-${local.bootstrapper_environment}-${each.key}"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "bootstrapper" {
  for_each = local.bootstrapper_roles

  name               = "${var.environment.prefix}-${var.environment.env_short}-${var.environment.region_short}-${var.repository.name}-bootstrapper-${each.key}-role-01"
  description        = "Role to assume to run ${upper(each.key)} on the ${var.repository.name} bootstrapper via GitHub Actions"
  assume_role_policy = data.aws_iam_policy_document.bootstrapper_assume_role[each.key].json

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "bootstrapper" {
  for_each = local.bootstrapper_roles

  role       = aws_iam_role.bootstrapper[each.key].name
  policy_arn = data.aws_iam_policy.bootstrapper[each.key].arn
}
