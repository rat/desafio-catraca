#!/usr/bin/env bash
# Roda os gates (tipos e testes) em ambiente descartável, sem tocar no produto no ar.
set -euo pipefail
cd "$(dirname "$0")/.."

compose() {
  docker compose -p "${COMPOSE_PROJECT_NAME:-catraca}-gates" -f compose.gates.yaml "$@"
}
trap 'compose down --remove-orphans --volumes >/dev/null 2>&1' EXIT

compose build gates
compose run --rm gates
echo "Gates: OK"
