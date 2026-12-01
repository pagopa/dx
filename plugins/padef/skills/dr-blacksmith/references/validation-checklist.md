# DR/SRS validation checklist

Apply this checklist before changing `metadata.status`. The Definition of Ready
in [`dr-srs-model.md`](./dr-srs-model.md) is the single normative source for the
review and backlog gates; this checklist is the operational form of the
structural and traceability requirements around them. Where a check restates a
criterion, the model wins.

## Structure and traceability

- [ ] The document follows `templates/design-review.md` and its section labels.
- [ ] Every stable section and field ID is present and unchanged.
- [ ] `metadata.canonical-outcome-id` is present and stable.
- [ ] DR/SRS content uses its canonical namespaces (`NFR-XX`, `JTBD-XX`,
      `RFC-XX`, `CR-YYYY-NNN`, and `ADR-XXXX` where applicable).
- [ ] Confirmed statements cite or name their source.
- [ ] Confirmed facts, proposed design, assumptions, open questions, and
      decisions are separated.
- [ ] Relevant conditional sections are populated or use
      `N/A — <confirmed reason>`.
- [ ] Every material gap carries an owner.
- [ ] Duplicate or unresolvable identifiers become a
      `possible-duplicate`/gap and wait for a human decision before any write.

## Design and contracts

- [ ] Context, outcome, scope, non-goals, constraints, and ownership are clear
      enough for the requested lifecycle state.
- [ ] The `Domain model and glossary` section describes the solution entities,
      relations, states, invariants, and shared terms by name, without
      identifiers, or records `N/A — <confirmed reason>`.
- [ ] The solution design includes the technology profile as high-level,
      Technology-Radar-informed choices (CSP, language, runtime, managed cloud
      services, architecture style, contract format), with the Radar outcome or
      an explicit gap, and without day-to-day development tooling.
- [ ] The deployment view shows the real cloud services and the trust
      boundaries, with no IaC, pipeline, or SKU-level detail; the repository is
      recorded as a link.
- [ ] Solution boundaries, components, dependencies, and deployment assumptions
      are internally consistent.
- [ ] Relevant non-functional requirements and compliance concerns have targets,
      evidence, owners, or explicit gaps.
- [ ] Relevant APIs, events, data contracts, integrations, and audit behavior are
      linked or explicitly unresolved.
- [ ] Accepted RFC decisions are reflected in the DR/SRS for the impacted slices
      before they guide implementation.

## Standalone behavior-specification boundary

- [ ] The DR/SRS contains no Use Case catalog, `UC-XX` IDs, or links to
      standalone Use Case documents, including the retired
      `<!-- id: use-case-index -->` section.
- [ ] Behavior-specific flows and acceptance checks remain in their source
      specifications; the DR/SRS records only initiative-level requirements.
- [ ] DR/SRS review readiness is independent of the backlog status of any
      standalone behavior specification.

## Lifecycle and change propagation

- [ ] Pre-baseline missing, ambiguous, or contradictory content is recorded as a
      gap or open question, not a Change Request.
- [ ] Post-baseline material changes to behavior, scope, or contracts are
      recorded as a Change Request with propagation to the affected contracts,
      downstream specifications, tests, and backlog. Detail added inside the
      agreed scope is a normal update, not a Change Request.

## Delivery readiness

- [ ] The DR/SRS review gate is assessed using evidence rather than prose.
- [ ] Readiness of standalone behavior specifications is assessed separately;
      it does not change the DR/SRS review status.
- [ ] A DR/SRS status promotion (`draft` → `review`/`baseline`) is proposed by
      the skill with evidence and confirmed by a human reviewer, never applied
      autonomously.
- [ ] Material unresolved blockers are visible with an owner and expected
      resolution; non-blocking gaps are marked as partial readiness.

## Finalization

- [ ] Unresolved template placeholders have been replaced with confirmed
      information, explicit assumptions, open questions, or justified N/A values.
- [ ] Stable English IDs and machine-facing values are preserved.
