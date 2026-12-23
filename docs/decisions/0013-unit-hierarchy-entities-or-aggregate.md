---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-13
---
# Model a unit hierarchy in which any unit is simulated either as entities or as an aggregate

## Context and Problem Statement
A platoon run needs soldiers and vehicles as individual entities. Company and battalion runs in batch cannot afford that. The proposal chose per-soldier and per-vehicle entities at platoon scale and aggregate units at company and above (question 8).

## Decision Drivers
- Platoon runs at entity resolution.
- Company and battalion runs must scale in batch without a rewrite.

## Considered Options
- A unit hierarchy where any unit is simulated either as entities (soldiers, vehicles) or as an aggregate.
- An entity-only model.

## Decision Outcome
Chosen option: "a hierarchy of entity or aggregate units", because a platoon runs at entity resolution, while company and battalion run aggregate below a chosen echelon, without a rewrite.

### Consequences
- Company and battalion scale is not a separate milestone. It is protected by tests from M3 onward: a fixture with an aggregate company must load, render and simulate in every milestone that touches units.

### Confirmation
No check exists at M0. From M3: the aggregate-company fixture loads, renders and simulates in every milestone that touches units.

## Pros and Cons of the Options
### Entity or aggregate hierarchy
- Good, because it serves platoon and larger runs without a rewrite.

### Entity-only model
- Bad, because it does not scale to battalion runs in batch.

## More Information
Source: DR-13 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties.
