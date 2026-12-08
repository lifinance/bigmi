#!/usr/bin/env bash
set -euo pipefail

# Run from a package directory. Renders that package's import cycles to graph.svg (needs jq and Graphviz `dot`).
# Fallow exits 1 for the cycles that this graph must render. Propagate analyzer errors.
root="$(cd ../.. && pwd)"
pkg="${PWD#"$root"/}"
{ fallow architecture "$pkg/src" --root "$root" --cycles --format json || test "$?" -eq 1; } |
  jq -er '"strict digraph cycles {", ((.circular_dependencies[], .re_export_cycles[]) | .files | (. + [.[0]]) | map(@json) | join(" -> ") + ";"), "}"' |
  dot -Tsvg -o graph.svg
