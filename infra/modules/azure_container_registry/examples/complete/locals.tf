locals {
  tags = {
    BusinessUnit   = "DevEx"
    CostCenter     = "TS720 - DEV EX"
    CreatedBy      = "Terraform"
    Environment    = "Prod"
    ManagementTeam = "Developer Experience"
    Source         = "https://github.com/pagopa/dx/infra/modules/azure_container_registry/examples/complete"
  }

  environment = {
    prefix          = "dx"
    env_short       = "p"
    location        = "italynorth"
    domain          = "example"
    app_name        = "images"
    instance_number = "01"
  }
}
