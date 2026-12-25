#!/usr/bin/env bash
# Runs the tests with coverage, then the SonarQube scan (macOS, Linux, Git Bash).
# Needs: npm run sonar:up, and SONAR_TOKEN in the environment (see README.md).
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${SONAR_TOKEN:-}" ]]; then
  echo 'SONAR_TOKEN is not set. See "Code quality" in README.md.' >&2
  exit 1
fi
if ! curl -fsS --max-time 10 http://localhost:9000/api/system/status | grep -q '"status":"UP"'; then
  echo 'SonarQube is not ready. Run "npm run sonar:up" and wait a minute or two.' >&2
  exit 1
fi

npm run test:coverage
node scripts/prepare-sonar-coverage.mjs
docker compose -f docker-compose.sonar.yml run --rm sonar-scanner
echo 'Done: http://localhost:9000/dashboard?id=inkwell-notes'
