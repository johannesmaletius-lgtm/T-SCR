"""Turns James's static CC0 skater study into clean, symmetric, colour-separated parts.

Blender space: metres, Z up, facing -Y, the skater's left is +X.
"""
import math
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SLOTS = ['jersey', 'trim', 'pants', 'helmet', 'cage', 'gloves', 'skates', 'stick', 'number', 'steel']
SLOT = {name: i for i, name in enumerate(SLOTS)}
# Defaults only: the game tints every slot per team.
COLORS = {
    'jersey': (0.02, 0.11, 0.49), 'trim': (0.91, 0.94, 0.97), 'pants': (0.004, 0.024, 0.098), 'helmet': (0.01, 0.07, 0.33),
    'cage': (0.004, 0.005, 0.008), 'gloves': (0.004, 0.024, 0.098), 'skates': (0.01, 0.012, 0.016), 'stick': (0.02, 0.024, 0.032),
    'number': (1, 1, 1), 'steel': (0.6, 0.65, 0.7),
}
ROUGH = {'helmet': 0.28, 'cage': 0.22, 'steel': 0.25, 'skates': 0.5, 'stick': 0.45, 'gloves': 0.7}


def materials():
    out = []
    for name in SLOTS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COLORS[name], 1)
        b.inputs['Roughness'].default_value = ROUGH.get(name, 0.78)
        b.inputs['Metallic'].default_value = 0.7 if name == 'steel' else 0.0
        m.use_backface_culling = name not in ('cage',)
        out.append(m)
    return out


def components(verts):
    left = set(verts)
    out = []
    while left:
        seed = left.pop()
        stack, comp = [seed], [seed]
        while stack:
            for e in stack.pop().link_edges:
                for o in e.verts:
                    if o in left:
                        left.discard(o)
                        stack.append(o)
                        comp.append(o)
        out.append(comp)
    return sorted(out, key=len, reverse=True)


def drop_small(bm, size):
    for c in components(bm.verts):
        if len(c) < size:
            bmesh.ops.delete(bm, geom=c, context='VERTS')


def load_source(path):
    """Returns (body, shield) bmeshes in world space."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    body, shield = bmesh.new(), bmesh.new()
    bpy.context.view_layer.update()
    for o in new:
        if o.type != 'MESH' or 'runner' in o.name:
            continue
        me = o.data.copy()
        me.transform(o.matrix_world)
        (body if o.name.startswith('CC0') else shield).from_mesh(me)
    for o in new:
        bpy.data.objects.remove(o)
    for bm in (body, shield):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return body, shield


def clean_half(bm):
    """Removes the fused stick and keeps the clean left half; it is mirrored later so both sides deform alike."""
    parts = components(bm.verts)
    bmesh.ops.delete(bm, geom=[v for c in parts[1:] for v in c], context='VERTS')
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=1e-4)

    def on_stick(c):
        return c.z < 0.62 and c.y < -0.052 and abs(c.x - (0.08 - 0.86 * (c.z - 0.4))) < 0.075 and c.z > 0.14
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if on_stick(v.co)], context='VERTS')
    parts = components(bm.verts)
    bmesh.ops.delete(bm, geom=[v for c in parts if len(c) < 300 for v in c], context='VERTS')
    for v in bm.verts:
        if abs(v.co.x) < 1.5e-3:
            v.co.x = 0
    holes = [e for e in bm.edges if e.is_boundary and not all(v.co.x == 0 for v in e.verts)]
    if holes:
        bmesh.ops.holes_fill(bm, edges=holes, sides=0)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.co.x == 0], dist=4e-3)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    return bm


def mirror(bm):
    for v in bm.verts:
        if abs(v.co.x) < 5e-4:
            v.co.x = 0
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.mirror(bm, geom=geom, axis='X', merge_dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def seam_x(z):
    """Crevice between sleeve and torso in the source, where both are fused."""
    return 0.214 - 0.12 * (z - 1.1)


ARMPIT = 1.335
FUSED = 1.095


def split_arm(bm):
    """Cuts the sleeve free below the armpit and closes both sides. Marks sleeve and glove in the 'arm' face layer."""
    mark = bm.faces.layers.int.new('arm')  # first: adding a layer invalidates face references
    # Below FUSED sleeve and torso are separate surfaces; above it the crevice decides.
    low = {v for v in bm.verts if v.co.z < FUSED and v.co.x > 0.05 and v.co.z > 0.7}
    sleeve = max(components(low), key=lambda c: max(v.co.x for v in c))
    torso = low - set(sleeve)

    def is_arm(f):
        c = f.calc_center_median()
        return c.z < ARMPIT and not any(v in torso for v in f.verts) and c.x > seam_x(c.z)
    seed = max(bm.faces, key=lambda f: f.calc_center_median().x)
    arm, stack = {seed}, [seed]
    while stack:
        for e in stack.pop().edges:
            for f in e.link_faces:
                if f not in arm and is_arm(f):
                    arm.add(f)
                    stack.append(f)
    cut = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0] in arm) != (e.link_faces[1] in arm)
           and max(f.calc_center_median().z for f in e.link_faces if f not in arm) < ARMPIT]
    seed_co = seed.calc_center_median()
    ends = [v.co.copy() for v in {v for e in cut for v in e.verts} if sum(e in cut for e in v.link_edges) == 1]
    assert len(ends) == 2, len(ends)
    bmesh.ops.split_edges(bm, edges=cut)
    # The slit is one closed loop: torso path and sleeve path between two shared ends.
    link = {}
    for e in bm.edges:
        if e.is_boundary and not all(v.co.x == 0 for v in e.verts):
            for v in e.verts:
                link.setdefault(v, []).append(e)
    a, b = (min(link, key=lambda v: (v.co - end).length) for end in ends)
    seam = set()
    for first in link[a]:
        path, e, v = [a], first, a
        while v is not b:
            v = e.other_vert(v)
            path.append(v)
            if v is not b:
                e = next(x for x in link[v] if x is not e)
        seam |= set(path)
        bmesh.ops.triangulate(bm, faces=[bm.faces.new(path)])
    below = {f for f in bm.faces if f.calc_center_median().z < ARMPIT - 0.004}
    stack = [min(below, key=lambda f: (f.calc_center_median() - seed_co).length)]
    reach = set(stack)
    while stack:
        for e in stack.pop().edges:
            if a in e.verts and b in e.verts:
                continue  # chord shared by both caps
            for f in e.link_faces:
                if f in below and f not in reach:
                    reach.add(f)
                    stack.append(f)
    for f in reach:
        f[mark] = 1
    soften(bm, [v for v in seam if v.co.z < ARMPIT - 0.02], 0.4, 4)


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# Joints of the left side in the rest pose, right side mirrored.
SHOULDER = Vector((0.222, 0.055, 1.425))
ELBOW = Vector((0.283, 0.068, 1.175))
WRIST = Vector((0.330, 0.022, 0.955))
GRIP = Vector((0.306, -0.018, 0.862))  # middle of the palm, where the shaft runs
HIP = Vector((0.112, 0.035, 0.905))
KNEE = Vector((0.160, 0.055, 0.505))
ANKLE = Vector((0.172, 0.085, 0.120))


def soften(bm, verts, factor=0.5, steps=6):
    for _ in range(steps):
        bmesh.ops.smooth_vert(bm, verts=verts, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)


def cut_plane(bm, co, no, keep):
    """Adds a clean edge loop where a stripe or a garment begins."""
    faces = [f for f in bm.faces if keep(f)]
    edges = {e for f in faces for e in f.edges}
    verts = {v for f in faces for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=list(verts) + list(edges) + faces, plane_co=co, plane_no=no, dist=2e-4)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])


BANDS = (1.075, 1.128)  # sleeve stripe
CUFF = 1.017
SHORTS_TOP = 0.893
NECK = (0.0, 0.030)
COLLAR = 0.074


def arm_height(c):
    """Rest height of a point projected onto the forearm axis."""
    axis = (WRIST - ELBOW).normalized()
    return ELBOW.z + (c - ELBOW).dot(axis) * axis.z


def paint(bm):
    """Assigns the material slots of the left half with crisp borders."""
    mark = bm.faces.layers.int['arm']
    axis = (WRIST - ELBOW).normalized()
    for z in (0.175, 0.232, 0.272, 0.325, 0.365, 0.455):
        cut_plane(bm, (0, 0, z), (0, 0, 1), lambda f: f.calc_center_median().z < 0.62)
    for z in (0.918, 0.965, 1.395, 1.428):
        cut_plane(bm, (0, 0, z), (0, 0, 1), lambda f: f.calc_center_median().z > 0.8 and not f[mark])
    # Collar: a faceted ring around the neck, so the edge stays clean.
    ring = [Vector((math.cos(a), math.sin(a), 0)) for a in (math.radians(-75 + 30 * i) for i in range(6))]
    neck = Vector((NECK[0], NECK[1], 0))
    collar = lambda c: max((c - neck).dot(r) for r in ring) - COLLAR
    for r in ring:
        near = lambda f, r=r: f.calc_center_median().z > 1.44 and f.calc_center_median().x < 0.13 and (f.calc_center_median() - neck).normalized().dot(r) > 0
        cut_plane(bm, neck + r * COLLAR, r, near)
    for z in (*BANDS, CUFF):
        cut_plane(bm, ELBOW + axis * ((z - ELBOW.z) / axis.z), axis, lambda f: f[mark])
    for f in bm.faces:
        c = f.calc_center_median()
        if f[mark]:
            z = arm_height(c)
            slot = 'gloves' if z < CUFF else 'trim' if BANDS[0] < z < BANDS[1] else 'jersey'
        elif c.z > 1.44 and collar(c) < 0:
            slot = 'pants'
        elif c.z < 0.175:
            slot = 'skates'
        elif c.z < 0.455:
            slot = 'trim' if 0.232 < c.z < 0.272 or 0.325 < c.z < 0.365 else 'jersey'
        elif c.z < SHORTS_TOP:
            slot = 'pants'
        else:
            slot = 'trim' if 0.918 < c.z < 0.965 or 1.395 < c.z < 1.428 else 'jersey'
        f.material_index = SLOT[slot]


def take_helmet(bm):
    """Splits off the original helmet shell. The sculpted face and its wire cage are removed entirely."""
    head = lambda f: f.calc_center_median().z > 1.54 and f.calc_center_median().x < 0.14
    cut_plane(bm, (0, 0, 1.578), (0, 0, 1), head)
    helmet = bm.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > 1.578], context='FACES')
    top = (0, -0.06, 1.728)
    for co, no in (((0, 0, 1.60), (0, 0.25, 1)), (top, (0, -0.12, 1)), ((0, -0.028, 1.65), (0, 1, 0.12))):
        cut_plane(helmet, co, no, lambda f: f.calc_center_median().z > 1.55)

    def outside(f):
        c = f.calc_center_median()
        above = (c - Vector(top)).dot(Vector((0, -0.12, 1))) > 0
        behind = (c - Vector((0, -0.028, 1.65))).dot(Vector((0, 1, 0.12))) > 0
        low = (c - Vector((0, 0, 1.60))).dot(Vector((0, 0.25, 1))) < 0
        return low or not (above or behind)
    bmesh.ops.delete(helmet, geom=[f for f in helmet.faces if outside(f)], context='FACES')
    # Leftovers of the wire cage in front of the throat.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > 1.50 and f.calc_center_median().y < -0.062], context='FACES')
    for b in (bm, helmet):
        bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    parts = components(helmet.verts)
    bmesh.ops.delete(helmet, geom=[v for c in parts[1:] for v in c], context='VERTS')
    for f in helmet.faces:
        f.material_index = SLOT['helmet']
    return helmet


def add_ellipsoid(bm, center, radii, slot, u=16, v=10):
    r = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)
    for vert in r['verts']:
        vert.co = Vector((vert.co.x * radii[0], vert.co.y * radii[1], vert.co.z * radii[2])) + Vector(center)
    faces = {f for vert in r['verts'] for f in vert.link_faces}
    for f in faces:
        f.material_index = SLOT[slot]
        f.smooth = True
    return r['verts']


def loft(bm, rings, slot, closed=True, smooth=True):
    """Skins a list of vertex rings (lists of equal length) and caps the ends."""
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    faces = []
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            faces.append(bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])))
    for f in faces:
        f.smooth = smooth
    if closed:
        faces.append(bm.faces.new(list(reversed(vs[0]))))
        faces.append(bm.faces.new(vs[-1]))
        faces[-1].smooth = faces[-2].smooth = False
    for f in faces:
        f.material_index = SLOT[slot]
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return [v for ring in vs for v in ring]


def rounded(w, h, r, seg=3):
    """Outline of a rounded rectangle, w x h."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (r - w / 2, h / 2 - r, 90), (r - w / 2, r - h / 2, 180), (w / 2 - r, r - h / 2, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def add_runners(bm):
    """Holder and steel directly under the sole, no tall gap (Jo's feedback on v2)."""
    out = []
    for side in (1, -1):
        x = 0.1745 * side
        profile = [(-0.115, 0.012), (-0.104, 0.002), (-0.06, 0.0), (0.12, 0.0), (0.158, 0.003), (0.172, 0.014), (0.168, 0.030), (-0.108, 0.030)]
        out += loft(bm, [[(x + dx, y, z) for y, z in profile] for dx in (-0.0028, 0.0028)], 'steel', smooth=False)
        holder = [(-0.098, 0.022), (0.158, 0.022), (0.166, 0.040), (0.150, 0.062), (-0.070, 0.062), (-0.104, 0.044)]
        out += loft(bm, [[(x + dx, y, z) for y, z in holder] for dx in (-0.013, 0.013)], 'skates', smooth=False)
    return out


# ---- stick, built around its own origin: puck contact point, blade toe along +X, shaft up and back along -X ----
LIE = math.radians(54)
HEEL = -0.135
SHAFT = 1.20


def shaft_point(d):
    """Point on the shaft axis, d metres up from the heel."""
    return Vector((HEEL - math.cos(LIE) * d, 0, 0.03 + math.sin(LIE) * d))


def build_stick(goalie=False):
    bm = bmesh.new()
    up = Vector((-math.cos(LIE), 0, math.sin(LIE)))
    side = Vector((0, 1, 0))
    nor = up.cross(side).normalized()

    def ring(d, w, t, r=0.007):
        return [shaft_point(d) + nor * a + side * b for a, b in rounded(w, t, r, 2)]
    # Slightly thicker than life so it still reads from the broadcast camera.
    length = 1.22 if goalie else SHAFT
    grip = length - 0.16
    if goalie:
        loft(bm, [ring(-0.02, 0.09, 0.028), ring(0.06, 0.105, 0.030), ring(0.58, 0.105, 0.030), ring(0.64, 0.036, 0.028), ring(grip, 0.036, 0.028)], 'trim')
        loft(bm, [ring(0.12, 0.107, 0.032), ring(0.20, 0.107, 0.032)], 'stick')
    else:
        loft(bm, [ring(-0.015, 0.036, 0.022), ring(0.10, 0.036, 0.026), ring(0.42, 0.036, 0.027)], 'stick')
        loft(bm, [ring(0.42, 0.037, 0.028), ring(0.66, 0.037, 0.028)], 'trim')
        loft(bm, [ring(0.66, 0.036, 0.027), ring(grip, 0.036, 0.027)], 'stick')
    loft(bm, [ring(grip, 0.039, 0.031), ring(length - 0.02, 0.039, 0.031), ring(length - 0.018, 0.046, 0.038), ring(length, 0.044, 0.036)], 'trim')
    # Blade: curved, rounded toe, taped middle.
    h = 0.095 if goalie else 0.072
    toe = 0.24 if goalie else 0.165
    rings, slots = [], []
    steps = 9
    for i in range(steps + 1):
        t = i / steps
        x = HEEL - 0.03 + (toe - HEEL + 0.03) * t
        hh = h * (0.62 + 0.38 * smoothstep(0, 0.25, t)) * (1 - 0.55 * smoothstep(0.86, 1.0, t))
        curve = -0.030 * max(0, t - 0.25) ** 2 * 1.8
        th = 0.013 if t < 0.95 else 0.008
        lift = 0.012 * smoothstep(0.86, 1.0, t) + (0.004 if i == 0 else 0)
        rings.append([(x, curve + b, lift + hh / 2 + a) for a, b in rounded(hh, th, 0.004, 1)])
        slots.append(t)
    loft(bm, rings, 'stick')
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    return bm


def add_number(bm):
    """One quad across the shoulder blades, wrapped to the back, UV 0..1."""
    tree = BVHTree.FromBMesh(bm)
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.new('UVMap')
    n, w, h, z0 = 6, 0.30, 0.30, 1.215
    grid = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            x, z = (i / n - 0.5) * w, z0 + (j / n - 0.5) * h
            hit = tree.ray_cast(Vector((x, 0.6, z)), Vector((0, -1, 0)))
            row.append(bm.verts.new((x, hit[0].y + 0.006, z)))
        grid.append(row)
    for j in range(n):
        for i in range(n):
            f = bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
            f.material_index = SLOT['number']
            f.smooth = True
            for loop, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))):
                loop[uv].uv = (1 - a / n, b / n)  # seen from behind, +X is on the left
    return [v for row in grid for v in row]


def bake_occlusion(bm, rays=48, reach=0.35, floor=0.42):
    """Soft contact shading in the vertex colours, so folds and overlaps read without textures."""
    tree = BVHTree.FromBMesh(bm)
    layer = bm.loops.layers.color.new('Color')
    dirs = []
    for i in range(rays):
        z = 1 - (i + 0.5) / rays
        a = i * 2.399963
        r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    up = Vector((0, 0, 1))
    bm.normal_update()
    shade = {}
    for v in bm.verts:
        q = up.rotation_difference(v.normal)
        hit = 0
        for d in dirs:
            loc, _, _, dist = tree.ray_cast(v.co + v.normal * 0.004, q @ d, reach)
            if loc is not None:
                hit += 1 - (dist / reach) ** 0.7
        shade[v] = max(floor, 1 - 0.95 * hit / rays)
    for _ in range(2):
        shade = {v: 0.5 * s + 0.5 * sum(shade[e.other_vert(v)] for e in v.link_edges) / max(1, len(v.link_edges)) for v, s in shade.items()}
    for f in bm.faces:
        for loop in f.loops:
            s = 1.0 if f.material_index == SLOT['number'] else shade[loop.vert]
            loop[layer] = (s, s, s, 1)
