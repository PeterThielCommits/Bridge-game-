#!/usr/bin/env python3
"""
TRUSS·50 asset pipeline
=======================
STL (mm, Z-up)  ->  web GLB (1 unit = 10 cm, Y-up, centred on the span)

For every vertex the pipeline bakes, into COLOR_0 (RGBA, uint8):
    R = id of the nearest truss member (A)
    G = id of the second nearest member (B)
    B = blend weight towards A  (0..255)
    A = part class (see PART_CLASSES)
The browser uses these to paint stress maps, per-part colours and to
displace vertices when the analytic solver deforms the bridge.

Also writes analysis.json (geometry facts) and blueprint.json (SVG outlines).

Usage:  python build_assets.py <input.stl> <out_dir>
"""
import json, sys, struct
from pathlib import Path
import numpy as np
import trimesh

SCALE = 0.01            # mm -> scene units (1 unit = 10 cm)
CX = 125.0              # span centre (x, mm)
PAN = 250.0 / 6.0       # panel length (mm)
ZB_AX, ZT_AX = 1.8, 41.8      # chord centroid lines (mm)
ZB_IN, ZT_IN = 3.6, 39.6      # chord inner faces = diagonal working points (video geometry, h = 36)
SIDE_Y = 22.75          # |y| above this => side truss slab
RHO = 1.27              # g/cm3 PETG
PART_CLASSES = ["top_chord", "bottom_chord", "diagonal", "top_beam", "bottom_beam", "load_rib"]


# ---------------------------------------------------------------- truss members
def build_members():
    b = [(i * PAN, ZB_IN) for i in range(7)]
    t = [(PAN / 2 + k * PAN, ZT_IN) for k in range(6)]
    members = []   # (id, kind, (x1,z1), (x2,z2))
    for i in range(6):
        members.append(("bottom_chord", (b[i][0], ZB_AX), (b[i + 1][0], ZB_AX)))
    for k in range(5):
        members.append(("top_chord", (t[k][0], ZT_AX), (t[k + 1][0], ZT_AX)))
    for k in range(6):
        members.append(("diagonal", b[k], t[k]))
        members.append(("diagonal", t[k], b[k + 1]))
    return b, t, members


def seg_dist(P, a, b):
    """distance from points P (n,2) to segment a-b (2,)"""
    a = np.asarray(a); b = np.asarray(b)
    ab = b - a
    u = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    proj = a + u[:, None] * ab
    return np.hypot(*(P - proj).T)


# ---------------------------------------------------------------- normals
def crease_normals(V, F, angle_deg=34.0):
    """per-corner normals averaged only across faces closer than angle_deg"""
    tri = V[F]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(fn, axis=1)
    fn = fn / np.maximum(area[:, None], 1e-12)
    corners = F.ravel()
    face_of = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(corners, kind="stable")
    sc = corners[order]; sf = face_of[order]
    starts = np.r_[0, np.nonzero(np.diff(sc))[0] + 1, len(sc)]
    cosT = np.cos(np.radians(angle_deg))
    out = np.zeros((len(F), 3, 3))
    pos_in_face = np.tile(np.arange(3), len(F))[order]
    for s, e in zip(starts[:-1], starts[1:]):
        faces = sf[s:e]
        N = fn[faces]; w = area[faces]
        mask = (N @ N.T) > cosT
        agg = (mask * w[None, :]) @ N
        agg /= np.maximum(np.linalg.norm(agg, axis=1, keepdims=True), 1e-12)
        for local, f in enumerate(faces):
            out[f, pos_in_face[s + local]] = agg[local]
    return out  # (nf,3,3)


# ---------------------------------------------------------------- vertex attributes
def vertex_attributes(V_mm, cross_x, rib_x):
    members = build_members()[2]
    n = len(V_mm)
    A = np.zeros(n, np.uint8); B = np.zeros(n, np.uint8)
    W = np.full(n, 255, np.uint8); C = np.zeros(n, np.uint8)
    xz = V_mm[:, [0, 2]]
    side = np.abs(V_mm[:, 1]) >= SIDE_Y
    # distances to every member
    D = np.stack([seg_dist(xz, m[1], m[2]) for m in members], axis=1)   # (n, 23)
    order = np.argsort(D, axis=1)
    i1 = order[:, 0]; i2 = order[:, 1]
    d1 = D[np.arange(n), i1]; d2 = D[np.arange(n), i2]
    wA = np.where(d1 < 0.7 * d2, 1.0, d2 / np.maximum(d1 + d2, 1e-9))
    kinds = np.array([m[0] for m in members])
    cls_of_member = np.array([PART_CLASSES.index(k) for k in kinds], np.uint8)
    A[side] = i1[side]; B[side] = i2[side]; W[side] = (wA[side] * 255).astype(np.uint8)
    C[side] = cls_of_member[i1[side]]
    # cross members: id = 23 + index of x-cluster
    nm = len(members)
    inter = ~side
    cx = np.array(cross_x)
    ci = np.argmin(np.abs(V_mm[:, 0][:, None] - cx[None, :]), axis=1)
    A[inter] = (nm + ci[inter]).astype(np.uint8); B[inter] = A[inter]; W[inter] = 255
    top_zone = V_mm[:, 2] > 25
    for idx in np.nonzero(inter)[0]:
        cl = ci[idx]
        if cx[cl] in rib_x:  C[idx] = 5
        elif top_zone[idx]:  C[idx] = 3
        else:                C[idx] = 4
    return A, B, W, C, nm


def find_cross_clusters(V_mm):
    """x-positions of cross beams (interior vertices), clustered"""
    inter = np.abs(V_mm[:, 1]) < 21.5
    xs = np.sort(V_mm[inter, 0])
    clusters = []
    cur = [xs[0]]
    for x in xs[1:]:
        if x - cur[-1] > 4.0:
            clusters.append(cur); cur = [x]
        else:
            cur.append(x)
    clusters.append(cur)
    out = []
    for c in clusters:
        zsel = V_mm[inter & (V_mm[:, 0] >= min(c)) & (V_mm[:, 0] <= max(c))]
        out.append(dict(x=float(np.mean([min(c), max(c)])), x0=float(min(c)), x1=float(max(c)),
                        zmin=float(zsel[:, 2].min()), zmax=float(zsel[:, 2].max())))
    return out


# ---------------------------------------------------------------- GLB writer
def write_glb(path, pos, nrm, col, idx):
    pos = pos.astype("<f4"); nrm = nrm.astype("<f4"); col = col.astype("<u1"); idx = idx.astype("<u4")
    chunks = [pos.tobytes(), nrm.tobytes(), col.tobytes(), idx.tobytes()]
    offs = []; o = 0
    for c in chunks:
        offs.append(o); o += len(c)
        pad = (-o) % 4; o += pad
    blob = b"".join(c + b"\0" * ((-len(c)) % 4) for c in chunks)
    j = {
        "asset": {"version": "2.0", "generator": "truss50-pipeline"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": "bridge"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2}, "indices": 3, "material": 0}]}],
        "materials": [{"name": "PETG", "pbrMetallicRoughness": {"baseColorFactor": [0.05, 0.05, 0.06, 1], "metallicFactor": 0, "roughnessFactor": 0.5}}],
        "buffers": [{"byteLength": len(blob)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": offs[0], "byteLength": len(chunks[0]), "target": 34962},
            {"buffer": 0, "byteOffset": offs[1], "byteLength": len(chunks[1]), "target": 34962},
            {"buffer": 0, "byteOffset": offs[2], "byteLength": len(chunks[2]), "target": 34962},
            {"buffer": 0, "byteOffset": offs[3], "byteLength": len(chunks[3]), "target": 34963},
        ],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
            {"bufferView": 1, "componentType": 5126, "count": len(nrm), "type": "VEC3"},
            {"bufferView": 2, "componentType": 5121, "normalized": True, "count": len(col), "type": "VEC4"},
            {"bufferView": 3, "componentType": 5125, "count": idx.size, "type": "SCALAR"},
        ],
    }
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)


def export_mesh(mesh, out, cross_x, rib_x):
    V = mesh.vertices.copy(); F = mesh.faces.copy()
    A, B, W, C, _ = vertex_attributes(V, cross_x, rib_x)
    cn = crease_normals(V, F)                         # (nf,3,3) normals per corner
    # unique (vertex, normal) pairs
    key_norm = np.round(cn.reshape(-1, 3) * 64).astype(np.int16)
    key = np.c_[F.reshape(-1), key_norm]
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    vid = uniq[:, 0]
    # transform: (x,y,z)_stl -> three (x-CX, z, -y) * SCALE
    P = V[vid]
    pos = np.c_[(P[:, 0] - CX), P[:, 2], -P[:, 1]] * SCALE
    Nn = uniq[:, 1:].astype(np.float64) / 64.0
    Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
    nrm = np.c_[Nn[:, 0], Nn[:, 2], -Nn[:, 1]]
    col = np.c_[A[vid], B[vid], W[vid], C[vid]]
    idx = inv.reshape(-1).astype(np.uint32)
    write_glb(out, pos, nrm, col, idx)
    return len(pos), len(idx) // 3


# ---------------------------------------------------------------- blueprint
def contour_paths(mesh, axes, px_per_mm=14, simplify=0.06):
    """silhouette of the mesh projected onto plane (axes=(u,v)) as SVG path data (mm, y down)"""
    from PIL import Image, ImageDraw
    from skimage import measure
    from shapely.geometry import Polygon
    V, F = mesh.vertices, mesh.faces
    lo = mesh.bounds[0]; hi = mesh.bounds[1]
    u, v = axes
    Wp = int((hi[u] - lo[u]) * px_per_mm) + 8; Hp = int((hi[v] - lo[v]) * px_per_mm) + 8
    im = Image.new("L", (Wp, Hp), 0); d = ImageDraw.Draw(im)
    for f in F:
        p = V[f]
        d.polygon([((q[u] - lo[u]) * px_per_mm + 4, (hi[v] - q[v]) * px_per_mm + 4) for q in p], fill=255)
    arr = np.asarray(im, dtype=np.uint8) > 127
    arr = np.pad(arr, 1)
    cs = measure.find_contours(arr.astype(float), 0.5)
    polys = []
    for c in cs:
        if len(c) < 8: continue
        pts = np.c_[(c[:, 1] - 1 - 4) / px_per_mm, (c[:, 0] - 1 - 4) / px_per_mm]   # x_mm, y_mm (down)
        poly = Polygon(pts)
        if not poly.is_valid or poly.area < 0.5: poly = poly.buffer(0)
        if poly.area < 0.5: continue
        polys.append(poly.simplify(simplify))
    d_parts = []
    for p in polys:
        for ring in [p.exterior, *p.interiors]:
            cc = np.asarray(ring.coords)
            d_parts.append("M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in cc) + "Z")
    return dict(d=" ".join(d_parts), w=float(hi[u] - lo[u]), h=float(hi[v] - lo[v]), x0=float(lo[u]), y0=float(lo[v]))


def section_paths(mesh, axis, value):
    """planar section (axis normal) as SVG path data, coordinates (mm) in the remaining two axes, y down"""
    n = [0, 0, 0]; n[axis] = 1; o = [0, 0, 0]; o[axis] = value
    s = mesh.section(plane_origin=o, plane_normal=n)
    if s is None: return None
    p2, T = s.to_2D()
    keep = [i for i in range(3) if i != axis]
    parts = []; allp = []
    for poly in p2.polygons_full:
        for ring in [poly.exterior, *poly.interiors]:
            c = np.asarray(ring.coords)
            P3 = trimesh.transform_points(np.c_[c, np.zeros(len(c))], T)[:, keep]
            allp.append(P3)
            parts.append(P3)
    allp = np.vstack(allp)
    lo = allp.min(0); hi = allp.max(0)
    d = " ".join("M" + " L".join(f"{p[0]:.2f},{(hi[1]-p[1]):.2f}" for p in P) + "Z" for P in parts)
    return dict(d=d, w=float(hi[0] - lo[0]), h=float(hi[1] - lo[1]), x0=float(lo[0]), y0=float(lo[1]), axis="xyz"[axis], at=value)


def area_by_z(mesh, step=1.0):
    """cross-section area (mm2) of horizontal slices — used by the print simulation to accumulate mass"""
    out = []
    for z in np.arange(step / 2, mesh.bounds[1][2], step):
        s = mesh.section(plane_origin=[0, 0, z], plane_normal=[0, 0, 1])
        if s is None:
            out.append(0.0); continue
        p2, _ = s.to_2D()
        out.append(float(sum(p.area for p in p2.polygons_full)))
    return out


# ---------------------------------------------------------------- main
def main(stl, out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    mesh = trimesh.load(stl, force="mesh", process=True)
    assert mesh.is_watertight, "STL must be watertight"
    clusters = find_cross_clusters(mesh.vertices)
    cross_x = [c["x"] for c in clusters]
    rib_x = [c["x"] for c in clusters if 8 < c["zmax"] < 30]  # ribs (z up to 12–20 mm); top beams reach 44 mm, end beams 6 mm
    print("cross-member clusters:", [(round(c["x"], 1), round(c["zmin"], 1), round(c["zmax"], 1)) for c in clusters])
    n, t = export_mesh(mesh, out / "bridge.raw.glb", cross_x, rib_x)
    print(f"full: {n} verts, {t} tris")
    lod = mesh.simplify_quadric_decimation(face_count=30000)
    lod.merge_vertices()
    n2, t2 = export_mesh(lod, out / "bridge-lod.raw.glb", cross_x, rib_x)
    print(f"lod: {n2} verts, {t2} tris")
    b, tt, members = build_members()
    analysis = dict(
        source=Path(stl).name,
        units="mm",
        bounds=dict(min=mesh.bounds[0].tolist(), max=mesh.bounds[1].tolist(), extents=mesh.extents.tolist()),
        volume_mm3=float(mesh.volume), area_mm2=float(mesh.area), triangles=int(len(mesh.faces)),
        rho_g_cm3=RHO, mass_model_g=float(mesh.volume / 1000 * RHO), mass_printed_g=50.0,
        centroid=mesh.centroid.tolist(),
        panels=6, panel_mm=PAN, span_mm=250.0, clear_height_mm=ZT_IN - ZB_IN,
        bottom_nodes=[[x, z] for x, z in b], top_nodes=[[x, z] for x, z in tt],
        members=[dict(id=i, kind=m[0], a=list(m[1]), b=list(m[2])) for i, m in enumerate(members)],
        cross_members=clusters,
        part_classes=PART_CLASSES,
        area_by_z_mm=area_by_z(mesh),
        sections_mm=dict(top_chord=[4.4, 4.4], bottom_chord=[4.4, 3.6], diagonal=[3.46, 4.4]),
        scene=dict(scale=SCALE, centre_x_mm=CX, mapping="three=(x-125, z, -y)*0.01"),
    )
    (out / "analysis.json").write_text(json.dumps(analysis, indent=1))
    bp = dict(
        front=contour_paths(mesh, (0, 2)), top=contour_paths(mesh, (0, 1)), end=contour_paths(mesh, (1, 2)),
        section_rib=section_paths(mesh, 0, 125.0), section_chord=section_paths(mesh, 0, 52.0),
        extents=mesh.extents.tolist(), mass_model_g=analysis["mass_model_g"],
    )
    Path(sys.argv[3] if len(sys.argv) > 3 else out / "blueprint.json").write_text(json.dumps(bp, separators=(",", ":")))
    print("blueprint paths chars:", {k: len(v["d"]) for k, v in bp.items() if isinstance(v, dict) and v})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
