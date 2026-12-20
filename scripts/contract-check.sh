#!/usr/bin/env bash
# Vergleicht packages/contract/openapi.yaml mit der Fassung im Basis-Ref und meldet Breaking Changes.
# Aufruf: bash scripts/contract-check.sh [base-ref]   (Standard: origin/main)
# Braucht Docker (Image tufin/oasdiff). Exit 1 bei Breaking Changes (Schwere ERR).
set -euo pipefail

base_ref="${1:-origin/main}"
spec="packages/contract/openapi.yaml"

if ! git rev-parse --verify --quiet "${base_ref}^{commit}" >/dev/null; then
  echo "✗ Basis-Ref '${base_ref}' nicht gefunden (in der CI: checkout mit fetch-depth: 0)." >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

if ! git show "${base_ref}:${spec}" >"$tmp/openapi.yaml" 2>/dev/null; then
  echo "Vertragsprüfung übersprungen: ${spec} existiert in ${base_ref} noch nicht (neuer Vertrag, nichts zu vergleichen)."
  exit 0
fi

if docker run --rm -v "$tmp:/base:ro" -v "$PWD/packages/contract:/rev:ro" \
  tufin/oasdiff breaking /base/openapi.yaml /rev/openapi.yaml --fail-on ERR --format text; then
  echo "✓ Vertragsprüfung: keine Breaking Changes gegenüber ${base_ref}."
else
  echo "✗ Vertragsprüfung: Breaking Changes gegenüber ${base_ref} (siehe oben). Bewusst gewollt? Dann neue API-Version statt Änderung." >&2
  exit 1
fi
