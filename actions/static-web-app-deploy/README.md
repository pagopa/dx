# Static Web App Deploy

Retrieve the Azure Static Web App API key and pass it only to the Azure deploy
action in this composite action. The key is not exposed as an output to the
calling workflow.

## Requirements

- An Azure CLI session with permission to read the Static Web App secrets.
- Azure CLI and `jq` installed on the runner.
- The caller's GitHub token with the permissions required by the deployment mode.

## Inputs

| Input                 | Required | Description                                                            |
| --------------------- | -------- | ---------------------------------------------------------------------- |
| `static_web_app_name` | Yes      | Azure Static Web App name.                                             |
| `resource_group_name` | Yes      | Resource group containing the Static Web App.                          |
| `repo_token`          | Yes      | GitHub token passed to the Azure deployment action.                    |
| `action`              | Yes      | Azure Static Web Apps deploy action mode, such as `upload` or `close`. |
| `app_location`        | Yes      | Directory containing the app files.                                    |

## Usage

Call after logging in to Azure:

```yaml
- name: Deploy Static Web App
  uses: pagopa/dx/actions/static-web-app-deploy@main
  with:
    static_web_app_name: my-static-web-app
    resource_group_name: my-resource-group
    repo_token: ${{ secrets.GITHUB_TOKEN }}
    action: upload
    app_location: ./dist
```
