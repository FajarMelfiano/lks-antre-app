#!/usr/bin/env bash
# Verifies that <service>/src was not modified. DO NOT MODIFY.
set -uo pipefail
if sha256sum --quiet -c .github/classroom/src.sha256; then echo "PASS: source code untouched"; else echo "FAIL: files inside */src were modified"; exit 1; fi
