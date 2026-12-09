# NXT | AP03 / K18
# Confidential research computation. No participant records or credentials in this source.
# Usage: Rscript analysis/k18-clusters.R INPUT.json OUTPUT.json
# Input is the approved AP01 buildMatrices output (complete unordered population).
# Do not commit the input or output. The website imports validated results in AP06.
suppressPackageStartupMessages(library(igraph))
suppressPackageStartupMessages(library(jsonlite))
SEED <- 20261209L
NULL_NETS <- 1000L

numeric_matrix <- function(x, n, label) {
  if (!is.list(x) || length(x) != n || any(vapply(x, length, integer(1)) != n))
    stop(label, ": incorrect matrix dimensions")
  vals <- lapply(x, function(row) vapply(row, function(v) {
    if (is.null(v)) return(NA_real_)
    if (!is.numeric(v) || length(v) != 1L || !is.finite(v)) stop(label, ": invalid numeric value")
    as.numeric(v)
  }, numeric(1)))
  do.call(rbind, vals)
}
ari <- function(x, y) {
  keep <- !is.na(x) & !is.na(y)
  x <- x[keep]; y <- y[keep]
  if (length(x) < 3L) return(NA_real_)
  tab <- table(x, y)
  pair_count <- function(z) sum(z * (z - 1) / 2)
  total <- choose(length(x), 2)
  a <- pair_count(rowSums(tab)); b <- pair_count(colSums(tab)); ab <- pair_count(tab)
  expected <- a * b / total
  denom <- (a + b) / 2 - expected
  if (abs(denom) < 1e-12) {
    return(if (identical(as.vector(outer(x, x, "==")), as.vector(outer(y, y, "==")))) 1 else NA_real_)
  }
  (ab - expected) / denom
}
read_attribute <- function(attrs, key) {
  vapply(attrs, function(p) {
    value <- p[[key]]
    if (is.null(value) || length(value) != 1L || !is.character(value) || !nzchar(value)) NA_character_ else value
  }, character(1))
}
cluster_result <- function(data, iterations = NULL_NETS) {
  if (length(iterations) != 1L || iterations < 1L || iterations != as.integer(iterations)) stop("Invalid iterations")
  codes <- vapply(data$person_codes, function(x) {
    if (!is.character(x) || length(x) != 1L || !nzchar(x)) stop("Invalid pseudonym")
    x
  }, character(1))
  n <- length(codes)
  if (n < 3L || anyDuplicated(codes)) stop("At least three unique participants are required")
  attrs <- data$attributes
  if (length(attrs) != n || !identical(unname(read_attribute(attrs, "person_code")), unname(codes)))
    stop("Participant order mismatch")
  adj <- numeric_matrix(data$adjacency, n, "adjacency")
  freq <- numeric_matrix(data$frequency, n, "frequency")
  if (!isTRUE(all.equal(adj, t(adj))) || !isTRUE(all.equal(freq, t(freq)))) stop("Asymmetric matrix")
  if (any(is.na(adj)) || any(!adj %in% c(0, 1)) || any(diag(adj) != 0))
    stop("K18 requires the complete pair population: no excluded pairs")
  if (any(is.na(diag(freq))) || any(diag(freq) != 0)) stop("Invalid B3 diagonal")
  upper <- upper.tri(adj)
  active <- upper & adj == 1
  valid <- active & !is.na(freq)
  if (any(freq[valid] < 1 | freq[valid] > 5) || any(!is.na(freq[upper & adj == 0])))
    stop("Frequency must be 1–5 on active edges, missing on non-edges")
  weighted <- matrix(0, n, n)
  weighted[valid] <- freq[valid]
  weighted <- weighted + t(weighted)
  g <- graph_from_adjacency_matrix(weighted, mode = "undirected", weighted = TRUE, diag = FALSE)
  m <- ecount(g)
  if (m < 1L) stop("No observed weighted edges; modularity is undefined")
  weights <- as.numeric(E(g)$weight)
  baseline_degree <- degree(g)
  set.seed(SEED)
  observed <- cluster_louvain(g, weights = weights, resolution = 1)
  membership_value <- as.integer(membership(observed))
  q <- modularity(observed)
  if (!is.finite(q)) stop("Observed modularity is undefined")
  # Assumption to verify before reporting: preserve the unweighted degree
  # sequence of the B3-valid subgraph, then randomly permute observed weights.
  # This preserves weight distribution, not the strength sequence. Each null
  # graph starts from the same weighted subgraph and uses 20*m attempted swaps.
  q_null <- numeric(iterations)
  swaps <- max(100L, 20L * m)
  for (i in seq_len(iterations)) {
    sim <- rewire(g, with = keeping_degseq(niter = swaps, loops = FALSE))
    if (!is_simple(sim) || !identical(as.numeric(degree(sim)), as.numeric(baseline_degree)))
      stop("Null-model degree or simplicity invariant violated")
    E(sim)$weight <- weights[sample.int(m)]
    q_null[i] <- modularity(cluster_louvain(sim, weights = E(sim)$weight, resolution = 1))
  }
  if (any(!is.finite(q_null))) stop("Undefined simulated modularity")
  # The observed graph includes every selected vertex. Vertices without any
  # observed B3 weights remain isolated. Unknown categories are excluded only
  # for the relevant ARI comparison. Sonstiges uses AP01 discipline_key.
  buildings <- read_attribute(attrs, "building")
  disciplines <- read_attribute(attrs, "discipline_key")
  sizes <- as.integer(table(membership_value))
  list(
    schema_version = "nxt-k18-v1",
    method_version = data$version,
    settings = data$settings,
    model = "weighted undirected Louvain, resolution 1",
    seed = SEED,
    igraph_version = as.character(packageVersion("igraph")),
    r_version = paste(R.version$major, R.version$minor, sep = "."),
    persons = n,
    unweighted_edges = sum(active),
    weighted_edges = m,
    missing_weight_edges = sum(active) - m,
    weighted_isolates = sum(baseline_degree == 0),
    modularity = q,
    null_model = list(iterations = iterations, swaps_attempted_per_graph = swaps,
      degree_sequence_preserved = TRUE, weight_distribution_preserved = TRUE,
      strength_sequence_preserved = FALSE, mean_q = mean(q_null),
      share_at_least_observed = mean(q_null >= q - 1e-12)),
    ari_building = ari(membership_value, buildings),
    ari_discipline = ari(membership_value, disciplines),
    ari_building_n = sum(!is.na(buildings)),
    ari_discipline_n = sum(!is.na(disciplines)),
    cluster_count = length(sizes),
    # Internal outputs are still pseudonymised. No membership assignments
    # until protected result import and small-group display have been reviewed.
    cluster_sizes_at_least_three = as.list(sort(sizes[sizes >= 3], decreasing = TRUE)),
    small_clusters_suppressed = any(sizes < 3),
    confidentiality = "Internal research result only; not anonymous or approved for publication."
  )
}
self_test <- function() {
  codes <- paste0("TEST-", seq_len(6))
  attrs <- lapply(seq_len(6), function(i) list(person_code = codes[i],
    building = if (i <= 3) "A" else "B",
    discipline_key = if (i <= 3) "X" else "Y"))
  adj <- matrix(0, 6, 6); freq <- matrix(NA_real_, 6, 6); diag(freq) <- 0
  for (idx in list(1:3, 4:6)) {
    for (i in idx) for (j in idx) if (i < j) {
      adj[i,j] <- adj[j,i] <- 1
      freq[i,j] <- freq[j,i] <- 4
    }
  }
  adj[3,4] <- adj[4,3] <- 1  # missing B3 stays out of weighted graph
  freq[3,4] <- freq[4,3] <- NA_real_
  as_rows <- function(x) lapply(seq_len(nrow(x)), function(i) lapply(x[i,], function(v) if (is.na(v)) NULL else v))
  data <- list(person_codes = as.list(codes), attributes = attrs,
    adjacency = as_rows(adj), frequency = as_rows(freq),
    settings = list(rule = "or", weight = "mean"), version = "ap01-v1")
  x <- cluster_result(data, 10L)
  y <- cluster_result(data, 10L)
  stopifnot(x$persons == 6L, x$unweighted_edges == 7L, x$weighted_edges == 6L,
    x$missing_weight_edges == 1L, x$cluster_count == 2L,
    abs(x$modularity - .5) < 1e-10,
    abs(x$ari_building - 1) < 1e-10, abs(x$ari_discipline - 1) < 1e-10,
    identical(x, y), x$null_model$iterations == 10L,
    x$null_model$share_at_least_observed >= 0, x$null_model$share_at_least_observed <= 1)
  cat("K18 synthetic R test passed: weighted Louvain, ARI, missing weights, degree-preserving null graphs and reproducibility.\n")
}
args <- commandArgs(trailingOnly = TRUE)
if (identical(args, "--self-test")) {
  self_test()
} else {
  if (length(args) != 2L) stop("Usage: Rscript analysis/k18-clusters.R INPUT.json OUTPUT.json")
  if (file.exists(args[2])) stop("Output already exists; choose a new protected destination")
  data <- fromJSON(args[1], simplifyVector = FALSE)
  result <- cluster_result(data)
  result$input_sha256 <- digest::digest(args[1], file = TRUE, algo = "sha256", serialize = FALSE)
  write_json(result, args[2], auto_unbox = TRUE, na = "null", digits = 12, pretty = TRUE)
}
