---
'@pagopa/dx-cli': minor
---

Update the `dx init` and `dx add environment` prerequisite checks: `init` now checks pnpm, the GitHub Packages registry login (`pnpm whoami`) and that mise is installed and activated; `add environment` checks mise, Terraform and the Azure login
