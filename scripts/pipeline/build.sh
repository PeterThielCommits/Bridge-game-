#!/usr/bin/env bash
# Rebuilds public/models/*.glb, public/models/analysis.json and src/data/blueprint.json from the STL.
# Requires: python3 -m venv .venv && .venv/bin/pip install -r scripts/pipeline/requirements.txt ; npm install
set -euo pipefail
cd "$(dirname "$0")/../.."
PY="${PYTHON:-.venv/bin/python}"
TMP="$(mktemp -d)"
"$PY" scripts/pipeline/build_assets.py public/downloads/Bridge_truss_55g_PETG.stl "$TMP" src/data/blueprint.json
for f in bridge bridge-lod; do
  npx gltf-transform meshopt "$TMP/$f.raw.glb" "public/models/$f.glb" --level high
done
cp "$TMP/analysis.json" public/models/analysis.json
echo "assets rebuilt (intermediate files in $TMP)"
