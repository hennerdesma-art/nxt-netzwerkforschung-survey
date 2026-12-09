# NXT | Spatial Network Analytics (AP04)

## Source of truth

- AP01 `analytics_v2_persons`, `analytics_v2_pairs`, `analytics_v2_places`, `analytics_v2_presence`, `analytics_v2_distance_classes`.
- R1 currently uses the unchanged imported office-distance matrix (09.12.2026), not a newly surveyed pedestrian network. D09 class boundaries are the existing fixed full-population quartiles.
- R2 same physical floor requires same building. Building D floor mapping remains unresolved pending source verification.
- R7 counts mentions and distinct respondents separately. C8 is descriptive; it is not an E9 destination. C5, C2, C6, C7 are potential destinations; unresolved place labels cannot be assumed to be connected.
- R8 uses reported weekly campus/remote days, not actual observed temporal co-presence.

## Routing

Protected read-only Supabase `analytics_v2_routing_models`, versioned JSON graph. Source-derived gateway reference has 7 nodes and 12 coarse connections and is explicitly draft. The illustration `campus-data.js` contains image coordinates only. Do not infer meters or segment overlaps from those coordinates. Do not use the draft gateway links as physical segments, since routes may overlap and internal doors/paths remain unknown. No research participant data or floor plans are committed.

A future reviewed complete graph must use stable unique node IDs and unique undirected physical segment IDs. Every walkable segment has a positive length in meters; no parallel duplicate endpoint pairs, no overlapping segments. Split paths at every intersection, shared corridor, stair landing and access point. Model must include offices, entrances, vertical links and confirmed C5/C2/C6/C7 destinations. A validated version requires review_note and flags complete/atomic_segments, with every edge atomic. Segment splitting and shortest-path assumptions require domain review, not just syntax validation.

`router(model)`: Dijkstra using integer micrometers for deterministic comparisons, not a precision claim. Equal total length: choose lexicographically smallest serialized stable node sequence from the lexicographically smaller endpoint, reverse for opposite direction. Unknown/disconnected route returns null. `zoneFor` requires verified office mapping and explicitly complete target list, adds nearest reachable entrance in that building. Every destination must be reachable. Union of segment IDs per zone; intersection sum once per physical segment; overlap scaled per 100 m for modeling. `deriveValidatedRoutes` rejects draft/unverified assignments for scientific computations and only calculates D09 positive tertiles when the complete pair set is available. The caller must pass the full approved cohort. Do not write derived values to AP01 or replace imported distances until a separate reviewed scientific activation. No live R3 results currently computed.

## Remaining work

Obtain/reconcile actual plans and entrance references for buildings 5/16/17/21/D, digitize shared corridor/stair/outdoor links, map all office doors and eligible target mentions, confirm Building D floors, verify route lengths against the imported distance matrix, review source discrepancies, generate versioned scientific overlap values and activate R3/R5/R6 only after review. Keep missing mappings as null. AP07 still governs privacy and exports; minimum cell/group size is provisional. No public/pseudonymised export is enabled here.
