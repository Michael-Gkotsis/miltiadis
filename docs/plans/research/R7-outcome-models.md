# R7 Outcome models for the M10 slots: published model families

Written 10 December 2026 for the M10 plan (`M10-adjudication-machinery.md`). Michael has no outcome models of his own and asked what openly published options exist to fill the slots.

**Scope and limits of this file.** This is a survey of model *families* from open operations research and wargaming literature: what each is, where it is published, its licence, and how its structure maps onto the M10 slot interface (sections 3.2 to 4.4 of the M10 plan). It contains **no parameter values**: no hit or kill probabilities, rates, suppression thresholds or capability figures for any real weapon, unit or system. Those are Michael's content under the project rules, and in practice they come from controlled national or allied sources, not the open web. Where this file gives a formula, it is the textbook structure with symbolic parameters only. Nothing here is a validated model; any family chosen still needs Michael's decision (it is a "new model assumption") and his own values and test vectors.

Evidence labels as in the plans: **[F]** checked against the source on 10 Dec 2026, **[K]** from general OR literature knowledge, not re-checked today, **[U]** unverified.

---

## 1. Summary

| # | Family | Echelon fit | M10 weight kind | Open source and licence | Recommendation |
|---|---|---|---|---|---|
| A | Entity-level stochastic attrition (Markov "stochastic Lanchester", Bonder–Farrell / Taylor attrition-rate structure) | Platoon to company, per pair | `rate` | Journal papers and NPS/DTIC reports; equations are not copyrightable, cite them [F] | **Primary candidate** for engagement slots |
| B | Discrete outcome tables (combat results tables, CRT) with modifiers | Any; the usual umpire tool | `chance` | Wargaming handbooks (UK MOD, OGL v3.0) and literature [F] | **Primary candidate** for slots with several outcomes and for umpire use |
| C | Suppression state models (accumulate, threshold, decay) | Section to platoon | counters + `chance`, periodic decay | DSTO MODSIM 2013 paper (open) [F] | Good fit for a suppression slot |
| D | Deterministic aggregate Lanchester (square, linear, mixed, heterogeneous) | Company and up, aggregated | Not a per-request module; a cross-check | Kress 2020, CC BY 3.0 [F]; Lanchester 1916 [K] | Use in M13 analytics as a sanity check, not as an adjudicator |
| E | Dupuy QJM / TNDM | Division to battalion, aggregate | Not a fit | Copyrighted books; TNDM is a commercial product [F] | Do not build; cite only |
| F | Free and matrix adjudication (argument-based rulings) | Any | `manual` mode | UK MOD wargaming handbooks, OGL v3.0 [F] | Already supported by M10's manual resolver; document as a procedure |
| G | Historical calibration data (CAA CDB90) | Battle level, aggregate | Data, not a model | Public domain original; tidy version ODC-BY [F] | Optional sanity data for D, not for platoon calibration |

---

## 2. Families in detail

### A. Entity-level stochastic attrition (rate processes)

**What it is.** Each shooter–target pair is treated as a continuous-time process: while the pair is exposed, an event (for example "target hit" or "target out of action") occurs at some rate. Summed over many entities this converges to the Lanchester differential equations; at platoon size, with small numbers, the stochastic per-pair form is the appropriate one because deterministic Lanchester behaves poorly with few participants [K].

**Published structure of the rate.** Bonder (1967, 1970) and Barfoot (1969) derived the Lanchester attrition-rate coefficient from the weapon-system engagement cycle; Taylor and Neta (2001) give the explicit form for Bonder and Farrell's engagement policy [F]. The structure, with symbolic parameters only:

- line of sight alternates between visible and hidden, with steady-state probability `P_LOS = η / (η + μ)`;
- acquisition at rate `λ_i`, proportional to `P_LOS` and the number of available targets of type i;
- the attrition-rate coefficient is **expected kills per engagement cycle divided by expected cycle length** (Taylor's principle), built from acquisition time, time to effect given acquisition, and which target type is engaged next [F].

The authors verified their analytic results against Monte Carlo simulation of the cycle [F].

**Fit to M10.** This is the closest match to the M10 contract:
- `weightKind: 'rate'`, exactly two outcomes (no event / event), rate in micro-events per second, exposure from `geom.visible-ms`. That is what `placeholder.rate-echo` already exercises.
- The M8 visibility service already models the "visible / hidden" alternation, so `η` and `μ` need not live in the module. The module only needs the rate given exposure, which removes double counting.
- Inputs it would declare: `geom.range`, `geom.exposed`, `geom.concealment`, `state.posture`, `state.moving` (actor and subject), `type.class`, `cond.light`. All exist in the provider catalogue (M10 section 4.2).
- Parameters: one table keyed by (actor type class, subject type class) with rate columns per range band, plus multiplier columns for posture, movement, concealment and light. Every cell is Michael's value; the shipped table stays `placeholder`.
- Effects: `counter.add` on a damage or strength counter, or `flag.set` with the `no-move` / `absent` hooks; a `follow-up` into a damage-level slot (family B) if outcomes need more than two levels.
- Determinism: the `ENG-RATE-V1` conversion already turns rate × exposure into a threshold on the selection word, so a log reader can re-derive the result without module code.

**Declared properties it can promise** (for the contract kit): `bounds` (rate ≥ 0), `monotone-in` (non-increasing in range; non-increasing in concealment class), `zero-when` (`geom.exposed = 0`).

**Sources.** Bonder, "The Lanchester Attrition-Rate Coefficient", *Operations Research* 15 (1967); Bonder, "The Mean Lanchester Attrition Rate", *OR* 18 (1970); Barfoot, *OR* 17 (1969) [F, as cited by Taylor and Neta]. Taylor and Neta, *Explicit Analytical Expression for a Lanchester Attrition-Rate Coefficient for Bonder and Farrell's m-Period Target-Engagement Policy*, NPS working paper, 2001: https://faculty.nps.edu/bneta/papers/LanchesterAttrition-RateCoefficientTaylor&Neta.pdf [F]. Related DTIC reports on COMAN/ATCAL calibration: https://calhoun.nps.edu/entities/publication/7efa9063-ef58-43d2-a8f0-3ad1fe55bdb0 [F, not read in full]. Stochastic duel theory (Williams and Ancker, 1960s onward) is the classic per-pair literature [K].

**Licence.** Mathematical methods are not copyrightable; implement from the paper and cite it. US government works on DTIC marked "approved for public release" are generally public domain, but check each document's distribution statement [K].

### B. Discrete outcome tables (CRT) with modifiers

**What it is.** A table maps an input situation (for example a force ratio band, or a single shooter–target context) to a probability distribution over a small set of named outcomes, adjusted by modifiers (cover, posture, visibility, surprise). It is the traditional manual-wargame and umpire tool and is transparent to the people reading it [K].

**Fit to M10.** Direct:
- `weightKind: 'chance'`, up to 8 outcome codes per slot, weights in units of 2^−32 summing to 2^32. Each outcome carries its own effect list (counter changes, flags, notes).
- `placeholder.table-echo` already reads weights per `<slot>.<code>` from a table; a CRT module is table-echo plus a row selector and modifier columns. That keeps the module trivial and the content entirely in Michael's tables, which also suits the "every assumption visible and editable" rule.
- The panel can show the full table row and the selection word, so an umpire can accept, choose or override (M10 section 4.5).

**Sources.** UK MOD, *Wargaming Handbook* (Development, Concepts and Doctrine Centre, 2017), published under the Open Government Licence v3.0: https://www.gov.uk/government/publications/defence-wargaming-handbook [F for licence; the handbook PDF was not read in detail today]. Also the newer *Defence Wargaming Handbook* material from the same publisher [U]. General literature: Perla, *The Art of Wargaming* (1990) [K, copyrighted book; cite, do not copy tables].

**Licence note.** The *structure* of a CRT is free to use. Specific tables in commercial or hobby games are copyrighted expression: do not copy any. Michael's tables are his own content.

### C. Suppression state models

**What it is.** A per-entity suppression level that rises with incoming fire near the entity, triggers a suppressed state past a threshold, and decays over time without fire. The DSTO paper below describes this structure (modelled on the CAEn wargaming tool): increments per near-miss, a threshold above which the chance of becoming suppressed grows, reduced increments when in cover or prone, constant decay, and recovery below a lower threshold [F]. The paper states its parameters are model assumptions without an empirical source, and that validation was limited to one subject-matter expert's judgement [F]. That is an honest description of the state of the open art.

**Fit to M10.**
- A counter `suppression` (capacity and initial from `adj-counters`, `clamp` underflow).
- Slot `…suppress` triggered as a `follow-up` from engagement outcomes: `counter.add` on the subject; the module reads `state.posture` and `geom.concealment` to scale the increment.
- A `periodic` slot for decay (`counter.add` with negative delta, `everyMs` from the table).
- A `chance` slot that reads `state.counter:suppression` and sets a flag with the `no-move` hook (and optionally `no-observe`) on the suppressed outcome; a recovery outcome clears it.
- No engine change is needed; every piece is in the existing op set. One possible gap: there is no provider for "fire received this tick" by itself; the follow-up chain carries it instead. Worth checking when the slot list is written [U].

**Source.** Millikan, Wong and Grieger, "Suppression of Dismounted Soldiers: Towards Improving Dynamic Threat Assessment in Closed Loop Combat Simulations", MODSIM 2013, DSTO Land Operations Division: https://www.mssanz.org.au/modsim2013/D1/millikan.pdf [F]. Older US work on suppression exists on DTIC (for example https://apps.dtic.mil/sti/tr/pdf/ADA081134.pdf) [not read today].

### D. Deterministic aggregate Lanchester models

**What it is.** Differential equations for force strengths: square law (aimed fire), linear law (area fire or one-on-one), mixed (Deitchman), heterogeneous forces with fire allocation, and models with a target-information parameter [F, Kress 2020]. Fitted in the literature to battles such as Kursk and the Ardennes [F, as cited].

**Fit to M10.** Poor as an adjudicator: M10 resolves discrete requests between entities, and aggregate equations at platoon size lose the small-number randomness. Good as an **independent cross-check** in M13 batch analytics: compare mean strength curves from many runs against the ODE solution with the same effective rates, and flag runs that diverge. That is analysis, not a prediction, and fits the project's rule that outcomes are never presented as predictions.

**Sources.** Kress, "Lanchester Models for Irregular Warfare", *Mathematics* 8(5):737, 2020, CC BY 3.0: https://mdpi.com/2227-7390/8/5/737 [F]. Lanchester, *Aircraft in Warfare* (1916) [K; public domain by age]. Heterogeneous fits: https://arxiv.org/abs/1903.06666 [F, title only].

### E. Dupuy QJM / TNDM

Described in Dupuy's books (*Numbers, Predictions and War*, 1977; *Attrition*, 1990; *If War Comes*, 1991), mostly out of print; the computerised TNDM is sold commercially by The Dupuy Institute, with no public licence terms [F]: https://dupuyinstitute.org/2025/02/18/books-that-describe-the-qjm-and-tndm/. It is an aggregate model aimed at large formations [K]. **Not recommended**: wrong echelon, copyrighted and commercial, and re-implementing it from the books would sit in a legal grey area. Cite as context only.

### F. Free and matrix adjudication

Argument-based rulings by an umpire or white cell, documented in the UK MOD wargaming handbooks (OGL v3.0) [F for the publisher and licence]. M10 already implements this as the manual resolver with required author and reason for `choose` and `override`. What is missing is not software but a short written procedure for umpires; that belongs in the M14 tactics library or user guide.

### G. Historical calibration data: CAA CDB90

The US Army Concepts Analysis Agency's Database of Battles (1990 version), over 600 battles from 1600 to 1973: strengths, losses, duration, posture, weather, frontage, outcome [F]. Original data public domain; the tidy version at https://github.com/jrnold/CDB90 is code BSD-3, data ODC-BY [F]. Battle level only, so useful for sanity-checking family D in analytics, **not** for calibrating platoon-level rates.

---

## 3. What I could not cover, and why

- **Parameter values for any family.** Not researched and not given. Hit, kill, suppression and attrition values for real weapons and units are Michael's content under the project rules, and reliable values sit in controlled national or allied sources, not open literature. The modules stay `placeholder` until he supplies them.
- **Detailed weapon-effects methods** (probability-of-hit error budgets, damage functions, vulnerability models). Deliberately left out: beyond the general fact that they exist, this file stays at the level of aggregate attrition and adjudication structure.
- **Government simulation codes** (OneSAF, COMBATXXI, JANUS, CAEn, MANA, Pythagoras). Their model documentation is mostly limited-distribution or not openly licensed [K/U]; MANA and Pythagoras are agent-based research tools whose availability is by arrangement [U]. None can be reused here; their published papers are useful as reading only.
- **Validation.** None of the open sources gives validation at platoon level. Kress notes stochastic models are less developed [F]; the DSTO suppression paper says its validation was limited [F]. Any model Michael adopts needs his own validation evidence through M10's test vectors and validation log.

## 4. Suggested next step

1. Michael picks which families to adopt (proposed: A for engagement slots, B for multi-outcome and umpire slots, C for suppression, D as an M13 cross-check).
2. From that choice, write the owner slot list (`models/owner/slot-list.json`) and the table templates with every cell `placeholder`.
3. Michael supplies values and test vectors when he has them; until then runs stay labelled "fictional placeholder, not a model".

## 5. Decision

**10 December 2026, Michael:** adopt families A (per-pair attrition rates for engagement slots), B (outcome tables with modifiers for multi-outcome and umpire slots) and C (suppression counter model). D stays an M13 cross-check only; E is rejected. All parameter values remain placeholders until Michael supplies them. The owner slot list and placeholder table templates are written when M10 starts, following milestone order.
