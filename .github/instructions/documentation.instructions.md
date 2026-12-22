---
description: Guidelines for writing user-facing documentation, guides, and README files.
applyTo: "apps/website/docs/**/*.md, apps/website/docs/**/*.mdx, **/README.md"
---

# Copilot Guidelines for Documentation

- **Derive examples from source**: Copy field names, environment names, permissions, and hostnames from the code, workflow, or Terraform output being documented (for example, `terraform output -raw acr_login_server` rather than a host derived from the registry name), and check that each example passes the target's validation as written.
- **Link the existing guide**: Before writing migration or setup steps, search `apps/website/docs/` for a guide that already covers them and link it. When no replacement or migration path exists, say so plainly.
- **Keep READMEs on current behavior**: A README describes how the module, action, or package works today. Put the upgrade steps for a specific release in its version plan (see [version-plans.instructions.md](./version-plans.instructions.md)), and link longer migration guides from the README rather than inlining them.
