# DR/SRS operating model

## Document hierarchy

The DR/SRS is the living, operational source of truth for the confirmed
solution and requirements. It is the dynamic document for initiative-level
requirements and contracts; standalone Use Case documents are separate
artifacts, not entries owned by the DR/SRS. The PRD is stable once approved.
Keep it linked to, but distinct from:

- the PRD, which owns product need, outcomes, JTBDs, KPIs, and guardrails;
- Service Blueprint and Figma, which own discovery and UX evidence;
- RFCs, which own options, trade-offs, objections, and decision history;
- ADRs, which own code-adjacent implementation decisions;
- OpenAPI, AsyncAPI, Data Contracts, and audit specifications, which own
  technical contract detail;
- Jira and other trackers, which project the operational work and validation;
- the Launch Readiness Review, which is a separate Go/No-Go gate artifact,
  linked but not duplicated in the DR/SRS or the PRD.

Link source documents and summarize only the decision or requirement the
DR/SRS must govern, so the DR/SRS stays a summary and not a copy.

Within the DR/SRS, the `Domain model and glossary` section owns the solution
vocabulary — entities, states, invariants, and shared terms — as a description,
never as schema or code, and without per-item identifiers. Typed errors are not
centralized: each Use Case document defines the errors of its own behavior,
using stable semantic identifiers, and an error carries no owner.

## Living-document, baseline, and change propagation

Update the DR/SRS whenever a material change is accepted or a decision changes
the initiative-level solution or expected system behavior.

- Before the baseline is approved, missing, ambiguous, or contradictory content
  is recorded as a gap or an open question, never as a Change Request.
- After the baseline is approved, a Change Request is required only for a
  material change to behavior, scope, or contracts. A material change is one
  that alters observable system behavior, the agreed scope, or a contract other
  teams depend on. Detail added to a standalone behavior specification inside
  the agreed scope is a normal update to that specification, not a DR/SRS Change
  Request.
- Record a Change Request with its `CR-YYYY-NNN` ID, the affected artifacts, and
  the propagation to contracts, standalone behavior specifications, tests, and
  the backlog. Keep Use Case IDs and links in their own collection, not in the
  DR/SRS.
- An RFC with status `accepted` is not sufficient by itself: first propagate its
  decision into the operational source of truth for the impacted slices, record
  the RFC and propagation reference, then use that updated source as input for
  backlog or implementation work. `rejected` and `superseded` RFCs remain
  historical and must not be applied. Slices that are not impacted may proceed
  while the impacted ones are excluded until propagation.

When updating:

1. Locate the affected requirement, contract, readiness criterion, or open
   decision.
2. Preserve stable IDs and add a new ID only for genuinely new meaning; assign
   the first free ID in scope and never renumber.
3. Record the source RFC/CR/ADR and the propagation date.
4. Remove stale proposed behavior only when the new confirmed behavior replaces
   it; retain a concise decision-history link.
5. Flag downstream behavior specifications, contracts, tests, tracking, and
   backlog that need alignment; edit them only when the user explicitly asks and
   the owning workflow handles them.

## Use Case status

Each Use Case is a standalone document and carries one status: `draft` or
`ready`. Its status is a human decision: a skill proposes `ready` with evidence
and never promotes the document on its own. This status is independent of the
DR/SRS review status.

- `draft`: identified and being detailed, not yet ready to slice.
- `ready`: see "Backlog readiness" for the criteria a Use Case must meet before
  it can be considered ready.

A new Use Case takes the next available `UC-XX` ID in its collection and does
not renumber or reuse existing IDs. Raising one Use Case to `ready` does not
force other Use Cases or the DR/SRS to be ready.
Where tracker items already exist, their stable source ID maps them back to the
Use Case; a change is handled by the tracker's own synchronization, not by a
status stored in the DR/SRS.

## Required information discipline

Classify statements as:

- **Confirmed**: directly supported by an authoritative source or explicit user
  decision.
- **Proposed**: a design option still awaiting decision.
- **Assumption**: needed to draft but not verified.
- **Open question**: a missing or conflicting decision that may affect a
  _material dimension_ — scope, behavior, domain, data, ownership, priority,
  targets, architecture, compliance, contracts, or readiness.
- **N/A**: confirmed not applicable, always with a reason.

Never turn an inferred architecture, target, owner, compliance result, or
operational promise into a confirmed value.

Every material gap carries an owner. A duplicate or an unresolvable identifier
is a `possible-duplicate` or a gap and is never written automatically.

## DR/SRS and standalone Use Cases

The DR/SRS is an initiative-level design document. It contains no Use Case
catalog, `UC-XX` entries, or links to standalone Use Case documents.

A standalone Use Case document carries its own status, priority, source
artifact, linked JTBD, actors, components, contracts, trigger, flows, acceptance
checks, domain entities, and typed errors. When relevant design sources are
available, it may reference their `solution.components.*` and `contracts.*`
entries; a DR/SRS is optional and is never required to create or update a Use
Case. Domain entities are named without identifiers, and typed errors use
semantic identifiers. Reuse an error identifier across Use Cases only when the
condition is the same.

Keep questions at the level where they can be resolved: initiative-wide
questions belong in an existing authoritative initiative source, while
behavior-local questions belong in the Use Case document. If no
initiative-level source exists, label a cross-cutting question in the Use Case,
assign an owner, and report it. Do not require or create a parent DR/SRS.

The minimum core for a Use Case to be `ready` is a stable `UC-XX` ID, a trigger,
a main flow, and at least one binary acceptance check for Must Use Cases; the
linked JTBD is required only when a PRD exists. The standalone document carries
the behavior-level detail; the DR/SRS does not catalog or link it.

## ID namespaces

Use the canonical stable identifiers:

- `UC-XX` for Use Cases;
- `AC-XX` or `AC-UC-XX-YY` for acceptance checks, local to one Use Case;
- `JTBD-XX`, with the `PRD-xxx/JTBD-yy` namespace in cross-document reports;
- `NFR-XX` for cross-cutting non-functional requirements in the
  `Non-functional requirements and compliance` section;
- `RFC-XX` for RFCs;
- `CR-YYYY-NNN` for Change Requests;
- `ADR-XXXX` for repository ADRs;
- `metadata.canonical-outcome-id` for the stable initiative outcome identity.

Dotted IDs such as `outcome.context`, `solution.components.item-001`, or
`contracts.item-001` are section or field anchors; content entities use the
canonical namespaces above.

Two categories deliberately have no canonical numeric namespace:

- **Domain model and glossary.** Entities, states, invariants, and terms are
  referenced by name, without identifiers.
- **Typed errors.** Each Use Case defines its errors with stable semantic
  identifiers in `UPPER_SNAKE_CASE` (for example
  `AGREEMENT_EXTENSION_INVALID`). These are local to behaviors, not a
  centralized catalogue, and the same identifier may legitimately appear in
  different Use Cases when the condition is the same.

## Incremental adoption

- For a new initiative, use the complete template and fill every `Always`
  section.
- For a task-centric intake, start from the most granular reliable artifact,
  then complete the DR/SRS `Always` sections and record the missing links. A PRD
  is not required.
- For an in-flight initiative, migrate the minimum viable header/references,
  outcome and scope, solution design, relevant contracts, and
  execution/readiness sections, then complete the remaining gaps progressively.
- Handoff can start before the document is complete: use the DR/SRS as
  initiative context and provide any ready standalone behavior documents
  separately.

## Definition of Ready

Readiness is evidence-based and may be partial: declared gaps are allowed. A
criterion is ready only when evidence supports it; prose alone leaves it
unready. The two gates below are independent, and this section is their single
normative source.

### Review readiness (document-level)

The DR/SRS is ready for review when:

- the linked PRD has an owner, outcome, JTBD, KPI, and guardrails — or, for a
  direct DR/SRS intake, outcome and scope are in the `Expected outcome` section;
- all `Always` sections are complete, or gaps are explicit; an `Always` section
  may be `N/A — <confirmed reason>` when it is genuinely inapplicable, but it
  must be present;
- the `Domain model and glossary` section describes entities, relations, states,
  invariants, and terms, or records `N/A — <confirmed reason>`; it never carries
  identifiers;
- the technology profile lists the high-level, Technology-Radar-informed choices
  (CSP, language, runtime, managed cloud services, architecture style, contract
  format) and does not embed day-to-day development tooling, which reaches the
  coding agent as separate context;
- the deployment view shows the real cloud services and the trust boundaries,
  not IaC, pipeline, or SKU-level detail; the repository is a link;
- relevant conditional blocks are populated or marked `N/A` with reasons;
- Use Case backlog readiness is assessed separately and does not gate DR/SRS
  review readiness;
- Figma/Service Blueprint links exist for user-facing work, or a gap is
  recorded;
- privacy, security, accessibility, tracking, and support readiness are
  addressed, justified, or recorded as gaps with an owner; privacy and security
  gaps block the production launch, not the drafting of the document;
- OpenAPI/AsyncAPI/Data Contracts are linked when APIs, events, or data exist,
  or are recorded as explicit gaps with an owner;
- open or accepted RFCs are linked and accepted decisions are propagated for the
  impacted slices;
- `metadata.canonical-outcome-id` is present and stable.

Only this gate moves `metadata.status` from `draft` to `review` or `baseline`.

### Backlog readiness (per-Use-Case)

A standalone Use Case document is `ready` when:

- it has a stable `UC-XX` ID, a title, a `Must` or `Should` priority, and a
  source artifact;
- it supplies a trigger, a main flow, and at least one binary acceptance check
  on Must Use Cases;
- it names relevant `solution.components.*` and `contracts.*` entries from
  available design/contract sources, or records a justified `N/A`;
- it names the domain entities it touches and defines its typed errors with
  semantic identifiers, or records a justified `N/A`;
- its remaining gaps carry an owner, and it does not duplicate an open question
  already recorded in an authoritative source.

Backlog generation consumes only `ready` Use Case documents and does not require
the DR/SRS review gate. A gap that blocks one Use Case keeps that document
`draft`; it does not block the others.
