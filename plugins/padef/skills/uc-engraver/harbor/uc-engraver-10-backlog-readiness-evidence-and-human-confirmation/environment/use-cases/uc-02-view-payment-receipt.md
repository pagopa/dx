---
id: UC-02
status: draft
priority: Must
---

# `UC-02`: View a payment receipt

**Linked JTBD**: _JTBD-02_

**Primary actor**: _Cittadino pagatore_

**Secondary actors**: _Payment service_

**Source artifact**: _Payment receipts PRD (https://example.org/prds/payment-receipts)_

**Service Blueprint step**: _Payment history_

**Domain entities**: _Payment, Payment receipt_

**Trigger**: _The citizen opens a completed payment from payment history._

**Preconditions**:

- _The citizen is authenticated and the payment is complete._

**Main flow**:

1. _The citizen selects a completed payment._
2. _The payment service retrieves the receipt using the payment ID._
3. _The system displays the receipt to the citizen._

**Alternate flows**:

- `A1`: _N/A — none supplied_

**Exception flows / edge cases**:

- `E1`: _N/A — the supplied sources confirm no failure behavior_

**Postconditions**:

- _The citizen can view the receipt for the selected payment._

**Errors**:

- _N/A — the supplied sources confirm no failure behavior_

**Acceptance checks**:

- `AC-01`: _Given an authenticated citizen with a completed payment, when they open that payment, then the system displays its receipt._ - Evidence: _Payment receipts PRD_

**Tracking events**:

- _N/A — no tracking event is defined in the supplied sources_

**Relevant links**:

- Sequence diagram: _N/A — not required by the supplied sources_
- Service Blueprint: _Payment history_
- Figma: _N/A — none supplied_
- Architecture components: _Payment service (https://example.org/architecture/payment-service)_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _GET /payments/{paymentId}/receipt (https://example.org/contracts/payments-api)_
- Validation evidence: _Payment receipts PRD_

## Open questions and propagation

_None._
