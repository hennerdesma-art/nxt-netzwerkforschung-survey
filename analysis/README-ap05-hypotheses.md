# NXT | Socio-Spatial & Hypothesis Analytics (AP05)

## Method and data source
The approved AP01 analysis context is authoritative: one unordered dyad per possible pair; OR rule by default, AND rule and the existing sensitivity modes available. Global person filters define the cohort, dyad filters define eligible pairs, edge filters define counted edges. The local chart metric toggle changes presentation only. All calculations are descriptive.

- R4: fixed full-population quartiles from analytics_v2_distance_classes; display all eligible pairs and split by same_discipline true/false. A null discipline relation is excluded from R4 only, not the general network. Same-discipline values come from the AP01 E2 encoding, not display labels.
- R5: 0 m and fixed tertiles of positive overlaps for the full approved population; no cutpoint recomputation on filtered cohorts. The AP04 draft gateway model must never be treated as physical segment overlap. R5 requires complete official AP01 path_overlap_m and path_overlap_class fields and a matching path_overlap_model_version on every dyad, linked to a reviewed complete atomic routing model. Current AP01 overlap values are null and the provenance column is not yet available. Future scientific activation must provide it and separately verify graph and assignments, compare D09 class boundaries and update the protected AP01 data contract. No activation or database change in AP05.
- R4/R5 rate: counted edges divided by all eligible dyads of that group. Mean B3: only counted edges with a valid B3 on the active mean/max rule. Missing B3 is not zero. True zero edges yield a 0% exchange rate if the group is sufficiently supported; no B3 mean.
- R6: denominator is counted edges with valid B4 S, G or B in each distance/overlap class. Numerator is S or B. G is planned-only, not all planned-inclusive contacts. Missing B4 is excluded; B4 filters alter the conditional composition and trigger an explicit warning. This is not a model of exchange formation.
- Presence: exploratory association of common reported weekly presence days with exchange; null is unknown, not zero. E10 correlation check with validated overlap remains a modeling task.
- K11: counts of people by displayed building and discipline for the selected cohort, no marginal totals.

## Hypotheses
H01: R3/R5 and K7 descriptive; effect of overlap at fixed walking distance modeled in AP06. B3 is descriptive only.
H02: R4 and K11, plus a descriptive same/different building split by same/different discipline. Additional unadjusted descriptive contrast: (within − between buildings, cross-discipline) − (within − between buildings, same-discipline), shown in percentage points only if all four rates are reportable. This is NOT a statistical interaction estimate. ERGM/MRQAP interactions and adjusted marginal effects remain AP06.
H03: R6 only, descriptive; no p-values or automatic hypothesis acceptance/rejection. R6 describes existing contacts, not the probability of creating them.

## Privacy and validation
D02 is provisional internal minimum cell and person-support size 3, with small complementary counts suppressed. Additional B3 and B4 count coverage gates can be stricter than AP01. These are not public release/anonymization guarantees. No participant records or exports in repository. V1 and existing AP01/AP04 data are unchanged. No model result or causal claim generated. Synthetic smoke tests reconcile displayed rates with AP01, test zero and missing values, complement suppression and version gating. Chromium tests verify global filters, display metric, both routes, hypothesis state, mobile layout and prior regression checks.
