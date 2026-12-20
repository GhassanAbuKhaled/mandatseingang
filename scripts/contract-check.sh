#!/usr/bin/env bash
# Vergleicht packages/contract/openapi.yaml mit der Fassung im Basis-Ref und meldet Breaking Changes.
# Aufruf: bash scripts/contract-check.sh [base-ref]   (Standard: origin/main)
# Braucht Docker (Image tufin/oasdiff, feste Version). Exit 1 bei Breaking Changes (Schwere ERR),
# Exit 2, wenn die Prüfung gar nicht laufen konnte (Docker nicht erreichbar, Image nicht ladbar …).
set -euo pipefail

base_ref="${1:-origin/main}"
spec="packages/contract/openapi.yaml"
# Feste Version statt latest: ein neues oasdiff soll nicht unbemerkt die Prüfung ändern.
oasdiff_image="tufin/oasdiff:v1.46.0"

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

if ! docker info >/dev/null 2>&1; then
  echo "✗ Docker nicht erreichbar: Die Vertragsprüfung braucht Docker. Starten Sie Docker Desktop (oder den Docker-Dienst) und versuchen Sie es erneut." >&2
  exit 2
fi

# oasdiff endet mit 1 bei Breaking Changes; andere Codes (z. B. 125 von docker run) heißen: Prüfung
# lief nicht.
status=0
docker run --rm -v "$tmp:/base:ro" -v "$PWD/packages/contract:/rev:ro" \
  "$oasdiff_image" breaking /base/openapi.yaml /rev/openapi.yaml --fail-on ERR --format text ||
  status=$?

case "$status" in
  0)
    echo "✓ Vertragsprüfung: keine Breaking Changes gegenüber ${base_ref}."
    ;;
  1)
    echo "✗ Vertragsprüfung: Breaking Changes gegenüber ${base_ref} (siehe oben). Bewusst gewollt? Dann neue API-Version statt Änderung." >&2
    exit 1
    ;;
  *)
    echo "✗ Vertragsprüfung konnte nicht laufen: docker run mit ${oasdiff_image} endete mit Code ${status} (siehe oben)." >&2
    exit 2
    ;;
esac
