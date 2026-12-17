## 0.0.2 (2026-12-15)

### 🚀 Features

- Add the static-web-app-deploy action and block fork pull requests from deploying ([#2645](https://github.com/pagopa/dx/pull/2645))

  The reusable workflow no longer builds or deploys pull requests from forks, or with no source repository. This also disables cleanup of previews for closed fork pull requests; internal pull requests and pushes are unchanged.

### ❤️ Thank You

- Danilo Spinelli @gunzip