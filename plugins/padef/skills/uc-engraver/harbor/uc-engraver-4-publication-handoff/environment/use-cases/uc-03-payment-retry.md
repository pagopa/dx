---
id: UC-03
status: ready
priority: Must
---

# `UC-03`: Retry failed payment

**Linked JTBD**: _JTBD-03 — complete a payment after a temporary failure_

**Primary actor**: _Cittadino pagatore_

**Secondary actors**: _Payment service_

**Source artifact**: _Payment retry scenario — Harbor fixture_

**Service Blueprint step**: _Retry after a temporary failure_

**Domain entities**: _Payment, Payment attempt_

**Trigger**: _The citizen selects Retry after a payment attempt fails because of a temporary network interruption._

**Preconditions**:

- _The citizen is authenticated._
- _The failed payment is marked as retryable._

**Main flow**:

1. _The citizen selects Retry for the failed payment._
2. _The client sends a retry request for the same payment._
3. _The Payment service creates a new payment attempt and returns its status._
4. _The client displays the new attempt's status to the citizen._

**Alternate flows**:

- `A1`: _The citizen cancels before submitting the retry; no new attempt is created._

**Exception flows / edge cases**:

- `E1`: _The failed payment is no longer retryable_ -> Error: `PAYMENT_RETRY_NOT_ALLOWED`

**Postconditions**:

- _A new payment attempt is associated with the same payment and its status is shown to the citizen._

**Errors**:

- `PAYMENT_RETRY_NOT_ALLOWED`: _The failed payment is not eligible for retry_ -> _A retry-unavailable message is shown_, _No new attempt is created and the original payment attempt is unchanged_.

**Acceptance checks**:

- `AC-01`: _Given a failed payment marked as retryable, when the citizen selects Retry, then a new attempt is created for the same payment and its status is displayed._ - Evidence: _Payment retry scenario — Harbor fixture_
- `AC-02`: _Given a failed payment that is not retryable, when the citizen selects Retry, then `PAYMENT_RETRY_NOT_ALLOWED` is returned and no new attempt is created._ - Evidence: _Payment retry scenario — Harbor fixture_

**Tracking events**:

- _N/A — no tracking event is defined in the Harbor fixture_

**Relevant links**:

- Sequence diagram:

  ```mermaid
  sequenceDiagram
    actor Citizen
    participant Client
    participant PaymentService as Payment service
    Citizen->>Client: Selects Retry
    Client->>PaymentService: Retry payment
    PaymentService-->>Client: New attempt status
    Client-->>Citizen: Displays status
  ```

- Service Blueprint: _N/A — no separate blueprint is supplied in the Harbor fixture_
- Figma: _N/A — no design is supplied in the Harbor fixture_
- Architecture components: _Payment service_
- Endpoint / OpenAPI / AsyncAPI / Data Contract: _Payment retry operation — Harbor fixture_
- Validation evidence: _Acceptance checks AC-01 and AC-02_

## Open questions and propagation

_No unresolved behavior-local questions in this fixture._
