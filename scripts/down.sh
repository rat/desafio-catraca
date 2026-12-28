#!/usr/bin/env bash
# Derruba tudo que up.sh (e um gates.sh interrompido) iniciou.
# Os dados ficam no volume; use --apagar-dados para removê-los também.
set -euo pipefail
cd "$(dirname "$0")/.."

project="${COMPOSE_PROJECT_NAME:-catraca}"
if [ "${1:-}" = "--apagar-dados" ]; then
  docker compose -p "$project" down --remove-orphans --volumes
else
  docker compose -p "$project" down --remove-orphans
fi
docker compose -p "${project}-gates" -f compose.gates.yaml down --remove-orphans --volumes
