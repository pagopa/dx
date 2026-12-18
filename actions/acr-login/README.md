# Azure Container Registry Login Action

Logs Docker in to one or more Azure Container Registries with the identity of
the active Azure CLI session, typically App CD signed in through OIDC by
[`csp-login`](../csp-login/README.md). It uses no admin user, password, or
personal access token.

## Usage

```yaml
steps:
  - name: Cloud Login
    uses: pagopa/dx/actions/csp-login@main
    env:
      ARM_CLIENT_ID: ${{ secrets.ARM_CLIENT_ID }}
      ARM_TENANT_ID: ${{ secrets.ARM_TENANT_ID }}
      ARM_SUBSCRIPTION_ID: ${{ secrets.ARM_SUBSCRIPTION_ID }}

  - name: Log in to Azure Container Registries
    uses: pagopa/dx/actions/acr-login@main
    with:
      login-servers: |
        myregistry-abc123.azurecr.io
```

## Inputs

| Input           | Description                                                            | Required |
| --------------- | ---------------------------------------------------------------------- | -------- |
| `login-servers` | Newline- or space-separated exact ACR login servers, DNS hash included | Yes      |

## How it works

The action validates every value as an Azure public-cloud login server, then
runs `az acr login --name <login server>` for each one. Azure CLI finds the
registry through Azure Resource Manager in the current subscription, so the
identity needs read access to the registry resource (for example the
subscription `Reader` role) and the registry must be in that subscription.
Pushing and pulling need separate data-plane roles, such as
Container Registry Repository Writer.

Docker stores an ACR refresh token, valid for about three hours, in
`~/.docker/config.json`. Run `docker logout <login server>` when the job no
longer needs it.
