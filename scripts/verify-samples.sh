#!/usr/bin/env bash
# Fails when a README sample card no longer matches the product. See scripts/verify-samples.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
exec npx --no-install tsx scripts/verify-samples.ts
