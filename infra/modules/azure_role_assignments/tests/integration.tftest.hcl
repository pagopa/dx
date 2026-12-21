provider "azurerm" {
  features {
    resource_group {
      prevent_deletion_if_contains_resources = false
    }
  }
}

provider "dx" {}

variables {
  environment = {
    prefix          = "dx"
    env_short       = "u"
    location        = "italynorth"
    domain          = "int"
    app_name        = "ra"
    instance_number = "01"
  }

  tags = {
    BusinessUnit   = "DevEx"
    CostCenter     = "TS720 - DEV EX"
    CreatedBy      = "Terraform"
    Environment    = "Uat"
    Source         = "https://github.com/pagopa/dx/infra/modules/azure_role_assignments/tests"
    ManagementTeam = "Developer Experience"
    Test           = "true"
    TestName       = "Role assignments integration tests"
  }

  test_kind = "integration"
}

run "setup" {
  module {
    source = "./tests/setup"
  }

  variables {
    environment = var.environment
    test_kind   = var.test_kind
    tags        = var.tags
  }
}

# Verifies that Azure accepts the generated ABAC conditions. Push and pull isolation
# needs a container client and is not covered here.
run "role_assignments_int_container_registry" {
  command = apply

  variables {
    principal_id    = run.setup.principal_id
    subscription_id = run.setup.subscription_id

    container_registry = [
      {
        id                  = run.setup.container_registry_id
        role                = "reader"
        description         = "Integration test reader"
        repository_prefixes = ["int-app/"]
      },
      {
        id                  = run.setup.container_registry_id
        role                = "writer"
        description         = "Integration test writer"
        repository_prefixes = ["int-app/"]
        repositories        = ["shared/base__image"]
      },
    ]
  }

  assert {
    condition     = length(module.container_registry.azurerm_role_assignment) == 2
    error_message = "Azure must create one reader and one writer assignment."
  }

  assert {
    condition = alltrue([
      for assignment in values(module.container_registry.azurerm_role_assignment) :
      startswith(lower(assignment.id), lower(run.setup.container_registry_id)) && assignment.condition_version == "2.0"
    ])
    error_message = "Each assignment must be created on the registry with a version 2.0 condition."
  }

  assert {
    condition = alltrue([
      for assignment in values(module.container_registry.azurerm_role_assignment) :
      strcontains(assignment.condition, "StringStartsWithIgnoreCase 'int-app/'")
    ])
    error_message = "Azure must store the repository prefix condition."
  }

  assert {
    condition = length([
      for assignment in values(module.container_registry.azurerm_role_assignment) : assignment
      if assignment.role_definition_name == "Container Registry Repository Writer"
      && strcontains(assignment.condition, "repositories/content/write")
      && strcontains(assignment.condition, "StringEqualsIgnoreCase 'shared/base__image'")
    ]) == 1
    error_message = "Azure must store the writer condition with write actions and the exact repository."
  }
}
