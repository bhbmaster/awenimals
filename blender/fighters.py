"""Build the articulated pets with Blender. Run with blender -b -t 4 -P blender/fighters.py"""

import bpy
from math import sqrt, sin, cos, exp, pi, asin
from mathutils import Vector, Euler
from pathlib import Path
import random, sys
from functools import lru_cache

base = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(base / "blender"))
sys.dont_write_bytecode = True
from anatomy import Skeleton
from conformation import PROFILES
from actions import animate, studio
from groom import groom

names = [
    "winstony",
    "emmy",
    "bender",
    "kabosu",
    "grumpy",
    "oatmeal",
    "moo",
    "pesto",
    "micky",
    "enzo",
    "kitty",
    "rumi",
    "barkleigh",
    "badger",
    "harambe",
    "punch",
]
cream = "ffefda"
white = "fff9f1"
v = Vector


def sat(x):
    return max(0, min(1, x))


@lru_cache(None)
def rgb(s):
    return v(tuple((x / 255.0) ** 2.2 for x in bytes.fromhex(s)))


def color(c):
    return rgb(c) if type(c) == str else c


def mix(a, b, f):
    return color(a).lerp(color(b), sat(f))


def bp(a):
    return (a[0], -a[2], a[1])


def joint(name, origin, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = bp(v(origin) - (orig[parent] if parent else v((0, 0, 0))))
    orig[obj] = v(origin)
    return obj


def add(o, verts, faces, clrs, mat="fur"):
    V, F, C = geo.setdefault((o, mat), ([], [], []))
    n = len(V)
    V.extend([bp(v(p) - orig[o]) for p in verts])
    F.extend([tuple(n + i for i in f) for f in faces])
    C.extend(clrs)


def finish():
    for (o, mat), (verts, faces, clrs) in geo.items():
        mesh = bpy.data.meshes.new(o.name + "-" + mat)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set("color", [x for c in clrs for x in (*c, 1.0)])
        mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
        if mat == "face":
            uv = mesh.uv_layers.new(name="UVMap")
            uv.data.foreach_set(
                "uv", [comp for loop in mesh.loops for comp in uvcoords[o][loop.vertex_index]]
            )
        mesh.materials.append(mats[mat])
        ob = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(ob)
        ob.parent = o


# Rings run from bottom to top. In our drawing coordinates +Z points out of the face.
def surface(o, fn, col, mat="fur", u=24, w=14):
    V = []
    F = []
    C = []
    for j in range(w + 1):
        b = j / w
        for i in range(u):
            a = i * 2 * pi / u
            p = fn(a, b)
            V.append(p)
            c = col(a, b, p) if callable(col) else color(col)
            C.append(c * (random.uniform(0.94, 1.03) if mat == "fur" else 1.0))
            if j:
                l = (j - 1) * u + i
                r = (j - 1) * u + (i + 1) % u
                F.append((l, r, r + u, l + u))
    add(o, V, F, C, mat)


def ball(o, p, s, c, mat="fur", rot=(0, 0, 0), n=20, warp=None):
    m = Euler(rot, "XYZ").to_matrix()

    def fn(a, b):
        t = (b - 0.5) * pi
        x, y, z = sin(a) * cos(t), sin(t), cos(a) * cos(t)
        if warp:
            x, y, z = warp(x, y, z)
        return m @ v((s[0] * x, s[1] * y, s[2] * z)) + v(p)

    surface(o, fn, c, mat, n, max(8, int(n * 0.62)))


def tube(o, pts, r, c, mat="fur", n=10):
    pts = list(map(v, pts))

    def fn(a, b):
        i = round(b * (len(pts) - 1))
        d = (pts[min(len(pts) - 1, i + 1)] - pts[max(i - 1, 0)]).normalized()
        q = d.cross(v((0, 0, 1)) if abs(d.z) < 0.91 else v((0, 1, 0))).normalized()
        w = d.cross(q)
        return pts[i] + (q * cos(a) + w * sin(a)) * (r[i] if type(r) == list else r)

    surface(o, fn, c, mat, n, len(pts) - 1)


def material(name, rough, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    vc = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    mat.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    mat.use_backface_culling = False
    return mat


# Landmark coordinates are local to each quarter of a roster sheet in a 627 unit square.
# The crown, cheeks, muzzle and chin each have a separate section of the profile.
heads = [
    (
        321,
        90,
        464,
        [0, 95, 139, 158, 161, 153, 134, 108, 85, 58, 0],
        (338, 383),
        (259, 228, 407, 228),
        0.00208,
    ),
    (
        315,
        113,
        458,
        [0, 90, 128, 157, 171, 164, 147, 131, 110, 76, 0],
        (318, 354),
        (205, 300, 426, 300),
        0.00204,
    ),
    (
        312,
        135,
        568,
        [0, 140, 184, 214, 231, 243, 245, 223, 189, 134, 0],
        (317, 368),
        (220, 282, 407, 286),
        0.00179,
    ),
    (
        315,
        112,
        556,
        [0, 123, 177, 207, 226, 243, 242, 227, 184, 123, 0],
        (411, 374),
        (273, 277, 438, 267),
        0.00180,
    ),
    (
        324,
        85,
        525,
        [0, 130, 174, 206, 229, 244, 240, 221, 188, 130, 0],
        (330, 363),
        (221, 290, 427, 291),
        0.00186,
    ),
    (
        319,
        124,
        526,
        [0, 119, 167, 191, 208, 216, 205, 175, 142, 93, 0],
        (333, 354),
        (243, 279, 416, 273),
        0.0018,
    ),
    (
        315,
        35,
        570,
        [0, 147, 192, 209, 223, 252, 264, 245, 211, 137, 0],
        (320, 302),
        (165, 199, 479, 199),
        0.00193,
    ),
    (
        329,
        65,
        536,
        [0, 136, 193, 225, 234, 241, 232, 218, 187, 131, 0],
        (333, 260),
        (219, 207, 440, 210),
        0.00178,
    ),
    (
        325,
        124,
        548,
        [0, 114, 158, 198, 215, 215, 209, 195, 169, 120, 0],
        (341, 402),
        (243, 314, 414, 294),
        0.00194,
    ),
    (
        312,
        22,
        461,
        [0, 99, 133, 151, 156, 151, 140, 124, 108, 95, 0],
        (311, 365),
        (230, 188, 392, 188),
        0.00233,
    ),
    (
        316,
        118,
        495,
        [0, 145, 181, 197, 216, 224, 221, 196, 157, 107, 0],
        (330, 373),
        (242, 282, 408, 282),
        0.00172,
    ),
    (
        313,
        46,
        475,
        [0, 117, 154, 172, 176, 172, 165, 157, 145, 116, 0],
        (315, 387),
        (232, 250, 396, 252),
        0.00159,
    ),
    (
        313,
        73,
        481,
        [0, 120, 149, 157, 157, 149, 132, 108, 101, 86, 0],
        (313, 400),
        (209, 195, 417, 195),
        0.00177,
    ),
    (
        313,
        45,
        491,
        [0, 151, 209, 244, 260, 266, 257, 231, 197, 143, 0],
        (330, 384),
        (201, 266, 445, 266),
        0.001,
    ),
    (
        313,
        19,
        533,
        [0, 88, 123, 146, 162, 174, 176, 175, 165, 133, 0],
        (318, 383),
        (257, 288, 369, 287),
        0.00169,
    ),
    (
        318,
        32,
        516,
        [0, 138, 194, 224, 234, 226, 215, 207, 193, 151, 0],
        (321, 393),
        (261, 296, 381, 296),
        0.00116,
    ),
]
# Between the base, widest point, and tips, the pinnae twist and taper.
ears = [
    [(160, 282, 90, 147, 34, 50), (475, 272, 539, 154, 604, 54)],
    [(117, 284, 117, 134, 41, 37), (502, 282, 507, 134, 594, 34)],
    [(159, 225, 148, 123, 83, 50), (468, 220, 486, 121, 542, 45)],
    [(199, 209, 169, 115, 145, 26), (452, 201, 461, 105, 485, 22)],
    [(158, 220, 144, 117, 73, 30), (477, 205, 482, 106, 558, 24)],
    [(164, 222, 138, 123, 93, 19), (485, 218, 481, 116, 550, 20)],
    [(117, 189, 83, 113, 55, 69), (498, 192, 546, 115, 579, 65)],
    [],
    [(179, 231, 141, 139, 61, 78), (438, 218, 487, 102, 509, 15)],
    [(175, 125, 81, 258, 124, 409), (449, 125, 547, 258, 500, 409)],
    [(182, 228, 157, 123, 119, 23), (459, 224, 473, 133, 510, 23)],
    [(169, 134, 100, 255, 89, 381), (455, 134, 521, 259, 528, 387)],
    [(207, 133, 117, 98, 30, 146), (420, 133, 510, 94, 596, 136)],
    [],
    [],
    [(113, 332, 85, 296, 86, 218), (524, 332, 547, 291, 554, 215)],
]


# Nose center and radii in the same atlas space as the eye and lip controls.
# The browser uses these landmarks to vary the roughness of the nose leather.
NOSES = {
    1: (318, 350, 39, 29),
    3: (414, 377, 42, 35),
    9: (311, 365, 53, 42),
    11: (315, 384, 38, 30),
    12: (313, 395, 62, 46),
}

# Projected height, skull depth, jaw advance, bridge reach and half-width.
# The portraits look down on long muzzles, especially Enzo's. Recover the
# three-quarter silhouette by moving some of that length into depth.
CANINE = {
    1: (0.97, 0.95, 0.18, 0.063, 77),
    3: (0.98, 0.91, 0.162, 0.096, 112),
    9: (0.912, 1.02, 0.324, 0.107, 103),
    11: (0.92, 0.99, 0.183, 0.064, 122),
    12: (0.90, 1.08, 0.314, 0.113, 103),
}


def build(k):
    global mats, orig, geo, uvcoords
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(701 + k)
    orig = {}
    geo = {}
    uvcoords = {}
    mats = {
        n: material(n, r, m)
        for n, r, m in [("fur", 0.84, 0), ("face", 0.85, 0), ("skin", 0.48, 0), ("silk", 0.55, 0)]
    }
    peng = k == 7
    hip = k == 6
    rumi = k == 11
    barkleigh = k == 12
    badger = k == 13
    gorilla = k == 14
    macaque = k == 15
    dog = k in CANINE
    if dog:
        height, skull_depth, jaw_lead, bridge, span = CANINE[k]
        nx, ny, rx, ry = NOSES[k]
    cx, top, bottom, widths, (mx, my), eyes, unit = heads[k]
    cy = (top + bottom) / 2
    scale = [
        0.744, 0.746, 0.696, 0.771, 0.721, 0.704, 0.891, 0.887,
        0.736, 0.823, 0.70, 0.79, 0.83, 1, 1, 1,
    ][k]
    unit *= scale
    Y, Z = PROFILES[k][3:]
    R = max(widths) * unit
    root = joint("base", (0, 0, 0))
    chest = joint("chest", (0, 0.69, 0), root)
    body = Skeleton(k, (0, Y - 0.17, Z), mats)
    if rumi or barkleigh:
        from harness import harness

        harness(body)
    head = joint("head", (0, Y - 0.17, Z), chest)

    def mapface(o, p):
        u = p.x / unit + cx
        v2 = cy - (p.y - Y) / (unit * (height if dog else 1))
        if badger and p.z < Z:
            # The pale mantle continues from the crown over the nape.
            blend = sat((Z - p.z) / 0.103)
            source = 125 + 202 * sat((v2 - 158) / 84)
            v2 += (source - v2) * blend
            u += (cx + 183 * (1 if u > cx else -1) - u) * blend * sat((v2 - 175) / 94)
        if macaque and o == head and p.z < Z:
            # Keep the bare skin on the front. The rest is brown underfur.
            blend = sat((Z - p.z) / 0.125)
            v2 += (141 + 0.22 * (v2 - cy) - v2) * blend
            u += (cx - u) * blend * 0.41
        if gorilla and p.z < Z:
            # Rust crown blends into charcoal hair at the nape.
            blend = sat((Z - p.z) / 0.131)
            v2 += (151 + 0.19 * (v2 - cy) - v2) * blend
            u += (cx - u) * blend * 0.43
        uvcoords.setdefault(o, []).append((u / 627, 1 - v2 / 627))
        return color("ffffff")

    def face_width(b):
        j = (1 - b) * 10
        ii = min(9, int(j))
        frac = j - ii
        w = widths[ii] * (1 - frac) + widths[ii + 1] * frac
        if dog and 0 < ii < 9:
            # Hermite tangents meet the rounded crown and chin without a ridge.
            start = (widths[ii + 1] - widths[ii - 1]) / 2
            end = (widths[ii + 2] - widths[ii]) / 2
            w += frac * (1 - frac) * ((1 - frac) * start - frac * end
                                      + (2 * frac - 1) * (widths[ii + 1] - widths[ii]))
        if ii == 0:
            w = widths[1] * sqrt(frac)
        if ii == 9:
            w = widths[9] * sqrt(1 - frac)
        return w

    def face_color(a, b, p):
        if not dog:
            return mapface(head, p)
        # Paint from the undeformed rings. The chin comes forward farther
        # than the back of the forehead, so depth alone cannot decide which
        # vertices carry the eyes and lips. Roll the back onto the crown.
        rear = sat(-cos(a) * 2.7)
        u = cx + sin(a) * face_width(b)
        h = bottom - (bottom - top) * b
        # As the rings narrow under the chin, roll the side texture
        # out past the eyes before sampling the unbroken crown.
        temple = face_width(0.6) * 0.92
        edge = cx + (1 if u > cx else -1) * temple
        u += (edge - u) * sat(-cos(a) * 4.8) * sat((h - eyes[1] + 13) / 95)
        h += (top + 60 + (h - cy) * 0.07 - h) * rear
        u += (cx - u) * sat(-cos(a) * 2.1 - 0.74) * 0.65
        uvcoords.setdefault(head, []).append((u / 627, 1 - h / 627))
        return color("ffffff")

    def face_y(h):
        return Y + (cy - h) * unit * (height if dog else 1)

    def ring(a, b):
        w = face_width(b)
        u = sin(a) * w + cx
        h = bottom - (bottom - top) * b
        front = max(0.0, cos(a))
        # skull, nasal bridge, paired muzzle pads, nose, brow ridges and chin
        depth = w * unit * cos(a) * (0.81 if k != 0 else 0.96)

        def mound(x, y, w, h2):
            return exp(-(((u - x) / w) ** 2) - ((h - y) / h2) ** 2)

        if dog:
            # The line from the stop (between the eyes) to the nose is
            # straighter in a retriever than in a short-faced Chihuahua.
            stop = (eyes[1] + eyes[3]) / 2
            along = sat((h - stop) / (bottom - stop))
            depth = skull_depth * w * unit * cos(a) + jaw_lead * along ** 1.85
            # The nasal plane slopes toward the chin, above a receding lip.
            fade = min(1, w / span) * front
            depth += (0.60 * bridge * mound(nx, ny - 36, span * 1.33, 52)
                      + 0.012 * mound(nx, ny, rx * 1.13, ry * 1.1)
                      + 0.045 * mound(nx, ny + 63, span * 1.11, 46)) * fade
            # Kabosu's source is a turned portrait. Bring the underlying
            # snout back towards the midline without moving the pupils in UV.
            if k == 3:
                depth += 0.06 * mound(nx, ny + 4, 136, 89) * fade
            muzzle = bridge * mound(nx, ny - 4, span, 59 if k == 1 else 90)
            muzzle += 0.32 * bridge * mound(nx, ny + 41, span * 1.19, 65)
            # Broad stop, eyelids over shallow sockets, paired flews and
            # recessed nostrils within a rounded, raised nasal plane.
            for x, y in (eyes[:2], eyes[2:]):
                muzzle += 0.027 * mound(x, y - 37, 58, 36)
                muzzle -= 0.015 * mound(x, y, 56, 34)
                muzzle += 0.023 * mound(x, y, 28, 23)
                muzzle += 0.023 * mound(x, y + 52, 49, 52)
            muzzle += 0.031 * mound(nx, ny - 4, rx * 1.18, ry)
            for d in (-1, 1):
                muzzle += 0.037 * mound(nx + d * span * 0.54, ny + 26, span * 0.52, 37)
                muzzle -= 0.012 * mound(nx + d * rx * 0.52, ny + ry * 0.21, rx * 0.25, ry * 0.28)
            if k == 9:
                # Enzo's dark nose sits just ahead of the pale lower lips.
                # Ease the drop from the nose to the chin so the mouth
                # stays on the front of the face as he opens his jaw.
                muzzle -= 0.042 * mound(nx, ny + 37, 74, 29)
                muzzle += 0.018 * mound(nx, ny - 3, 62, 31)
                muzzle += 0.036 * mound(nx, ny + 71, 77, 22)
            depth += muzzle * fade
            x = (u - cx) * unit
            if k == 3:
                x -= unit * (46 + 74 * along) * min(1, w / 147) * front**1.3
            if rumi:
                # Broken curls along the crown and cheek silhouette.
                wave = 0.0042 * sin(a * 14 + b * 23) + 0.0024 * sin(a * 27 - b * 35)
                wave *= min(1, w / 65) * (1 - front**4)
                depth += wave * cos(a)
                x += wave * sin(a)
            # Lift the nasal plane to leave room for the mouth below it.
            nasal_rise = {9: 0.018, 12: 0.046}.get(k, 0.015)
            lift = nasal_rise * mound(nx, ny - 13, span * 1.3, 88)
            return v((x, face_y(h) + lift * fade, Z + depth))

        if k < 12:
            width = [75, 81, 107, 108, 101, 94, 185, 31, 102, 108, 99, 108][k]
            muzzle = mound(mx, my, width, 115 if k == 0 else 90)
            relief = [0.123, 0.115, 0.09, 0.155, 0.058, 0.094, 0.248, 0.205, 0.122, 0.237, 0.087, 0.118][k] * muzzle
            relief += mound(mx, my, width * 0.57, 49) * (0.174 if peng else 0.038)
        if k < 6 or k in (8, 10):
            for d in [-1, 1]:
                relief += 0.044 * mound(mx + d * 48, my + 21, 47, 44)
            for x, y in [eyes[:2], eyes[2:]]:
                relief += 0.033 * mound(x, y - 42, 71, 32) + 0.021 * mound(x, y, 46, 30)
            relief += 0.039 * mound(mx, my + 87, 71, 42)
        if hip:
            relief += 0.086 * mound(mx, my + 111, 167, 64)
        if k == 0:
            relief += 0.106 * mound(mx, my - 5, 179, 119) + 0.072 * mound(mx, my + 55, 113, 53)
        if badger:
            # A flat silver cap over a wedge-shaped skull. The tiny external
            # ear folds sit flush with the cheeks.
            depth = depth * 1.09 + 0.214 * sat((h - 273) / 218) ** 2.6
            relief = 0.088 * mound(mx, my - 37, 116, 94)
            relief += 0.059 * mound(mx, my + 9, 74, 64)
            relief += 0.093 * mound(mx, my + 52, 119, 69)
            for x, y in (eyes[:2], eyes[2:]):
                relief += 0.019 * mound(x, y - 35, 64, 26) + 0.011 * mound(x, y, 32, 23)
            for x in (80, 547):
                relief += 0.033 * mound(x, 236, 37, 55) - 0.028 * mound(x, 240, 15, 24)
            relief *= sat((bottom - h) / 62) ** 0.7
        if macaque:
            # Rounded infant cranium, low bridge, protruding pink lips, full
            # cheek pads and the shallow hollows under the brow.
            depth = 1.08 * depth + 0.133 * sat((h - 310) / 206) ** 2
            relief = 0.052 * mound(mx, my + 20, 88, 80)
            relief += 0.036 * mound(mx, my, 30, 22)
            relief += 0.034 * mound(mx, my + 49, 76, 18)
            relief += 0.017 * mound(mx, my + 69, 58, 14)
            for x, y in (eyes[:2], eyes[2:]):
                relief += 0.031 * mound(x, y - 49, 49, 24)
                relief += 0.035 * mound(x, y, 36, 31) - 0.023 * mound(x, y, 51, 44)
                relief += 0.029 * mound(cx + (x - cx) * 2, y + 49, 53, 60)
            relief *= sat((bottom - h) / 54)
        if gorilla:
            # A high sagittal crest, secondary brow ridge, deep eye sockets,
            # wide nostrils and a heavy rounded lower jaw.
            depth *= 1.21
            depth += 0.226 * sat((h - 304) / 229) ** 2 - 0.079 * sat((231 - h) / 212)
            relief = 0.106 * mound(mx, my - 12, 76, 71)
            relief += 0.112 * mound(mx, my + 62, 102, 55)
            relief += 0.064 * mound(mx, my + 99, 81, 22)
            for d in (-1, 1):
                relief += 0.067 * mound(cx + d * 48, 246, 65, 37)
                relief -= 0.031 * mound(cx + d * 56, 287, 40, 26)
                relief += 0.046 * mound(mx + d * 41, 378, 25, 36)
                relief -= 0.031 * mound(mx + d * 21, 384, 16, 10)
                relief += 0.033 * mound(cx + d * 164, 270, 13, 40)
                relief -= 0.024 * mound(cx + d * 164, 270, 7, 26)
            relief *= sat((bottom - h) / 49)
        return v(
            ((u - cx) * unit, Y + (cy - h) * unit, Z + depth + scale * relief * min(1.0, front * 3))
        )

    surface(head, ring, face_color, "face", 112 if dog else 96, 72 if dog else 64)
    if ears[k]:
        for d, label, idx in [(-1, "L", 0), (1, "R", 1)]:
            bx, by, ax, ay, tx, ty = ears[k][idx]
            origin = ((bx - cx) * unit, face_y(by), Z - 0.043)
            ear = joint("ear" + label, origin, head)

            def pinna(a, b):
                if macaque:
                    # Ears have a tucked lobe, pink hollow and curled upper rim.
                    bulge = sin(pi * b) ** 0.51
                    center = bx + (tx - bx) * b + (ax - (bx + tx) / 2) * bulge
                    u = center + 41 * sin(a) * bulge
                    h = ty + (1 - b) * 151
                    z = Z + 0.027 + 0.069 * cos(a) * bulge
                    z -= 0.05 * max(0, cos(a)) ** 6 * sin(pi * b) ** 3
                    z -= d * (u - ax) * 0.00056
                    return v(((u - cx) * unit, face_y(h), z))
                if barkleigh:
                    # Rolled rose ears. Each section runs across the fold
                    # from the temple out to the softly drooping tip.
                    crown = [by, 66, 49, 44, 45, 53, 62, 75, 91, 109, ty]
                    edge = [by, 165, 164, 161, 149, 143, 146, 148, 150, 149, ty]
                    j = min(9, int(b * 10))
                    t = b * 10 - j
                    hi = crown[j] * (1 - t) + crown[j + 1] * t
                    lo = edge[j] * (1 - t) + edge[j + 1] * t
                    u = bx + (tx - bx) * b
                    h = (hi + lo) / 2 + d * sin(a) * (lo - hi) / 2
                    bulge = sin(pi * b) ** 0.52
                    curl = exp(-((b - 0.37) / 0.215) ** 2)
                    z = Z - 0.045 + 0.092 * bulge * cos(a)
                    z += bulge * (0.033 * d * sin(a) - 0.051 * curl * max(0, cos(a)) ** 7)
                    z += 0.042 * sin(b * pi * 1.95) - 0.026 * b**2
                    # One rose ear is folded a little more deeply.
                    return v(((u - cx) * unit, face_y(h) - b**2 * (0.031 - d * 0.014), z))
                if rumi:
                    # The folded ears flare out past the cheek before curling
                    # inward at their tips. Lift the fringe on the outside.
                    t = 1 - b
                    bulge = sin(pi * t) ** 0.51
                    width = (60 + 7 * t) * bulge
                    h = by + (ty - by) * t - d * width * sin(a) * 0.13
                    u = bx * (1 - t) + tx * t + (ax - (bx + tx) / 2) * bulge
                    u += width * sin(a)
                    z = Z + 0.008 + 0.050 * t + 0.078 * bulge * cos(a)
                    z += bulge * (0.013 * sin(3 * a - 2 * t) + 0.006 * sin(7 * a + 5 * t))
                    return v(((u - cx) * unit, face_y(h), z))
                if k == 9:
                    # Round pendent ears with a fold at the crown and a broad
                    # soft bell. The flap pivots independently of the skull.
                    b = 1 - b
                    shape = sin(pi * b) ** 0.448
                    h = by + (ty - by) * b
                    r = (57 + 13 * b) * shape
                    u = cx + d * (123 + 43 * sin(pi * b * 0.81)) + r * sin(a)
                    h += d * r * sin(a) * 0.082
                    z = Z - 0.038 + 0.095 * b + 0.098 * shape * cos(a)
                    z += shape * (0.019 * sin(a * 3 + 2 * b) + 0.006 * sin(a * 8 - 4 * b))
                    return v(((u - cx) * unit, face_y(h), z))
                b = b**0.87

                def q(a, c, e):
                    return (1 - b) ** 2 * a + 2 * (1 - b) * b * c + b * b * e

                r = [81, 90, 88, 81, 80, 82, 61, 70, 74, 0, 80][k] * (
                    1.0 - b ** (1.7 if not hip else 3)
                ) ** 0.74
                x = sin(a) * r
                u = q(bx, ax, tx) + x
                h = (
                    q(by, ay, ty)
                    + d * x * [0.58, 0.31, 0.34, 0.176, 0.4, 0.37, 0.27, 0, 0.325, 0, 0.33][k]
                )
                z = (
                    Z
                    - 0.034
                    + 0.12 * (1 - b)
                    - 0.032 * b
                    + unit * r * (0.38 * cos(a) - 0.31 * max(0, cos(a)) ** 6)
                )
                if k == 1:
                    # The large ears rise out of a narrower base.
                    u -= x * 0.53 * (1 - b)**3
                    h -= 0.17 * x * d * (1 - b)
                if k == 3:
                    # A Shiba's pricked ears tip forward with shallow cups.
                    z += 0.112 * b + 0.015 * b * d
                return v(((u - cx) * unit, face_y(h), z))

            surface(ear, pinna, lambda a, b, p: mapface(ear, p), "face", 34, 26)
    def landmark(x, y):
        # Read the same curved surface used by the skin, rather than placing
        # effect anchors on an approximate bounding sphere.
        b = (bottom - y) / (bottom - top)
        return ring(asin((x - cx) / face_width(b)), b)

    # Pivots are used by the real-time expression rig.
    for i, l in [(0, "L"), (2, "R")]:
        if dog or k >= 11:
            anchor = landmark(eyes[i], eyes[i + 1])
        else:
            anchor = ((eyes[i] - cx) * unit, Y + (cy - eyes[i + 1]) * unit, Z + R * 0.79)
        joint("eye" + l, anchor, head)
    lipX, lipY, mouthWidth, depth = [
        (337, 434, 56, 0.083),
        (317, 407, 59, 0.046),
        (316, 449, 79, 0.075),
        (411, 443, 86, 0.074),
        (333, 406, 67, 0.031),
        (333, 427, 94, 0.121),
        (324, 413, 145, 0.108),
        (332, 291, 31, 0.019),
        (349, 456, 65, 0.074),
        (311, 424, 76, 0.086),
        (329, 423, 68, 0.077),
        (314, 434, 57, 0.064),
        (314, 465, 64, 0.089),
        (322, 441, 49, 0.068),
        (318, 466, 69, 0.092),
        (321, 448, 47, 0.059),
    ][k]
    jaw_anchor = landmark(lipX, lipY) if dog or k >= 11 else (
        (mx - cx) * unit, Y + (cy - my - 20) * unit, Z + R * 0.72
    )
    joint("jaw", jaw_anchor, head)
    if barkleigh:
        # The tongue rests inside the muzzle. A separate shape key lets her
        # bark with a clear mouth or pant with the rounded tongue hanging out.
        tongue = joint("tongue", jaw_anchor, head)
        pant_pose = []

        def tongue_surface(a, b):
            section = sin(pi * b) ** 0.43
            across = sin(a)
            x = (0.039 + 0.017 * b) * section * across
            groove = 0.006 * exp(-((across / 0.135) ** 2)) * max(0, -cos(a))
            y = -section * (0.015 * cos(a) + groove)
            pant_pose.append(bp((x, y - 0.008 - 0.092 * b**2, -0.103 + 0.201 * b)))
            return jaw_anchor + v((x * 0.85, y + 0.044, -0.165 + 0.081 * b))

        def pink(a, b, p):
            tint = 0.28 + 0.52 * b - 0.17 * cos(a) - 0.18 * exp(-((sin(a) / 0.15) ** 2))
            return mix("a9425d", "f18aa1", tint)

        surface(tongue, tongue_surface, pink, "skin", 32, 20)
    if badger:
        for side in (-1, 1):
            for i in range(7):
                root = landmark(mx + side * (68 + 11 * (i % 3)), my - 19 + i * 11)
                steps = [j / 10 for j in range(11)]
                span = 0.153 + 0.038 * cos(i * 4)
                pts = [
                    root + v((span * side * s, s * (0.054 - 0.016 * i - 0.071 * s), 0.067 * s))
                    for s in steps
                ]
                tube(head, pts, [0.00084 * (1 - s * 0.92) for s in steps], "a9947d", "silk", 5)
    if dog:
        # Root vibrissae on the actual lip pads, even on the turned Shiba.
        for side in (-1, 1):
            for i in range(5):
                root = landmark(nx + side * (rx + 9 + i), ny + i * 5)
                steps = [j / 8 for j in range(9)]
                length = 0.096 + 0.035 * sin(2 * i) + (0.048 if k in (3, 9, 12) else 0)
                points = [
                    root + v((length * side * t, (0.048 - i * 0.017) * t - 0.025 * t * t,
                              0.044 * t - 0.096 * t * t))
                    for t in steps
                ]
                tint = "958679" if k in (3, 12) else "dfcbb4"
                tube(head, points, [0.00083 * (1 - t * 0.94) for t in steps], tint, "silk", 5)
    if k in [0, 2, 4, 5, 8, 10]:
        for sign in [-1, 1]:
            for j in range(7):
                a = (mx - cx) * unit + sign * scale * (0.049 + random.random() * 0.02)
                h = Y + (cy - my) * unit - 0.005 * j
                z = Z + R + [0.018, 0, -0.003, 0.028, -0.012, 0.006, 0, 0, 0.018, 0, 0.018][k]
                length = scale * (0.392 + random.random() * 0.167)
                points = []
                radii = []
                for curve in range(10):
                    t = curve / 9
                    fall = (0.095 - 0.022 * j) * t - 0.043 * t * t
                    points.append((a + sign * t * length, h + fall, z + 0.058 * t - 0.113 * t * t))
                    radii.append(0.00103 * (1.0 - t * 0.9))
                tube(head, points, radii, "ded2ba", "silk", 5)
    if k == 8:

        def collar(a, b):
            height = 0.061 * b
            return (
                0.231 * sin(a),
                Y - 0.245 + height - 0.058 * cos(a),
                Z - 0.137 + 0.271 * cos(a) + height * 0.55,
            )

        surface(head, collar, "264555", "silk", 52, 4)
        ball(head, (0.074, Y - 0.289, Z + 0.142), (0.041, 0.044, 0.014), "b89051", "silk", n=16)
    finish()
    if barkleigh:
        tab = bpy.data.objects["tongue-skin"]
        tab.shape_key_add(name="Basis")
        pant = tab.shape_key_add(name="Pant")
        for pt, target in zip(pant.data, pant_pose):
            pt.co = target
    # Lower jaw shape key. The chin travels down and back on an arc.
    # The lip landmarks are local pixels in the face atlas before packing.
    skull = bpy.data.objects["head-face"]
    skull["lips"] = [lipX, lipY, mouthWidth]
    if dog:
        skull["nose"] = list(NOSES[k])
    skull.shape_key_add(name="Basis")
    jaw = skull.shape_key_add(name="JawOpen")
    for item, uv in zip(jaw.data, uvcoords[head]):
        x = uv[0] * 627 - lipX
        h = 627 * (1 - uv[1]) - lipY
        mask = sat((-item.co.y - 0.02) * 6)
        width = mouthWidth * (1.24 + sat(h / 97))
        a = sat((h + 15) / 31)
        swing = mask * exp(-((x / width) ** 2)) * a * a * (3 - 2 * a)
        cavity = mask * exp(-((x / (mouthWidth * 0.8)) ** 2) - (h / 15) ** 2)
        if dog:
            # The jaw's pole shares a position but has separate UVs around
            # the rear seam. Keep all copies together when the mouth opens.
            chin = (cy - bottom) * unit * height + 0.17
            cap = sat((chin + 0.042 - item.co.z) / 0.042)
            swing += (0.83 - swing) * cap
            cavity *= 1 - cap
        item.co.z -= depth * swing
        item.co.y += depth * (0.31 * swing + 0.21 * cavity)
    body.attach(head, "nape")
    head.rotation_euler = (-pi / 2, 0, 0)
    animate(body)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.export_scene.gltf(
        filepath=str(base / "models" / (names[k] + ".glb")),
        export_format="GLB",
        export_yup=True,
        export_extras=True,
        export_animations=True,
        export_animation_mode="ACTIVE_ACTIONS",
        export_frame_step=1,
        export_frame_range=True,
        export_cameras=False,
        export_lights=False,
        export_vertex_color="ACTIVE",
    )
    studio(body)
    # Store the full image inside the editable local .blend. The browser build
    # shares the texture with the roster, so GLBs export before this step.
    mat = mats["face"]
    nodes = mat.node_tree.nodes
    image = nodes.new("ShaderNodeTexImage")
    image.location = (-440, 300)
    image.image = bpy.data.images.load(
        str(base / "art" / (names[k] + ".webp" if k >= 8 else "roster%d.webp" % (k // 4)))
    )
    image.image.pack()
    mat.node_tree.links.new(image.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
    if k < 8:
        for ob in bpy.context.scene.objects:
            if ob.type == "MESH" and ob.active_material == mat:
                for item in ob.data.uv_layers.active.data:
                    item.uv.x = item.uv.x * 0.5 + (k % 2) * 0.5
                    item.uv.y = item.uv.y * 0.5 + (0.5 if k % 4 < 2 else 0)
    from mathutils import Matrix

    # Preview the same gaze and open-jaw keys in Blender on the clip timeline.
    import json

    for clip, (start, frames) in json.loads(body.obj["timings"]).items():
        beats = {
            "pop": 3,
            "chorus": 5,
            "echo": 2,
            "question": 2,
            "meow": 1,
            "honk": 1,
            "loud": 1,
            "roar": 1,
            "chomp": 1,
            "snap": 1,
            "stun": 1,
            "tilt": 1,
            "bubble": 1,
            "woof": 1,
            "zoomies": 2,
            "silent": 1,
            "offer": 1,
            "dance": 4,
            "disco": 2,
            "groove": 1,
            "shuffle": 1,
            "cling": 1,
            "tug": 2,
            "dexter": 1,
            "biscuit": 1,
            "squirrel": 1,
            "yap": 3,
            "chew": 3,
            "fetch": 1,
            "stampede": 2,
            "scrabble": 1,
            "gravel": 1,
            "houdini": 2,
            "drum": 4,
            "tremor": 1,
            "melon": 1,
            "perch": 1,
            "parade": 2,
            "fruit": 1,
        }.get(clip, 0)
        for frame in range(frames + 1):
            phase = frame / frames
            gaze = -0.578 + 0.068 * sin(phase * pi * 2)
            if k == 3:
                gaze -= 0.275
            if clip == "idle":
                gaze -= 0.211 * sin(pi * phase) ** 2
            if clip == "guard":
                gaze += 0.135 * phase
            if clip in ("tilt", "stun", "question"):
                gaze -= 0.243 * sin(phase * pi)
            if k == 10:
                gaze *= 0.32
            if k == 9:
                gaze -= 0.164
                if clip == "plead":
                    gaze -= 0.263 * sin(phase * pi)
            if rumi:
                gaze -= 0.115
                if clip == "lasers":
                    gaze += 0.434 * sin(phase * pi)
            if barkleigh:
                gaze -= 0.136
                if clip == "squirrel":
                    gaze += 0.315 * sin(phase * pi * 2)
                if clip == "fetch":
                    gaze += 0.37 * sin(phase * pi)
            if badger:
                gaze -= 0.12
            if gorilla or macaque:
                gaze *= 0.75 if gorilla else 0.49
            head.rotation_euler = (
                Matrix.Rotation(gaze, 4, "Y") @ Matrix.Rotation(-pi / 2, 4, "X")
            ).to_euler()
            head.keyframe_insert(data_path="rotation_euler", frame=start + frame)
            jaw.value = sin(phase * pi * beats) ** 2
            if barkleigh:
                smile = clip in ("idle", "hug", "stride")
                if smile:
                    jaw.value = 0.74 + 0.23 * sin(phase * pi * 3) ** 2
                pant.value = jaw.value if smile else 0
                pant.keyframe_insert(data_path="value", frame=start + frame)
            jaw.keyframe_insert(data_path="value", frame=start + frame)
    bpy.context.scene.frame_set(0)
    groom(body, image.image)
    bpy.ops.mesh.primitive_plane_add(size=1000, location=(0, 0, -0.001))
    floor = bpy.context.object
    floor.name = "Studio floor"
    floor.hide_set(True)
    floor.select_set(False)
    bpy.context.view_layer.objects.active = body.obj
    felt = bpy.data.materials.new("Slate")
    felt.use_nodes = True
    felt.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (
        0.032,
        0.044,
        0.057,
        1,
    )
    floor.data.materials.append(felt)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.type = "SOLID"
            area.spaces.active.shading.color_type = "TEXTURE"
            view = area.spaces.active.region_3d
            view.view_location = (0, 0, 0.91)
            view.view_distance = 3.4
            view.view_rotation = Euler((1.437, 0, 0.31), "XYZ").to_quaternion()
    bpy.ops.wm.save_as_mainfile(filepath=str(base / "blender" / (names[k] + ".blend")), compress=True)


args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
for i, n in enumerate(names):
    if not args or "all" in args or n in args:
        build(i)
