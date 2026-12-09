#!/usr/bin/env bash
# add_dirs is not attached on native Windows runs, so put the synthetic file in the workspace.
set -euo pipefail
cp "$(dirname "$0")/fixtures/packages.txt" ./packages.txt
