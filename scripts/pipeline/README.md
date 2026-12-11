# Asset pipeline

Turns the original CAD export into web assets.

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/pipeline/requirements.txt
npm install
npm run assets
```

| Output | Purpose |
|---|---|
| `public/models/bridge.glb` | full-resolution mesh (140 302 triangles, meshopt-compressed, ~0.5 MB) |
| `public/models/bridge-lod.glb` | 30 000-triangle mesh used by the game |
| `public/models/analysis.json` | measured facts: bounds, volume, mass, truss nodes/members, cross-member positions |
| `src/data/blueprint.json` | SVG outlines of three projections and two sections for the drawing page |

Scene convention: `1 unit = 10 cm`, `Y` is up, the span is centred on `x = 0`; `three = (x − 125, z, −y) · 0.01`.

Per-vertex data is baked into `COLOR_0` (RGBA, uint8): `R` nearest member id, `G` second member id,
`B` blend weight, `A` part class (`top_chord`, `bottom_chord`, `diagonal`, `top_beam`, `bottom_beam`, `load_rib`).
