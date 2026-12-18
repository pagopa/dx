variables {
  environment = {
    prefix          = "dx"
    env_short       = "p"
    location        = "italynorth"
    domain          = "core"
    app_name        = "images"
    instance_number = "01"
  }

  tags = {
    CostCenter     = "TS720 - DEV EX"
    CreatedBy      = "Terraform"
    Environment    = "Prod"
    Owner          = "DevEx"
    Source         = "https://github.com/pagopa/dx/infra/modules/azure_container_registry/tests"
    ManagementTeam = "Developer Experience"
    Test           = "true"
    TestName       = "Azure Container Registry contract tests"
  }

  resource_group_name = "dx-p-itn-core-rg-01"
}

mock_provider "azurerm" {}

run "rejects_unsupported_location" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "p"
      location        = "northeurope"
      app_name        = "images"
      instance_number = "01"
    }
  }

  expect_failures = [var.environment]
}

run "rejects_non_numeric_instance" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "p"
      location        = "italynorth"
      app_name        = "images"
      instance_number = "one"
    }
  }

  expect_failures = [var.environment]
}

run "rejects_names_over_50_characters" {
  command = plan

  variables {
    environment = {
      prefix          = "dx"
      env_short       = "p"
      location        = "italynorth"
      domain          = "averyveryverylongdomainname"
      app_name        = "averyverylongappname"
      instance_number = "01"
    }
  }

  expect_failures = [azurerm_container_registry.this]
}
