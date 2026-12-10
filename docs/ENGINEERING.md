# Engineering notes

What the numbers on the site mean, where they come from, and what they are **not**.

## 1. The real bridge

| Quantity | Value | Source |
|---|---|---|
| Envelope | 270 × 54.4 × 44 mm | STL bounding box |
| Triangles / volume | 140 302 / 43 866 mm³ | STL mesh (watertight) |
| Mass, model | 55.71 g at ρ = 1.27 g/cm³ | volume × density |
| Mass, printed | **50.0 g** | weighed; under-extrusion (≈ −10 %) |
| Layout | through Warren truss, 6 panels × 41.667 mm, diagonals 60°, clear height 36 mm | mesh slices |
| Sections | top chord 4.4 × 4.4, bottom 4.4 × 3.6, diagonal ≈ 3.46 × 4.4 mm | mesh slices |
| Effective modulus | E_eff = 0.9 · E_PETG = 1800 MPa | the class video |

## 2. Hand calculation (as in the class video)

Simply supported beam, point load F at midspan:

- Reactions R = F/4 per support pair, e.g. 36.8 N at 15 kg
- Diagonal force N = R / sin 60° = 42.5 N
- Moment M = F·L/4; chord force S = M / h = 128 N
- Chord stress σ = S / A = 6.6 MPa (A = 19.36 mm²)

`src/engineering/truss.ts` solves the same truss by the direct stiffness method, and `engineering.test.ts` checks it against these numbers.

## 3. Provenance labels

| Label on the site | Meaning |
|---|---|
| **from FEA** | taken from the project's CalculiX study or its figures: 15 kg → σ_max 11.2 MPa, δ = 1.35 mm; 500 N → σ_max ≈ 32 MPa; linear buckling P_cr ≈ 600 N; capacity ladder 61 / 49 / 22 / 15 kg (original) and 97 / 63 / 30 / 20 kg (+ top bracing, +3.7 g) |
| **model estimate** | computed by the site from the formulas above |
| **your measurement** | typed into the experiment log on the Results page; stored only in your browser |

There is **no measured destructive-test data** in the project. The site never presents a model value as a measurement.

The stress concentration (FEA peak 32 MPa vs. 22.4 MPa nominal chord stress at 500 N) corresponds to Kt ≈ 1.4; the Euler load of the chord (K = 0.7) is 652 N against 600 N from the FEA.

## 4. Bridge Quest: the simplified model

The game starts from the capacity ladder of the real print and scales it. It is a teaching model, not a design code.

- **Scale.** A city fixes the gap; the bridge is scaled by `s = gap / 0.25 m`. Capacity grows with the cross-section, `× s²`; mass with volume, `× s³` (square–cube law). This is why a bigger bridge carries relatively less of its own weight.
- **Capacity levels.** Stars use the print's ladder: ★ total load ≤ failure, ★★ ≤ safe short-term, ★★★ ≤ safe long-term **and** within budget.
- **Demand.** `(self/2 + dead + crowd + payload + walker) × quake`.
  - crowd = pedestrian density × 70 kg × deck area / 2 × 1.35 when marching
  - quake `= 1 + 2.5·PGA`
  - dead load: e.g. Paris love-lock padlocks, kg per metre
- **Knock-downs.** Wind `1 − 0.55 (v/45)² · (0.45 if braced)`; moisture (wood `1 − 0.6 h`, PA12 `1 − 0.35 h`); heat through the temperature retention of each material.
- **Budget.** cost = mass × price per kg; a run is blocked when it is over budget.
- **Unlocking.** A city opens with ≥ 1 star on the previous one; materials unlock with the first city that needs them.

The rules live in `src/game/sim.ts` and `src/game/cities.ts`; `sim.test.ts` checks the scaling laws, every hazard, that every mission can be won, and that the finale needs a carbon-fibre composite.

City facts shown in the game (Baiterek 105 m, the 2000 Millennium Bridge, the Kemin earthquake of 1911, ~45 t of padlocks on the Pont des Arts, the Golden Gate's 1280 m main span, …) are public facts; check them against your own sources before using them in a report.

## 5. Rendering notes

- The bridge is loaded from `public/models/bridge.glb` with per-vertex member data; deformation applies the truss nodal displacements to the mesh on the CPU.
- 1 scene unit = 10 cm; deflection is exaggerated on screen (the amount is shown in the HUD).
- Heavy components (3D, KaTeX, world map) are lazy-loaded per route.
