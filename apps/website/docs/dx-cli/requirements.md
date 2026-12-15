---
title: Installation
sidebar_position: 1
description: Prerequisites and installation options for @pagopa/dx-cli.
---

# Installation

This page collects the prerequisites and installation options for
`@pagopa/dx-cli`.

## Required tools

The following tools must be installed on your machine:

| Tool                                                                       | Version        |
| -------------------------------------------------------------------------- | -------------- |
| [Node.js](https://nodejs.org/)                                             | **>= 22.0.0**  |
| [pnpm](https://pnpm.io/installation)                                       | **>= 12.0.0**  |
| [mise](https://mise.jdx.dev/installing-mise.html)                          | latest         |
| [GitHub CLI](https://cli.github.com/)                                      | **>= 2.102.0** |
| [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) | **>= 2.90.0**  |

### Installing mise

[mise](https://mise.jdx.dev/) is a tool version manager: it installs the right
versions of the tools a project needs (Node.js, Terraform, and more). DX uses it
to provision the toolchain of generated repositories.

1. [Install mise](https://mise.jdx.dev/installing-mise.html).
2. [Activate it in your shell](https://mise.jdx.dev/getting-started.html#activate-mise),
   so the installed tools are available on your `PATH`.

### Login to GitHub via the GitHub CLI

Log in with the GitHub CLI, requesting the `read:packages` scope:

```bash
gh auth login --scopes read:packages
```

If you are already logged in, add the scope with:

```bash
gh auth refresh --scopes read:packages
```

### Configure GitHub Packages access

Generated repositories depend on DX packages published to GitHub Packages.
To check whether your credentials are already configured, run:

```bash
pnpm whoami --registry https://npm.pkg.github.com/
```

If the check fails, create a `.npmrc` file in your project with your GitHub
token (obtain it by running `gh auth token`):

```bash
install -m 600 /dev/null .npmrc
printf '//npm.pkg.github.com/:_authToken=%s\n' "$(gh auth token)" > .npmrc
```

The file contains a secret, so do not commit it; generated repositories ignore
it in `.gitignore`.

### Login to Azure

Before running commands that interact with Azure, log in with:

```bash
az login
```

:::warning[Azure session expiry]

Within PagoPA, `az login` sessions expire every **12 hours**. If a command fails
with an authentication error, run `az login` again before retrying.

:::

## Installation

### Install via mise (recommended)

Install the CLI globally with [mise](https://mise.jdx.dev/):

```bash
mise use -g npm:@pagopa/dx-cli
```

Then run it with:

```bash
dx --help
```

### Use via npx

You can also invoke the CLI without installing it:

```bash
npx @pagopa/dx-cli --help
```
