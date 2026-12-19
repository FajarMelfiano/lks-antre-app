#!/usr/bin/env bash
# Credentials must live in GitHub Secrets, never in files. DO NOT MODIFY.
set -uo pipefail
if grep -RInE "(AKIA|ASIA)[A-Z0-9]{16}|aws_secret_access_key\s*=|IQoJb3JpZ2lu" --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=scripts . ; then
  echo "FAIL: AWS credentials found in repository files"; exit 1
fi
for f in .github/workflows/deploy-*.yml; do
  [ -f "$f" ] || continue
  grep -q 'secrets.AWS_SECRET_ACCESS_KEY' "$f" || { echo "FAIL: $f does not read credentials from secrets"; exit 1; }
done
echo "PASS: no hardcoded credentials"
