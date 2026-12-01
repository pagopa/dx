# Backlog readiness

Assess readiness per Use Case. Readiness is evidence-based: prose alone does
not satisfy a criterion. A Use Case is `ready` when:

- it has a stable `UC-XX` ID, a title, a `Must` or `Should` priority, and a
  source artifact;
- it has an observable trigger and a main flow, and every `Must` Use Case has
  at least one binary acceptance check;
- it names the relevant components and contracts from supplied sources, or
  records a justified `N/A`;
- it names the domain entities it touches and defines typed errors with stable
  semantic identifiers for confirmed failure behavior, or records
  `N/A — <confirmed reason>` when the sources confirm no failure behavior
  applies; uncertain or unconfirmed failure handling stays a blocking gap with
  an owner;
- every remaining gap has an owner, and no open question duplicates one in a
  supplied authoritative source.

Declared non-blocking gaps may remain when the criteria are met. A gap that
prevents implementation or slicing keeps that Use Case `draft`; it does not
block other Use Cases. Backlog generation consumes only `ready` Use Cases and
does not require a separate document-review gate.

When assessing readiness, report the evidence for each criterion and identify
any blocking gap. Propose a `draft` to `ready` transition only when every
applicable criterion is supported; leave the status unchanged until a human
confirms the transition.
