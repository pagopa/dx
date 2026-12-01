---
name: dr-blacksmith
description: Create and update a Design Review / Software Requirements Specification (DR/SRS) from a PRD or discovery material, from a direct task-centric intake when no PRD exists, to turn an accepted RFC into the operational design, after a material decision, or to prepare the document for review.
---

# DR Blacksmith

Create the Design Review / Software Requirements Specification (DR/SRS) that
turns product intent and design evidence into an operational, traceable solution
document. Product, Engineering, Design, control functions, and delivery
stakeholders use it to review feasibility, align system behavior and contracts,
and guide implementation.

## Language

Write the visible content in the language the user is using. Determine it from
the conversation and the user's request, not from this skill, the bundled
template, or the surrounding tooling. For example, if the user writes the
request in Italian, write the DR/SRS in Italian. Only when the language cannot
be inferred at all, default to English unless the user asks for another
language. Stable IDs, status values, endpoint names, metric identifiers, and
other machine-facing values always stay in English and are never translated.

## Scope

Use this skill to create, update, and maintain the DR/SRS: from a PRD,
discovery material, architecture notes, or a direct task-centric intake; after
a material decision, accepted RFC, new dependency, contract, or risk;
to prepare the document for review readiness; and to keep it aligned with the
linked PRD, RFC, ADR, API, event, data, security, privacy, and operational
artifacts.

This skill owns the DR/SRS and its `Domain model and glossary`. It does not
produce a Use Case catalog or author standalone Use Case documents. It also
does not produce a work breakdown, estimates, tasks, or dependency edges: those
belong to the backlog projection, which runs once the document is considered
ready.

## Output contract

Produce the DR/SRS as one document using
[`templates/design-review.md`](./templates/design-review.md) as the content
contract, wherever it is stored. The contract is storage-agnostic: it applies
equally to a local file and to a live document in a connected platform. When
the medium or location is unspecified, write a Markdown file to the
user-requested path, or `design-review.md` in the current directory. Treat the
bundled template as a read-only input.

- Preserve stable English IDs exactly as supplied: do not translate, renumber,
  or reuse an ID for a different meaning. Endpoint names, metric identifiers,
  and URLs are machine-facing too.
- Preserve every stable section anchor (`<!-- id: ... -->`) and field/section ID
  exactly as written, even when visible content is translated or reworded.
- The retired `<!-- id: use-case-index -->` anchor and its section are removed
  when updating a document that still contains the legacy Use Case catalog.
- Include every `Always` section. Populate each relevant `If applicable`
  section; when the user confirms it does not apply, write
  `N/A — <confirmed reason>`. Mark a conditional block `N/A — <confirmed reason>`
  when its applicability matters for the review; individual non-applicable
  fields may be omitted. The template labels each section and lists the minimum
  a backlog agent needs; a DR/SRS with declared gaps is a valid handoff input.
- Start new documents with `metadata.status: draft` and an explicit
  `metadata.canonical-outcome-id`; promote to review or baseline only through
  the review readiness gate.
- Keep the DR/SRS at initiative level. It contains no Use Case catalog, `UC-XX`
  entries, or links to standalone Use Case documents.
- Keep the `Domain model and glossary` descriptive: entities, relations, states,
  invariants, and terms referenced by name, with no identifiers and no schema or
  code.
- Keep the technology profile at the high level the Technology Radar informs
  (CSP, language, runtime, managed cloud services, architecture style, contract
  format). Never list day-to-day development tooling; it reaches the coding
  agent as separate context. Show the deployment view with the real cloud
  services and trust boundaries, not IaC, pipeline, or SKU detail, and record the
  repository as a link.
- Keep evidence traceable through named source artifacts, tickets, and links,
  not opaque source codes alone.
- Separate confirmed facts, proposed design, assumptions, unresolved questions,
  and decisions. Distinguish product actors from the Copilot interlocutor;
  attribute decisions to the evidenced person or role, not an inferred team.
  State the design directly rather than narrating chat confirmations.
- Keep necessary technical evidence and precise operational behavior; agent
  activity and session restrictions are not design content. Record material
  uncertainty without repetitive caveats.
- Keep behavior-specific flows and acceptance checks in their source documents;
  include only the system-level behavior needed to govern the DR/SRS.
- The PRD is not mandatory: without one, the initiative outcome and scope live
  in the DR/SRS `Expected outcome` section and linked JTBDs are optional.

## Workflow

1. **Collect source material.** Read the linked PRD when present and every
   source the user provides or the PRD links; for a direct task-centric intake,
   start from the most granular reliable artifact (task list, blueprint,
   incident, hardening note) rather than demanding a PRD. Leave no cited source
   unread.
2. **Establish the source of truth.** The current DR/SRS is the operational
   description of confirmed behavior; an RFC is a discussion and decision
   record. Apply an accepted RFC only after its decision is propagated into the
   DR/SRS for the impacted slices, and record the propagation reference.
3. **Map evidence to the template.** Cover context and outcome, solution
   boundaries and components, the domain model and glossary, technology profile,
    deployment architecture, assumptions and trade-offs, non-functional
    requirements, compliance, technical contracts, rollout and rollback,
    validation, monitoring, and readiness. Address every template
   section: populate it, mark it `N/A — <confirmed reason>`, or record it as a
   gap.
4. **Clarify selectively.** Ask targeted questions about every contradiction or
   missing fact that touches a _material dimension_ — scope, behavior,
   ownership, priority, targets, architecture, compliance, contracts, or
   readiness. Resolve each one or record it as an open question with an owner;
   non-blocking unknowns do not stall the draft.
5. **Resolve identities before writing.** Assign the first free ID in scope for
   new elements; never renumber or reuse an existing ID. A duplicate or
   unresolvable identifier becomes a `possible-duplicate` or a gap, never an
   automatic write.
6. **Write or update the draft.** Use the template and make gaps visible in
   `Open questions, assumptions, decisions, and change propagation`. Every
   material gap carries an owner, and no proposal becomes a confirmed decision
   without evidence or user confirmation.
7. **Operate by lifecycle state.** Before the baseline is approved, missing,
   ambiguous, or contradictory content produces a gap or an open question,
   never a Change Request. After the baseline is approved, a Change Request is
   required only for a material change to behavior, scope, or contracts; record
   the CR ID (`CR-YYYY-NNN`), the affected artifacts, and propagation.
   Materiality and propagation rules live in
   [`references/dr-srs-model.md`](./references/dr-srs-model.md).
8. **Validate and gate review readiness.** Apply
   [`references/validation-checklist.md`](./references/validation-checklist.md);
   every item is satisfied or recorded as a gap with an owner. _Review
   readiness_ changes `metadata.status` (`draft` → `review` → `baseline`) only
   when the user explicitly requests it and the document has enough context,
   owner, scope, solution, and evidence to be meaningfully reviewed. Readiness
   of standalone behavior documents is independent and does not gate the DR/SRS
   review.

## Clarification rules

- Ask rather than infer any material dimension, including domain entities,
  states, invariants, and terms.
- Keep initiative-wide questions in the DR/SRS. Do not copy behavior-local
  questions from separate source documents into it.
- Batch material questions and keep drafting: ask only when the answer changes
  what you write now, and record every other unknown as a gap with an owner.
  Default to a draft with visible gaps over a stalled interview.
- Preserve competing designs and contradictions until the decision owner
  resolves them.
- Record missing inputs as open questions, assumptions, or justified `N/A`;
  never fill gaps with plausible technical detail.
- Treat an `accepted` RFC as historical until its decision is visible in the
  DR/SRS; an unpropagated RFC does not guide implementation.
- Link existing contracts and reviews instead of copying their contents.
- Keep the DR/SRS concise enough to govern the system; focus on system-level
  requirements, architecture, contracts, and cross-cutting decisions.
- A privacy or security gap blocks the production launch, not the drafting of
  the document.
- Every material gap carries an owner.

## References

[`references/dr-srs-model.md`](./references/dr-srs-model.md) is the single
normative source for DR/SRS change-propagation rules and review readiness. Read
it when updating an existing document, handling RFC propagation, or deciding
review readiness. Apply
[`references/validation-checklist.md`](./references/validation-checklist.md)
before changing review status.
