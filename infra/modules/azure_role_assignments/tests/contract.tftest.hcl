variables {
  principal_id    = "11111111-1111-1111-1111-111111111111"
  subscription_id = "00000000-0000-0000-0000-000000000000"
}

mock_provider "azurerm" {}

run "role_assignments_rejects_invalid_managed_redis_id" {
  command = plan
  variables { managed_redis = [{ id = "not-a-resource-id", role = "reader", description = "Invalid ID" }] }
  expect_failures = [var.managed_redis]
}

run "role_assignments_rejects_duplicate_managed_redis_roles" {
  command = plan
  variables {
    managed_redis = [
      { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Cache/redisEnterprise/amr-test", role = "reader", description = "First" },
      { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Cache/redisEnterprise/amr-test", role = "reader", description = "Second" },
    ]
  }
  expect_failures = [var.managed_redis]
}

run "role_assignments_rejects_invalid_managed_redis_role" {
  command = plan
  variables {
    managed_redis = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Cache/redisEnterprise/amr-test", role = "admin", description = "Invalid role" }]
  }
  expect_failures = [var.managed_redis]
}

run "role_assignments_rejects_invalid_container_registry_id" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Storage/storageAccounts/sttest", role = "reader", description = "Wrong type", repository_prefixes = ["app/"] }]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_rejects_legacy_container_registry_role" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "owner", description = "Unsupported role", repository_prefixes = ["app/"] }]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_rejects_registry_wide_container_registry_access" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "writer", description = "No repository scope" }]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_rejects_container_registry_prefix_without_slash" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "Ambiguous prefix", repository_prefixes = ["app"] }]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_rejects_container_registry_condition_injection" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "Quoted name", repositories = ["app' OR 'x"] }]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_rejects_duplicate_container_registry_roles" {
  command = plan
  variables {
    container_registry = [
      { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "First", repository_prefixes = ["a/"] },
      { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "Second", repository_prefixes = ["b/"] },
    ]
  }
  expect_failures = [var.container_registry]
}

run "role_assignments_accepts_docker_component_separators" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "Docker separators", repository_prefixes = ["my--app/"], repositories = ["shared/base__image"] }]
  }
}

run "role_assignments_rejects_triple_underscore_repository" {
  command = plan
  variables {
    container_registry = [{ id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.ContainerRegistry/registries/acrtest", role = "reader", description = "Invalid separator", repositories = ["a___b"] }]
  }
  expect_failures = [var.container_registry]
}
