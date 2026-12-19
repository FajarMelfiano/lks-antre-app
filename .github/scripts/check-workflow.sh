#!/usr/bin/env bash
# Usage: check-workflow.sh <workflow-file> <service-dir>
# Static checks of a service deployment workflow. DO NOT MODIFY.
set -uo pipefail
WF=".github/workflows/$1"; SVC="$2"; fail=0
pass() { echo "PASS: $*"; }
bad()  { echo "FAIL: $*"; fail=1; }

[ -f "$WF" ] || { echo "FAIL: $WF not found"; exit 1; }
grep -q "TODO" "$WF" && bad "unresolved TODO in $WF" || pass "no TODO left"
grep -Eq "branches:.*main|- main" "$WF" && pass "triggered on main" || bad "push trigger on main missing"
grep -Eq "[\"']?${SVC}/\*\*[\"']?" "$WF" && pass "path filter ${SVC}/**" || bad "path filter ${SVC}/** missing"
grep -q "lks-antre-${SVC}" "$WF" && pass "ECR/ECS names use lks-antre-${SVC}" || bad "lks-antre-${SVC} not referenced"
grep -q "lks-antre-cluster" "$WF" && pass "cluster lks-antre-cluster" || bad "cluster lks-antre-cluster not referenced"
grep -q "aws-session-token" "$WF" && pass "session token configured" || bad "aws-session-token missing"
grep -q 'github.sha' "$WF" && pass "image tagged with commit SHA" || bad "commit SHA tag missing"
grep -Eq ':latest|latest"' "$WF" && pass "latest tag pushed" || bad "latest tag missing"
grep -q "wait-for-service-stability: true" "$WF" && pass "waits for service stability" || bad "wait-for-service-stability: true missing"
exit $fail
