# V3 AP08–AP09 | Acceptance protocol
## Technical audit
- V1 remains interview entry with the original export plus the explicitly pseudonymized original structured interview JSON. V2 remains a separate baseline. V3 reads minimized invoker views.
- Supabase comparison independently verified all 630 unordered pairs, with zero deviations in tested edge, B3, distance, same-room/building/floor/discipline, presence and overlap values. All 36 person codes are unique. No duplicate/self-pairs, negative/missing distances, nonzero same-office distances, inconsistent same-floor or AND-without-OR pairs.
- Five V3 views have security_invoker enabled, no anonymous SELECT grant, authenticated SELECT only. Underlying active-membership RLS remains authoritative. This is not a full infrastructure security audit.
- Original records have not been edited. No actual interview records, lookup tables, individual route assignments or export artifacts are committed.
- All new features use deterministic synthetic unit and Chromium regression fixtures. Pages deployment is gated on V1 smoke and V2/V3 browser regressions. Real-account visual/interactive acceptance remains a manual task.
## Open scientific gates (Henner + Geo)
1. Review unresolved C2/C5/C6/C7 route-target associations, building D floor mapping and incomplete questionnaire attributes; distinguish missing from zero.
2. Review complete metric segment graph, office/target assignments, route geometry on the diagram, and provenance. Draft gateway lengths or image coordinates do not constitute a validated path. R3 and the full H01 model remain blocked.
3. Review H02 standard complete-case model cell support before inference. Sensitivity runs are not replacements for the prespecified primary model. R rank, diagnostics, convergence and interpretation require separate approval. H03 is descriptive.
4. Confirm source data and disclosure control; pseudonymized research data are not anonymous. Full-information original interview export with an anonymity guarantee is impossible to certify merely by replacing names. Free text and critical details are withheld/redacted.
5. Confirm interactive browser performance, mobile/desktop fullscreen, keyboard navigation, actual visual readability (including CVD). Run visual/manual user acceptance with approved account and permitted dataset; do not make real data public.
## AP09 release criterion
A successful GitHub Pages deployment means the technical release is available to authorized users; it does not certify data collection, scientific method or anonymity. The full scientific acceptance remains open until the above checks are signed off.
