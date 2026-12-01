---
name: uc-engraver
description: Create or update standalone Use Case documents from PRDs, JTBDs, blueprints, Figma, RFCs, contracts, task intakes, or a domain model and glossary document. Use when authoring, refining, assessing backlog readiness, or publishing UCs. Preserve IDs and actor names, expose gaps, and hand confirmed Confluence publication to confluence-librarian.
---

# UC Engraver

Forge the detailed Use Case document that makes one behavior implementable,
testable, and traceable. It is an independent artifact.

## When to use this skill

Use this skill to:

- create one or more standalone Use Cases from a PRD, JTBD, Service Blueprint,
  Figma flow, RFC, contract, or task intake, using a supplied domain model and
  glossary when available;
- update an existing Use Case after a confirmed behavior, contract, tracking,
  compliance, or acceptance change;
- assess backlog readiness using the
  [backlog-readiness criteria](./references/backlog-readiness.md) and propose a
  status transition with evidence;
- maintain a project's Use Case collection.

## Domain model and glossary

When a document is supplied solely as a domain model and glossary, read only its
entities, states, invariants, and terms, and use those terms by name in the Use
Case. Never require this document or record a Use Case in it. Do not use its
other sections, such as architecture, components, or contracts, for flows,
acceptance checks, links, or error behavior; cite it only as the source of
glossary terms. This restriction does not apply to architecture or contract
sources explicitly supplied for those purposes; follow item 3 in
[Source and actor discipline](#source-and-actor-discipline).

Authoring is iterative. If a Use Case needs a term, entity, state, or invariant
that the domain model and glossary lack or contradict, keep the Use Case term as
a proposed value or open question and report the gap. Change the domain model
and glossary only when the human explicitly asks, and never as a side effect of
authoring a Use Case.

## Output contract

Write one Markdown file per Use Case in the project's `use-cases/` directory.
Use the Git repository root when working in a repository, otherwise the current
working directory, unless the user supplies another collection or file path.
The default directory is one project-wide collection, and its IDs are unique
across initiatives. Create `use-cases/` when it does not exist. Use
[`templates/use-case.md`](./templates/use-case.md) and never overwrite the
bundled template.

- When updating by ID, search the selected collection first; with no explicit
  collection, search `use-cases/` and update the matching file in place. Ask for
  a path only when the ID is missing or ambiguous there.
- For a genuinely new Use Case, inspect the collection's existing IDs and
  assign the next number after the highest one, starting at `UC-01`. Never
  derive IDs from any other document, renumber an existing Use Case, or reuse a
  known ID. If the collection contains duplicate IDs, stop and ask before
  writing.
- Preserve existing Use Case-local `AC-XX` IDs when their meaning remains
  unchanged. Add a new ID only for new acceptance meaning; do not renumber
  existing checks. Treat a legacy non-`AC-XX` ID as a migration gap: rename it
  only through a confirmed, collision-free old-to-new mapping recorded for
  downstream reference updates.
- Use the template's `AC-XX` form for every acceptance check. IDs are local
  to the owning Use Case; do not include the UC ID in the check ID.
- Write visible content in English unless another language is requested.
  Stable IDs, status values, endpoint names, metric identifiers, and URLs are
  machine-facing and remain unchanged.
- Keep the frontmatter `status` (`draft` or `ready`) unchanged unless the user
  explicitly requests a transition. `ready` means the document is implementable
  and sliceable; `draft` means detail or acceptance checks are still missing. A
  promotion is proposed with evidence and confirmed by a human reviewer; never
  apply it autonomously.
- Define the Use Case's typed errors locally with stable semantic identifiers
  and no owner, only for failure behavior the sources confirm. When the sources
  confirm that no failure behavior applies, record `N/A — <confirmed reason>` in
  `Exception flows / edge cases` and `Errors`. When failure handling is
  unconfirmed, record an open question with an owner instead of a failure flow,
  a typed error, or an outcome.
- Keep every unknown, contradiction, and unverified claim visible as an
  assumption, open question, proposed value, or justified `N/A`.
- A Use Case has no required parent-document metadata; no other document is a
  storage location, ID registry, or synchronization target.
- When updating a legacy Use Case with `parent_dr` metadata, remove that field;
  keep useful source information in the existing source/reference fields, and
  drop a path whose parent document is missing or obsolete instead of copying it
  into `Source artifact` or `Relevant links`.

## Source and actor discipline

1. Read the supplied source material and its links before writing. A domain
   model and glossary are optional; do not search for one as a
   prerequisite.
2. Treat the linked PRD actor catalog as authoritative. Copy actor names
   exactly, including capitalization, punctuation, singular/plural form, and
   qualifiers. Do not translate, normalize, or substitute an actor name.
3. Reuse IDs and titles from existing Use Case documents in the selected
   collection. Take the linked JTBD from the PRD when present. Use supplied
   architecture and contract sources for component and contract references;
   never infer them.
4. Treat conflicts between the PRD, the supplied domain model and glossary,
   Service Blueprint,
   Figma, RFC, or contracts as open questions; do not silently reconcile them.
   Apply an accepted RFC only after its decision is visible in the current
   operational source of truth.

Cite source titles/keys and links, not opaque source codes alone. Distinguish
product actors from the assistant and attribute decisions only to evidenced
owners. Describe behavior directly, without chat or tool narratives;
retain precise flows, typed errors, and acceptance checks.

## Required Use Case structure

Complete every section in the bundled template:

- stable ID, status, priority, and source references;
- linked JTBD;
- primary and secondary actors;
- source artifact, including Call for Task when applicable;
- Service Blueprint step;
- domain entities touched, by name from the supplied domain model and
  glossary, otherwise from other authoritative context;
- trigger and preconditions;
- main, alternate, and exception/edge-case flows;
- postconditions;
- typed errors with stable semantic identifiers and no owner;
- numbered binary acceptance checks local to the Use Case;
- tracking events;
- relevant component and contract references from supplied architecture or
  contract sources, or a justified `N/A`;
- relevant Service Blueprint, Figma, endpoint/contract, validation, and
  sequence-diagram references.

Keep these body fields in the same order as the bundled Use Case template so the
Markdown maps predictably to Confluence. A sequence diagram may be inline
Mermaid/PlantUML, a link to a repository diagram, or a justified `N/A`.

The Use Case document owns its behavior-level detail.

## Workflow

1. **Establish the collection.** Use the supplied location or file when present;
   otherwise use `use-cases/` in the project root. Search it for an
   existing ID before updating, and scan its IDs before creating a new Use Case.
   Do not ask for a parent-document path.
2. **Collect evidence.** Read the PRD actor catalog when a PRD is supplied, and
   any available domain model and glossary, JTBD, Service Blueprint, Figma, RFC/ADR, API/event/data
   contracts, architecture context, tracking registry, reviews, tests, and task
   context. Ask only about contradictions or missing decisions that affect
   behavior, ownership, contracts, compliance, tracking, or readiness.
3. **Select the behavior.** Match a requested `UC-XX` by ID or an unambiguous
   title in the collection. For a new behavior, allocate the next collection ID
   without renumbering or reusing known IDs.
4. **Draft or update each Use Case.** Fill the complete template for every
   selected behavior. Reuse PRD actor names exactly, preserve stable IDs, name
   the domain entities it touches, define its typed errors with semantic
   identifiers, and distinguish confirmed behavior from proposed behavior,
   assumptions, and open questions.
5. **Validate each document.** Check that flows are coherent, acceptance checks
   are binary and traceable, tracking is explicit or justified `N/A`, a sequence
   diagram is supplied inline, by link, or as a justified `N/A`, links and IDs are consistent, errors
   use semantic identifiers, every in-scope failure sits in the exception flows
   (not alternate flows, which are for non-error outcomes) and references its
   typed error, open
   questions do not duplicate an existing source question, and no unsupported
   decision was invented.
6. **Record questions and propagation.** Keep behavior-local questions in the
   Use Case. When a cross-cutting question already exists in a supplied
   authoritative source, reference its stable ID without duplicating it. When a
   new cross-cutting question emerges, record it in the Use Case's
   `Open questions and propagation` table explicitly labeled `cross-cutting`
   with an owner, and report it in the output as a propagation item for any
   initiative-level source, without editing files owned by another skill. Report
   domain model and glossary gaps as proposals for the human to decide. Identify
   affected downstream artifacts without editing artifacts owned by another
   skill.
7. **Offer publication.** After the local document is valid, confirm that the
   user wants a standalone Confluence page unless their request already confirms
   publication. After confirmation, hand `confluence-librarian` the prepared
   handoff: `Operation: create` (or `edit`), `Title`, `Space`, `Parent: none` for
   standalone creation, `Language`, and `Source` for create or `Target` for
   `edit`. Ask for `Space` when it cannot be determined; do not publish directly.
   Always report the local Markdown path. If publication is blocked, state the
   prepared handoff fields and ask for the missing ones.

## Clarification rules

- Ask rather than infer actors, JTBD links, priority, ownership, behavior,
  targets, contracts, tracking, or approval/lifecycle status.
- Prefer an explicit open question over a plausible flow or acceptance check.
  Never add a failure flow, typed error, or outcome the sources do not state.
- Prefer a semantic error identifier over a numeric one; an error carries no
  owner.
- Do not duplicate an open question already recorded in a supplied source;
  reference its stable source ID. A new cross-cutting question stays in the Use
  Case, labeled `cross-cutting` with an owner, and is reported as a propagation
  item.
- Ask about unconfirmed failure handling rather than inventing it. A source or
  user who explicitly confirms no failure flows apply yields
  `N/A — <confirmed reason>`; undefined potential errors stay open questions
  with an owner.
- Use `TBD` when an expected detail is missing or unconfirmed in the sources,
  and `N/A — <confirmed reason>` when the source or user confirms a section is
  inapplicable or explicitly out of scope.
- Do not turn a user story into a Use Case without defining the observable
  trigger, system behavior, outcomes, and binary acceptance checks.

## Direct and delegated invocation

When invoked directly, own the complete standalone Use Case authoring workflow.
When called by another workflow, return each document path, stable ID, status,
priority, unresolved gap, and Confluence URL as applicable. Preserve the
existing `jira-magister` handoff by returning the artifact paths and stable IDs
it needs. Its own context requirements remain with that workflow and are not a
prerequisite for Use Case authoring here.
