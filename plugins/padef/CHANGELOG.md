## 0.6.6 (2026-12-15)

### 🚀 Features

- Add the writing-for-humans skill to PADEF ([#2619](https://github.com/pagopa/dx/pull/2619))

### 🩹 Fixes

- Describe Bugs in `jira-magister` with a `Problem` section and optional Consequences, Expected behavior, Reproduction and Occurrences subsections, and make `Source` optional for them ([#2631](https://github.com/pagopa/dx/pull/2631))
- Align readiness criteria with Bug descriptions and optional sources ([#2632](https://github.com/pagopa/dx/pull/2632))

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip

## 0.6.5 (2026-12-04)

### 🚀 Features

- Require AC-XX as the sole acceptance-check identifier convention across UC Engraver and Jira Magister, scoped to the owning Use Case. Resolve external references using the owning document, Use Case, and exact local ID instead of adding a UC prefix. UC validation also requires every in-scope failure to appear in exception flows with its typed error reference. ([#2599](https://github.com/pagopa/dx/pull/2599))
- Make Use Case authoring standalone ([#2610](https://github.com/pagopa/dx/pull/2610))

### 🩹 Fixes

- Use canonical reference IDs in the PRD template and let headings follow the user's language ([#2620](https://github.com/pagopa/dx/pull/2620))

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip

## 0.6.4 (2026-12-01)

### 🚀 Features

- Rework the `confluence-librarian` skill around Confluence's native HTML edits: update an existing page in place through draft edits on `data-local-id` nodes instead of a Markdown round trip, render Mermaid diagrams to SVG while keeping the fence source in a collapsible expand, and default to the page's draft. ([#2172](https://github.com/pagopa/dx/pull/2172))

  The skill now works offline with no install step on first use, and the workflow guidance was corrected against a Harbor benchmark that measures the reworked flow.

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.6.3 (2026-11-30)

### 🚀 Features

- Add a brownfield documentation canvas to PADEF - Help teams document existing systems by deriving reviewable actors and use cases from pinned repository evidence. ([#2601](https://github.com/pagopa/dx/pull/2601))

### ❤️ Thank You

- Luca Cavallaro

## 0.6.2 (2026-11-26)

### 🩹 Fixes

- Consolidate Jira Magister guidance into canonical workflow, issue-contract, execution-template, and persistence references. ([#2525](https://github.com/pagopa/dx/pull/2525))

### ❤️ Thank You

- Andrea Grillo

## 0.6.1 (2026-11-17)

### 🚀 Features

- Add the `create-spec-snapshot` skill: save a Jira issue and the Confluence pages linked from its description to a local, checksummed snapshot, and detect when the snapshot is stale or tampered. ([#2537](https://github.com/pagopa/dx/pull/2537))
- Add the `Implementer` agent: claim one ready Jira issue, implement it test-first from its local spec snapshot, then request a code review and a security review of the change. ([#2546](https://github.com/pagopa/dx/pull/2546))
- Remove the `create-jira-issue` and `jira-cli` skills from the `project-management` plugin: `jira-magister` now owns Jira issue formatting and persistence. The `backlog-refinement` agent delegates to `jira-magister` (from the `padef` plugin) and interacts with Jira only through the Atlassian MCP server, so the Atlassian CLI fallback is no longer supported. ([#2518](https://github.com/pagopa/dx/pull/2518))
- Add a Jira implementation readiness assessment skill. ([#2515](https://github.com/pagopa/dx/pull/2515))
- Structure Jira source documents and acceptance coverage in one readable template; preserve existing descriptions unless an explicit synchronization confirms the change. ([#2516](https://github.com/pagopa/dx/pull/2516))
- Require explicit outputs, slice-local checks and scope for Jira execution items; keep canonical acceptance criteria in their Use Cases and Epic bodies minimal. ([#2521](https://github.com/pagopa/dx/pull/2521))
- Verify all Jira Source URLs during implementation-readiness assessments and report inaccessible or unverifiable documents. Add source-check evaluations backed by a runtime HTTP fixture service. ([#2534](https://github.com/pagopa/dx/pull/2534))

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip
- Luca Cavallaro