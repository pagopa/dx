---
id: UC-01
status: ready
priority: Must
---

# `UC-01`: Select a saved card

**Linked JTBD**: _JTBD-01_

**Primary actor**: _Cittadino pagatore_

**Secondary actors**: _Payment service_

**Source artifact**: _Saved payment PRD_

**Service Blueprint step**: _Checkout_

**Domain entities**: _Payment, Saved card_

**Trigger**: _The citizen selects a saved card during checkout._

**Preconditions**:

- _The citizen is authenticated and has a tokenized saved card._

**Main flow**:

1. _The citizen selects a saved card._
2. _The payment service authorizes the payment._

**Alternate flows**:

- `A1`: _N/A — none supplied_

**Exception flows / edge cases**:

- `E1`: _Authorization is declined_ -> Error: `PAYMENT_DECLINED`

**Postconditions**:

- _The payment result is available._

**Errors**:

- `PAYMENT_DECLINED`: _Authorization is declined_ -> _The payment is not completed_, _The saved-card token is unchanged_.

**Acceptance checks**:

- `AC-01`: _Given a valid saved card, when the citizen submits payment, then the payment service returns an authorization result._ - Evidence: _TBD_

**Tracking events**:

- _N/A — none supplied_

**Relevant links**:

- Sequence diagram: _TBD_
- Service Blueprint: _Checkout_
- Figma: _N/A — none supplied_
- Architecture components: _Payment service_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _N/A — not supplied_
- Validation evidence: _TBD_

## Open questions and propagation

| ID           | Type            | Item                            | Impact / blocker | Owner | Resolution / link |
| ------------ | --------------- | ------------------------------- | ---------------- | ----- | ----------------- |
| `uc-open-01` | _open question_ | _Decline reason presentation_  | _TBD_            | _TBD_ | _TBD_             |
