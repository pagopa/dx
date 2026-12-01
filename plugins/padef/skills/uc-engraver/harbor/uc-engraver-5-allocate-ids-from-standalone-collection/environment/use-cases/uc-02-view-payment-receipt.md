---
id: UC-02
status: draft
priority: Should
---

# `UC-02`: View payment receipt

**Linked JTBD**: _JTBD-02_

**Primary actor**: _Cittadino pagatore_

**Secondary actors**: _Receipt service_

**Source artifact**: _Saved payment PRD_

**Service Blueprint step**: _Payment history_

**Domain entities**: _Payment, Receipt_

**Trigger**: _The citizen opens a completed payment._

**Preconditions**:

- _The citizen has a completed payment._

**Main flow**:

1. _The citizen opens payment history._
2. _The receipt service returns the receipt._

**Alternate flows**:

- `A1`: _N/A — none supplied_

**Exception flows / edge cases**:

- `E1`: _Receipt is unavailable_ -> Error: `RECEIPT_UNAVAILABLE`

**Postconditions**:

- _The receipt is displayed._

**Errors**:

- `RECEIPT_UNAVAILABLE`: _The receipt is unavailable_ -> _A clear error is shown_, _Payment history is unchanged_.

**Acceptance checks**:

- `AC-01`: _Given a completed payment with a receipt, when the citizen opens it, then the receipt is displayed._ - Evidence: _TBD_

**Tracking events**:

- _N/A — none supplied_

**Relevant links**:

- Sequence diagram: _TBD_
- Service Blueprint: _Payment history_
- Figma: _N/A — none supplied_
- Architecture components: _Receipt service_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _N/A — not supplied_
- Validation evidence: _TBD_

## Open questions and propagation

| ID           | Type            | Item                             | Impact / blocker | Owner | Resolution / link |
| ------------ | --------------- | -------------------------------- | ---------------- | ----- | ----------------- |
| `uc-open-01` | _open question_ | _Receipt retention_              | _TBD_            | _TBD_ | _TBD_             |
