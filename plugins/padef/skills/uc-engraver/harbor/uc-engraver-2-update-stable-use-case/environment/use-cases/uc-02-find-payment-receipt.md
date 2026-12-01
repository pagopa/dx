---
id: UC-02
status: draft
priority: Must
parent_dr: ../design-review.md
---

# `UC-02`: Find payment receipt

**Linked JTBD**: _JTBD-01 — find a payment receipt to answer a support request_

**Primary actor**: _Operatore di assistenza_

**Secondary actors**: _N/A — none confirmed_

**Source artifact**: _PRD — Receipt lookup_

**Service Blueprint step**: _Search by payment reference_

**Domain entities**: _Payment_

**Trigger**: _The support agent submits a payment reference._

**Preconditions**:

- _The payment reference is available._

**Main flow**:

1. _The agent enters a payment reference._
2. _The service returns the matching receipt._

**Alternate flows**:

- `A1`: _N/A — none confirmed_

**Exception flows / edge cases**:

- `E1`: _No receipt matches the reference_ -> Error: `RECEIPT_NOT_FOUND`

**Postconditions**:

- _A matching receipt is shown to the agent._

**Errors**:

- `RECEIPT_NOT_FOUND`: _No receipt matches the reference_ -> _No receipt is shown_, _No payment data changes_.

**Acceptance checks**:

- `AC-01`: _Given a valid payment reference with a receipt, when the agent searches, then the matching receipt is shown._ - Evidence: _TBD_

**Tracking events**:

- _N/A — tracking is not defined in the supplied source_

**Relevant links**:

- Sequence diagram: _TBD_
- Service Blueprint: _Support Blueprint - Receipt lookup_
- Figma: _N/A — no design link supplied_
- Architecture components: _Receipt service_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _Lookup receipt by payment reference_
- Validation evidence: _TBD_

## Open questions and propagation

| ID           | Type             | Item                       | Impact / blocker | Owner | Resolution / link |
| ------------ | ---------------- | -------------------------- | ---------------- | ----- | ----------------- |
| `uc-open-01` | _open question_  | _Timeout behavior_         | _TBD_            | _TBD_ | _TBD_             |
