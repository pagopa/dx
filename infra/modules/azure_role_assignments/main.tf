module "cosmos" {
  source = "./modules/cosmos"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  cosmos          = var.cosmos
}

module "event_hub" {
  source = "./modules/event_hub"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  event_hub       = var.event_hub
}

module "key_vault" {
  source = "./modules/key_vault"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  key_vault       = var.key_vault
}

module "redis" {
  source = "./modules/redis"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  redis           = var.redis
}

module "managed_redis" {
  source = "./modules/managed_redis"

  principal_id  = var.principal_id
  managed_redis = var.managed_redis
}

module "storage_account" {
  source = "./modules/storage_account"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  storage_blob    = var.storage_blob
  storage_queue   = var.storage_queue
  storage_table   = var.storage_table
}

module "apim" {
  source = "./modules/apim"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  apim            = var.apim
}

module "service_bus" {
  source = "./modules/service_bus"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  service_bus     = var.service_bus
}

module "app_config" {
  source = "./modules/app_config"

  principal_id    = var.principal_id
  subscription_id = var.subscription_id
  app_config      = var.app_config
}

module "container_registry" {
  source = "./modules/container_registry"

  principal_id       = var.principal_id
  container_registry = var.container_registry
}
