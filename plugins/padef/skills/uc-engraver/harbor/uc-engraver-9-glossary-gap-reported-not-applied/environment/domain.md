# Payments platform

## Architecture

The wallet is served by a Wallet API component backed by a card vault.

## Domain model and glossary

Entities:

- **Citizen**: a person who pays public-administration fees.
- **SavedCard**: a payment card a Citizen has stored for reuse. States: active.
- **Payment**: a fee payment made by a Citizen, optionally with a SavedCard.

Invariant: a SavedCard belongs to exactly one Citizen.

## Contracts

- `DELETE /wallet/cards/{id}`: removes a stored card.
