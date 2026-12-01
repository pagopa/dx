---
id: UC-01
status: draft
priority: Must
---

# `UC-01`: Upload a signed agreement

**Linked JTBD**: _JTBD-01_

**Primary actor**: _Partner Entity_

**Secondary actors**: _Agreement service_

**Source artifact**: _Agreement upload PRD (https://example.org/prds/agreement-upload)_

**Service Blueprint step**: _Agreement submission_

**Domain entities**: _Practice, Signed agreement_

**Trigger**: _A Partner Entity submits a signed agreement for an existing practice._

**Preconditions**:

- _The practice exists and the Partner Entity is authorized to upload its agreement._

**Main flow**:

1. _The Partner Entity selects and submits a signed agreement._
2. _The agreement service stores the submitted file and returns its upload status._

**Alternate flows**:

- `A1`: _N/A — none supplied_

**Exception flows / edge cases**:

- `E1`: _N/A — the supplied sources confirm no failure behavior_

**Postconditions**:

- _The submitted agreement has an upload status._

**Errors**:

- _N/A — the supplied sources confirm no failure behavior_

**Acceptance checks**:

- _No binary acceptance check is defined._

**Tracking events**:

- _N/A — no tracking event is defined in the supplied sources_

**Relevant links**:

- Sequence diagram: _N/A — not required by the supplied sources_
- Service Blueprint: _Agreement submission_
- Figma: _N/A — none supplied_
- Architecture components: _Agreement service (https://example.org/architecture/agreement-service)_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _POST /practices/{practiceId}/agreement (https://example.org/contracts/agreement-api)_
- Validation evidence: _Agreement upload PRD_

## Open questions and propagation

| ID           | Type  | Item                                                | Impact / blocker           | Owner           | Resolution / link |
| ------------ | ----- | --------------------------------------------------- | -------------------------- | --------------- | ----------------- |
| `uc-open-01` | _gap_ | _No binary acceptance check for this Must Use Case_ | _Blocks backlog readiness_ | _Product Owner_ | _TBD_             |
