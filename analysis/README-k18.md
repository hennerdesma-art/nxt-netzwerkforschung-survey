# NXT | Social Network Analytics (AP03)

- Source: `js/analytics-v2-social.js`, independent from V1.
- Graph and matrix use the active AP01 unordered pairs and weight rule. Local display filters do not change statistics. Pair filters mark excluded cells, not 0. Unknown B3 is retained in the binary graph.
- K16 and K17 are displayed only as distributions. Minimum reporting cell remains provisionally 3; this is not anonymous publication.
- K9 is the AP01 nominal Newman coefficient. The displayed symmetric mixing table counts each unordered category pair once; do not sum both mirrored cells. The aggregated Sonstiges diagonal is not used as same-discipline in the coefficient.
- K10 uses the fixed AP01 seed and 1,000 permutations. The graph and node order are reproducible; 3D coordinates are exploratory layout coordinates, not geography.

## K18: R result preparation

`analysis/k18-clusters.R` requires R, igraph and jsonlite. Run `Rscript analysis/k18-clusters.R --self-test` on synthetic input. Real input is the complete AP01 buildMatrices JSON (protected export not yet released). Run `Rscript analysis/k18-clusters.R INPUT.json OUTPUT.json` only within the approved research environment. Never commit input/output or individual results. The script outputs aggregate statistics, not membership assignments. AP06 will implement the validated result import. AP07 governs real-data export.

The null model preserves the degree sequence of the graph with observed B3 weights, uses 20 times edge count (at least 100) attempted edge swaps per simulation, and randomly permutes observed weights over the rewired edges. It does NOT preserve the weighted strength sequence. This implementation choice must be validated before reporting K18 in the paper. Seed 20261209; 1,000 simulations; record R and igraph versions. No observed data are embedded in this repository. K19 remains pending the directed/undirected brokerage method decision.
