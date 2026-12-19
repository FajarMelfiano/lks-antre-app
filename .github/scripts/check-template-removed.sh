#!/usr/bin/env bash
# DO NOT MODIFY.
if [ -f .github/workflows/deploy-template.yml ]; then echo "FAIL: deploy-template.yml still exists"; exit 1; fi
for s in queue-api notifier frontend; do
  [ -f ".github/workflows/deploy-$s.yml" ] || { echo "FAIL: deploy-$s.yml missing"; exit 1; }
done
echo "PASS: template removed and three workflows exist"
