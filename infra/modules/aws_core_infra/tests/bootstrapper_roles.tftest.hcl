variables {
  environment = {
    prefix          = "dx"
    env_short       = "p"
    region          = "eu-central-1"
    app_name        = "core"
    instance_number = "01"
  }
  vpc_cidr = "10.0.0.0/16"
  tags = {
    Environment = "Prod"
  }
}

mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = {
      names = ["eu-central-1a", "eu-central-1b", "eu-central-1c"]
    }
  }

  mock_data "aws_iam_policy" {
    defaults = {
      arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
    }
  }
}

override_data {
  target = data.aws_availability_zones.available
  values = {
    names = ["eu-central-1a", "eu-central-1b", "eu-central-1c"]
  }
}

override_data {
  target = data.aws_iam_policy.read_only_access
  values = {
    arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
  }
}

override_data {
  target = data.aws_iam_policy.admin_access
  values = {
    arn = "arn:aws:iam::aws:policy/AdministratorAccess"
  }
}

override_resource {
  target          = aws_iam_openid_connect_provider.this
  override_during = plan
  values = {
    arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
  }
}

mock_provider "github" {}
mock_provider "tls" {}

run "bootstrapper_roles_trust_prod_environments" {
  command = plan

  assert {
    condition = (
      local.github_bootstrapper_environment == "prod" &&
      local.github_bootstrapper_repository == "pagopa/dx"
    )
    error_message = "Bootstrapper roles must trust the pagopa/dx bootstrapper-prod-<phase> environments."
  }

  assert {
    condition     = toset(keys(data.aws_iam_policy_document.github_bootstrapper_assume_role_policy)) == toset(["ci", "cd"])
    error_message = "One trust policy per phase (ci, cd) is required."
  }
}

run "bootstrapper_roles_trust_dev_environment" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "d"
      region          = "eu-central-1"
      app_name        = "core"
      instance_number = "01"
    }
  }

  assert {
    condition     = local.github_bootstrapper_environment == "dev"
    error_message = "env_short d must map to the dev environment."
  }
}
