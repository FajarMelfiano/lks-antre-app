#!/usr/bin/env bash
# Usage: check-workflow-run.sh <workflow-file>. Latest run on main must be successful. DO NOT MODIFY.
set -uo pipefail
WF="$1"
RES=$(curl -fsSL -H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/${WF}/runs?branch=main&status=completed&per_page=1" 2>/dev/null) \
  || { echo "FAIL: workflow ${WF} has no run yet"; exit 1; }
CONCLUSION=$(echo "$RES" | python3 -c 'import json,sys; r=json.load(sys.stdin)["workflow_runs"]; print(r[0]["conclusion"] if r else "none")')
[ "$CONCLUSION" = "success" ] && echo "PASS: last ${WF} run succeeded" || { echo "FAIL: last ${WF} run: ${CONCLUSION}"; exit 1; }
