---
id: UC-XX
status: draft
priority: <Must / Should>
---

<!--
  This is a standalone Use Case document; no parent document metadata is required.
  Preserve the stable Use Case ID and every existing AC-XX ID when updating.
  A legacy non-AC-XX ID is a migration gap: replace it only with a confirmed,
  collision-free old-to-new mapping and record the mapping for downstream links.
  Replace placeholders with confirmed information, explicit assumptions,
  open questions, proposed values, or justified N/A values.
  Keep the canonical body fields in this order so the Markdown maps directly
  to the bundled Use Case template.
-->

# `UC-XX`: <Use Case title>

**Linked JTBD**: _JTBD-XX or N/A — <confirmed reason>_

**Primary actor**: _<exact PRD actor name>_

**Secondary actors**: _exact PRD actor names or N/A — <confirmed reason>_

**Source artifact**: _<PRD / Service Blueprint / Figma discovery / RFC / Call for Task>_

**Service Blueprint step**: _step or touchpoint, or N/A — <confirmed reason>_

**Domain entities**: _entity names from the supplied domain model and glossary, or other authoritative context; N/A — <confirmed reason>_

**Trigger**: _<event that starts the Use Case>_

**Preconditions**:

- _<condition or explicit gap>_

**Main flow**:

1. _<actor action>_
2. _<system response>_
3. _<next observable step>_

**Alternate flows**:

- `A1`: _condition and alternate behavior, or N/A — <confirmed reason>_

**Exception flows / edge cases**:

- `E1`: _failure, boundary, or recovery behavior, or N/A — <confirmed reason>_ -> Error: `<AREA>_<CONDITION>`

**Postconditions**:

- _<observable state or outcome>_

**Errors**:

Each error has a stable semantic identifier (`UPPER_SNAKE_CASE`), no owner, and
the observable behavior it produces. The same identifier may be reused in other
Use Cases when the condition is the same. Keep the wire detail in the contract,
not here. When the sources confirm no failure behavior applies, write
`N/A — <confirmed reason>` instead of an error.

- `<AREA>_<CONDITION>`: _<when it occurs>_ -> _<observable outcome>_, _<side-effect guarantee>_.

**Acceptance checks**:

Each check must be binary, independently verifiable, sufficiently detailed for
implementation and testing, and stable across updates. Given/When/Then or
Gherkin may be used when it improves clarity, but it is not compulsory. A
negative check references the typed error it expects.

- `AC-01`: _<binary check>_ - Evidence: _<link, test, or TBD>_
- `AC-02`: _<binary check>_ - Evidence: _<link, test, or TBD>_

**Tracking events**:

- `event_name` or _N/A — <confirmed reason>_: _<trigger or flow step>_,
  channel = _<web/mobile/system or N/A>_, source = _<tracking registry or N/A>_,
  purpose = _<metric or purpose>_, status = _<confirmed / proposed / TBD>_

**Relevant links**:

- Sequence diagram: _inline Mermaid/PlantUML, link to a repository diagram, or N/A — <confirmed reason>_
- Service Blueprint: _link to the relevant step or N/A — <confirmed reason>_
- Figma: _link to the relevant frame or flow, or N/A — <confirmed reason>_
- Architecture components: _component names or IDs from supplied architecture or
  contract sources, TBD if unconfirmed, or N/A — <confirmed reason>_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _contract ID, operation ID,
  path, or link from supplied architecture or contract sources, TBD if
  unconfirmed, or N/A — <confirmed reason>_
- Validation evidence: _<test plan, mock, report, or TBD>_

A document supplied solely as a domain model and glossary is not a source for
the architecture-component or contract links.

## Open questions and propagation

Record behavior-local questions here. If an initiative-level source already
owns a cross-cutting question, reference its stable ID instead of duplicating
it. A new cross-cutting question is labeled `cross-cutting` in the Type column,
assigned an owner, and reported as a propagation item; no parent document is
required.

| ID           | Type                                                          | Item     | Impact / blocker | Owner           | Resolution / link |
| ------------ | ------------------------------------------------------------- | -------- | ---------------- | --------------- | ----------------- |
| `uc-open-01` | _<assumption / open question / cross-cutting / gap / change>_ | _<item>_ | _<impact>_       | _<owner / TBD>_ | _<TBD>_           |
