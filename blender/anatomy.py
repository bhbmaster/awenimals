"""Anatomical lofts, remeshing and Blender deform rigs. Authoring coordinates are Y up, Z forward."""

import bpy, bmesh, numpy as np
from math import pi
from conformation import PROFILES, PAW, SPECIES, species, trunk, limb, feline_tail
from mathutils import Vector as V, Quaternion


def local(p):
    return V((p[0], -p[2], p[1]))


def rgb(code):
    return (np.array(tuple(bytes.fromhex(code)), dtype=np.float32) / 255.0) ** 2.2


def sat(a):
    return np.clip(a, 0.0, 1.0)


def ramp(start, end, x):
    t = sat((x - start) / (end - start))
    return t * t * (3.0 - 2.0 * t)


def close_diagonal_contacts(field, step):
    # Surface nets assigns one vertex to each active cell. A checkerboard of
    # signs on a shared cell face would give the same edge four incident
    # polygons. At narrow hock creases and between toes, join the diagonal
    # contacts by moving the nearest exterior sample just inside the coat.
    for _ in range(4):
        changed = False
        for axis in range(3):
            f = np.moveaxis(field, axis, 0)
            inside = f < 0
            a, b = inside[:, :-1, :-1], inside[:, 1:, :-1]
            c, d = inside[:, 1:, 1:], inside[:, :-1, 1:]
            for i, j, k in np.argwhere((a == c) & (b == d) & (a != b)):
                corners = f[i, j:j + 2, k:k + 2]
                exterior = np.where(corners >= 0, corners, np.inf)
                corners[np.unravel_index(exterior.argmin(), (2, 2))] = -0.1 * step
                changed = True
        if not changed:
            break


def curl_fleece(mesh, points, colors):
    # Tufts in the skinned mesh give Rumi a wavy silhouette even when the
    # renderer hides individual guard hairs. Warp the ridges around each leg.
    x, y, z = points.T
    lock = np.sin(42 * x + 33 * z + 1.1 * np.sin(39 * y + 15 * x))
    fold = np.cos(54 * y + 19 * x + 0.94 * np.sin(40 * z - 13 * y))
    bend = np.sin(30 * z - 38 * x - 28 * y + 0.83 * np.cos(26 * x + 14 * z))
    crest = 0.5 + 0.19 * lock + 0.17 * fold + 0.14 * bend
    # Finer plume on the tail. Do not displace the soles or the underside of the jaw.
    scale = ramp(0.01, 0.073, y) * ramp(1.36, 1.13, y)
    scale *= 0.47 + 0.53 * ramp(-1.04, -0.617, z)
    depth = scale * (0.019 * crest - 0.004)
    colors *= (1 + scale * (0.14 * crest - 0.095))[:, None]
    coords = np.empty((len(points), 3), np.float32)
    normals = np.empty_like(coords)
    mesh.vertices.foreach_get("co", coords.ravel())
    mesh.vertices.foreach_get("normal", normals.ravel())
    coords += normals * depth[:, None]
    mesh.vertices.foreach_set("co", coords.ravel())
    mesh.update()


def coat(k, points):
    """Body-specific markings in rest coordinates; shading follows the same skin weights."""
    x, y, z = points.T
    if k in SPECIES:
        return species(k).color(x, y, z)
    patch = np.sin(x * 19 + np.cos(z * 12)) * np.sin(y * 24 + np.sin(x * 14))
    edge = 0.012 * patch + 0.009 * np.sin(y * 63 + x * 28) + 0.008 * np.sin(z * 51 - y * 9)
    base = [
        "eee2cf",
        "e2bb91",
        "f0e7db",
        "c17634",
        "d3baa4",
        "ede1d7",
        "745052",
        "4e3022",
        "efe6dd",
        "db9c60",
        "f4ede3",
        "f3f1ed",
        "242328",
    ][k]
    c = np.tile(rgb(base), (len(x), 1))

    def paint(col, f):
        a = sat(f)[:, None]
        c[:] = c * (1 - a) + rgb(col) * a

    flank = y + 0.22 * abs(x) + edge
    if k == 0:
        paint("ffc886", ramp(0.91, 1.24, flank) * 0.45)
        paint("fffaf1", ramp(0.8, 0.26, flank) * 0.65)
    if k == 1:
        paint("f6e7d7", ramp(-0.16, 0.147, z + edge))
        paint("cea06a", ramp(-0.08, -0.34, z) * 0.84)
    if k == 2:
        paint(
            "25252a",
            ramp(-0.73, -0.98, z + patch * 0.028) + ramp(0.92, 1.26, flank) * ramp(0.2, -0.43, z),
        )
    if k == 3:
        paint("92522f", ramp(0.99, 1.29, flank) * 0.81)
        paint(
            "f4e1c8",
            ramp(0.55, 0.27, flank - 0.21 * z + edge)
            + ramp(0.36, 0.72, z - 0.16 * y + edge)
            + ramp(0.33, 0.13, y + edge),
        )
        paint("ffefdd", ramp(-0.76, -0.89, z + edge) * ramp(1.12, 1.5, y))
    if k == 9:
        # Golden saddle, pale socks and a lighter wavy chest.
        paint("bc7133", ramp(0.98, 1.39, flank + 0.023 * patch) * 0.72)
        paint("efbc7d", ramp(0.94, 0.65, flank + edge) * 0.68)
        paint("f3d4a7", ramp(0.69, 0.126, y + edge) * 0.92 + ramp(0.36, 0.9, z - 0.12 * y + edge))
        paint("f9deba", ramp(0.9, 0.59, flank + edge) * ramp(0.24, 0.76, z + edge))
        paint("b76b33", 0.042 * (1 + np.sin(53 * y + 16 * z + 2 * patch)))
    if k == 11:
        # The single apricot patch starts on top of the croup and fades into
        # white fleece a short way down the tail, with an uneven feathered edge.
        saddle = (x / 0.128) ** 2 + ((z + 0.607) / 0.176) ** 2
        paint("fffdf9", ramp(0.5, 0.96, y + edge) * 0.58)
        paint("faf8f1", ramp(0.26, 0.095, y + edge) * 0.67)
        paint("dba978", 0.87 * ramp(1.4, 0.38, saddle + 12 * edge) * ramp(0.78, 0.94, y + edge))
    if k == 12:
        # Barkleigh's black sleeves taper farther down the outer forearms.
        # Warm inner thighs and belly give way to sandy legs and ivory toes.
        side = abs(x)
        front = ramp(-0.13, 0.21, z)
        cuff = 0.535 + 0.21 * ramp(0.24, 0.116, side) + 0.12 * (z - 0.52)
        thigh = 0.433 + 0.38 * ramp(0.265, 0.107, side) + 0.17 * (z + 0.46)
        hem = cuff * front + thigh * (1 - front)
        legs = ramp(hem + 0.038, hem - 0.034, y + edge)
        belly = ramp(0.86, 0.746, y + 0.76 * side + 0.13 * z + edge)
        paint("c18a54", np.maximum(legs, belly))
        paint("d9b58a", ramp(0.41, 0.095, y + edge) * 0.74 + belly * 0.41)
        paint("e4d1b5", ramp(0.202, 0.094, y + edge))
        # Two light patches, divided by the narrow black streak on her chest.
        bib = ((side - 0.137) / 0.133) ** 2 + ((y - 0.813 - 0.19 * side) / 0.173) ** 2
        bib = ramp(1.29, 0.67, bib + edge * 7) * ramp(0.55, 0.699, z + edge)
        paint("d9b58a", bib)
        paint("e4d1b5", bib * ramp(0.205, 0.081, side) * 0.61)
    if k == 4:
        paint("6a473c", ramp(-0.35, -1.08, z + edge) + ramp(0.41, 0.123, y) * 0.81)
        paint("fff2de", ramp(0.33, 0.71, z) + ramp(0.166, 0.095, y + edge))
    if k in (5, 8):
        # The saddle is broken up with smaller ticking and short tapered branches.
        scar = 0.049 * np.cos(x * 12 + y * 5) + 0.043 * np.sin(z * 18 + y * 6) + 0.044 * patch
        cap = ramp(0.631 if k == 8 else 0.84, 0.773 if k == 8 else 0.975, flank + scar)
        cap *= ramp(
            0.342 if k == 8 else 0.38,
            0.184 if k == 8 else 0.231,
            z + 0.112 * np.sin(y * 8 + x * 6) + edge,
        )
        cap *= ramp(0.438, 0.67, y - edge + 0.049 * np.sin(z * 15))
        phase = (z + 0.053 * np.sin(10 * y + x * 3) + 0.182 * (1 - y) ** 2 + edge * 0.75) * 36
        fine = (
            0.72 * np.cos(z * 85 + np.sin(y * 53))
            + 0.62 * np.cos(x * 97 + z * 21)
            + 0.55 * np.sin(y * 73 + z * 53)
        )
        stripe = ramp(-0.22, 0.66, np.sin(phase) + 0.27 * np.sin(y * 23) + 0.25 * fine)
        spine = ramp(1.0, 1.274, y + edge - 0.018 * np.sin(25 * z))
        paint("755e4b" if k == 8 else "a18467", cap)
        paint(
            "332623",
            cap
            * (
                stripe * (0.57 + 0.18 * patch)
                + 0.48 * spine
                + 0.123 * fine
                + 0.098 * np.sin(phase * 0.56)
            ),
        )
        paint("c4a484", cap * ramp(0.3, 1.8, fine) * 0.139)
        paint("fff7ed", ramp(0.21, 0.57, z) * 0.61)
    if k == 6:
        paint("b57671", ramp(0.8, 0.27, flank) * 0.85)
        paint("544039", ramp(0.79, 1.21, flank))
        paint("ab8275", (0.51 * patch + 0.49) * 0.26)
        paint("8c5e59", ramp(0.28, 0.52, z + edge) * 0.61)
        paint("573e40", ramp(0.158, 0.069, y))
    if k == 7:
        paint("241a16", ramp(0.81, 1.34, flank) * 0.77)
        paint("302928", ramp(0.24, 0.15, y))
    underside = 0.68 + 0.32 * ramp(0.03, 0.57, y)
    return sat(c * (underside * (0.983 + 0.048 * patch + 0.021 * np.cos(z * 49 + 14 * y)))[:, None])


class Skeleton:
    def __init__(self, k, neck, mats):
        self.k = k
        self.mats = mats
        self.origin = {}
        self.vol = []
        self.neck = V(neck)
        self.tail = []
        self.chains = []
        self.ankles = {}
        self.bird = k == 7
        self.emmy = k == 1
        self.hip = k == 6
        self.dog = k in (3, 9, 11, 12)
        # Lay out joint positions and overlapping muscle volumes first.
        # The same bone names link those volumes to the rig and skin weights.
        self.body()
        self.rig()
        self.surface()

    def bone(self, name, p):
        self.origin[name] = V(p)
        return name

    def muscle(self, group, center, radii, tilt=0):
        self.vol.append((group, V(center), V(radii), Quaternion((1, 0, 0), tilt)))

    def bridge(self, group, a, b, r, width=1.0, over=0.65):
        a, b = V(a), V(b)
        self.vol.append(
            (
                group,
                (a + b) * 0.5,
                V((r * width, (b - a).length * 0.5 + r * over, r)),
                V((0, 1, 0)).rotation_difference(b - a),
            )
        )

    def body(self):
        k = self.k
        self.radius = B = PROFILES[k][0]
        self.H = H = PROFILES[k][1]
        self.length = L = PROFILES[k][2]
        if k in SPECIES:
            return species(k).body(self)
        if k == 10:
            from dancer import body

            body(self)
            return
        if self.emmy:
            self.bone("somersault", (0, 0.726, 0.028))
        self.bone("pelvis", (0, H - 0.02, -L * 0.84))
        self.bone("lumbar", (0, H, 0))
        self.bone(
            "rib", (0, H - (0.048 if k in [0, 2, 4, 5, 8] else 0.013 if self.dog else 0), L * 0.68)
        )
        self.bone("nape", self.neck)
        if self.bird:
            self.muscle("lumbar", (0, 0.724, -0.018), (0.487, 0.649, 0.482))
            self.muscle("pelvis", (0, 0.54, -0.063), (0.479, 0.402, 0.48))
            self.muscle("rib", (0, 1.063, 0.023), (0.414, 0.452, 0.384))
            self.bridge("rib", (0, 0.982, 0.042), self.neck + V((0, 0.18, 0.02)), 0.317)
        elif self.emmy:
            self.muscle("pelvis", (0, 0.526, -0.118), (0.154, 0.226, 0.167), 0.05)
            self.muscle("lumbar", (0, 0.722, -0.048), (0.141, 0.258, 0.152), 0.41)
            self.muscle("rib", (0, 0.887, 0.057), (0.175, 0.277, 0.192), 0.38)
            self.bridge("rib", (0, 0.975, 0.064), self.neck + V((0, 0.139, 0.003)), 0.144)
        elif not self.hip:
            trunk(self)
        else:
            rear = 0.965 if not self.hip else 1.0
            self.muscle("pelvis", (0, H - 0.016, -L * 0.87), (B * rear, B * 1.072, B * 1.09), -0.118)
            self.muscle("lumbar", (0, H + 0.034, -0.18), (B * 0.84, B * 0.926, L * 1.04), 0.094)
            self.muscle("lumbar", (0, H - 0.044, -0.052), (B * 0.939, B * 1.026, L * 0.961), 0.10)
            self.muscle("rib", (0, H + 0.044, L * 0.456), (B * 1.012, B * 1.074, L * 0.837), -0.022)
            self.muscle("rib", (0, H + 0.108, L * 0.76), (B * 0.907, B * 1.017, L * 0.552), 0.31)
            # Slope from withers to occiput. The neck follows the lower jaw from behind.
            n = self.neck
            self.bridge("rib", (0, H + 0.089, L * 0.484), n + V((0, 0.13, -0.10)), B * 0.716, 1.0, 0.64)
            self.bridge(
                "nape",
                (0, H + 0.119, L * 0.794),
                n + V((0, 0.13, 0.004)),
                B * (0.728 if self.hip else 0.716),
            )
            if k in (2, 3, 4, 8):
                self.muscle("rib", (0, H + 0.036, L * 0.732), (B * 0.756, B * 1.077, B * 0.75), 0.14)
            if self.hip:
                self.muscle("lumbar", (0, 0.685, -0.055), (0.491, 0.473, 0.81))
                self.muscle("rib", (0, 0.855, 0.288), (0.415, 0.445, 0.518))
        for s, l in [(-1, "L"), (1, "R")]:
            for front in [True, False]:
                side = s * B * (0.696 if front else 0.712)
                if self.emmy and front:
                    self.bone("arm" + l, (s * 0.126, 0.922, 0.141))
                    self.bridge("arm" + l, (s * 0.138, 0.958, 0.146), (s * 0.157, 0.826, 0.217), 0.047)
                    self.bridge("arm" + l, (s * 0.157, 0.82, 0.219), (s * 0.129, 0.859, 0.241), 0.041)
                    continue
                if self.bird and front:
                    self.bone("arm" + l, (s * 0.35, 1.112, 0.027))
                    self.bridge(
                        "arm" + l, (s * 0.363, 1.084, 0.009), (s * 0.55, 0.71, -0.048), 0.154, 0.592
                    )
                    self.bridge(
                        "arm" + l, (s * 0.543, 0.804, -0.044), (s * 0.561, 0.378, -0.17), 0.107, 0.635
                    )
                    continue
                if not self.bird and not self.hip:
                    limb(self, front, s, l)
                    continue
                r = [0.066, 0.055, 0.082, 0.079, 0.085, 0.073, 0.145, 0.08, 0.086][k]
                if self.bird:
                    side = s * 0.185
                    A = V((side, 0.422, -0.129))
                    E = V((side, 0.262, -0.03))
                    W = V((side, 0.086, -0.023))
                elif front:
                    # Scapula, elbow behind the chest, metacarpus forward.
                    A = V((side, H + 0.067, L * 0.756))
                    E = V((side, H * 0.602, L * 0.636))
                    W = V((side, 0.107, L * 0.785))
                else:
                    # Prominent stifle; the heel sits behind it.
                    A = V((side, H + 0.041, -L * 0.86))
                    E = V((side, H * 0.548, -L * 0.596))
                    W = V((side, 0.121, -L * 0.976))
                if self.hip:
                    W.y = 0.129
                a = self.bone(("arm" if front else "foot") + l, A)
                e = self.bone(("elbow" if front else "shin") + l, E)
                w = self.bone(("paw" if front else "toe") + l, W)
                self.chains.append((front, s, a, e, w))
                upper = (1.46 if front else 1.665) if not self.hip else 1.069
                self.bridge(a, A + V((0, 0.06, 0)), E, r * upper, 0.87)
                if not self.bird:
                    self.muscle(a, A + V((0, -0.037, 0.014)), (r * upper, r * 2.28, r * upper * 1.26))
                if not front and not self.bird and not self.hip:
                    ankle = W + V((0, (E.y - W.y) * 0.39, -0.125 if not self.emmy else -0.057))
                    self.bridge(e, E, ankle, r * 1.119, 0.912)
                    self.bridge(e, ankle, W, r * 0.819, 0.867)
                else:
                    wrist = E.lerp(W, 0.86)
                    wrist.z -= 0.025
                    self.bridge(e, E, wrist, r * 0.927, 0.966)
                    self.bridge(e, wrist, W, r * 0.786, 0.915)
                    self.bridge(e, E, E.lerp(W, 0.53), r * 1.059, 0.952)
                self.muscle(e, W + V((0, 0.028, -0.002)), (r * 0.802, r * 1.039, r * 0.845))
                # Pads, carpal pad, individually graded toes, and flat sole.
                length = 1.84 if self.bird else 1.0
                pad = V((W.x, r * 0.875, W.z + 0.044))
                self.muscle(w, pad, (r * 1.079, r * 0.847, r * 1.349 * length))
                for i in range(4):
                    off = i - 1.5
                    self.muscle(
                        w,
                        pad + V((off * r * 0.583, -r * 0.219, (1.32 - 0.26 * abs(off)) * r * length)),
                        (r * 0.346, r * 0.667, r * 0.78 * length),
                    )
        if not self.bird and not self.hip:
            ctr = V((0, H + 0.117, -L * 1.22)) if not self.emmy else V((0, 0.57, -0.257))
            if k == 9:
                # A retriever carries a feathered tail level with the back.
                ctr = V((0, H + 0.082, -L * 1.15))
                path = [
                    (0.058 * np.sin(3 * u), -0.239 * np.sin(2.45 * u) + 0.193 * u**3, -0.967 * u)
                    for u in [i / 13 for i in range(14)]
                ]
            elif k == 11:
                # A loose downward curve with a raised, softly tapered tip.
                ctr = V((0, H + 0.087, -L * 1.142))
                path = [
                    (0.056 * u, -0.325 * np.sin(2.57 * u), -0.585 * u)
                    for u in [i / 12 for i in range(13)]
                ]
            elif k == 12:
                # Her fine tail extends behind the croup before curving up.
                ctr = V((0, H + 0.103, -L * 1.14))
                path = [
                    (0.049 * u, 0.441 * u**2 - 0.047 * u, -0.86 * u + 0.174 * u**2)
                    for u in [i / 12 for i in range(13)]
                ]
            elif self.dog:
                path = [
                    (0, 0, 0),
                    (0.027, 0.128, -0.128),
                    (0.061, 0.331, -0.188),
                    (0.082, 0.483, -0.11),
                    (0.107, 0.552, 0.026),
                    (0.126, 0.534, 0.186),
                    (0.145, 0.443, 0.27),
                    (0.182, 0.345, 0.239),
                ]
            elif self.emmy:
                path = [
                    (0, 0, 0),
                    (0, 0.004, -0.131),
                    (0, 0.096, -0.201),
                    (0.046, 0.224, -0.19),
                    (0.079, 0.294, -0.085),
                    (0.084, 0.235, 0.016),
                ]
            else:
                path = feline_tail(k)
            prev = ctr
            for i, pt in enumerate(path):
                point = ctr + V(pt)
                name = self.bone("tail%02d" % i, point)
                self.tail.append(name)
                u = i / (len(path) - 1)
                if k == 11:
                    rad = 0.078 * (1 - 0.61 * u**4)
                    fringe = 0.049 * np.sin(pi * u) ** 2
                    self.muscle(
                        name, point + V((0, -fringe * 0.78, 0)), (rad, rad + fringe, rad * 1.16)
                    )
                elif k == 12:
                    rad = 0.065 - 0.028 * u - 0.014 * u**3
                else:
                    rad = [0.048, 0.038, 0.073, 0.142, 0.099, 0.067, 0, 0, 0.086, 0.096][k] * (
                        1.0 - 0.33 * i / len(path)
                    )
                if k == 9:
                    rad *= 1 - 0.65 * u**4
                    fringe = 0.107 * np.sin(np.pi * u) ** 0.76
                    self.muscle(
                        name, point + V((0, -fringe * 0.6, 0)), (rad * 0.91, rad + fringe, rad * 1.72)
                    )
                if i:
                    self.bridge(name, prev, point, rad, 1.0, 0.839)
                    if k == 12:
                        self.muscle(name, prev.lerp(point, 0.5), (rad, rad, rad))
                self.muscle(name, point, (rad, rad, rad))
                prev = point

    def rig(self):
        arm = bpy.data.armatures.new("Anatomy")
        rig = self.obj = bpy.data.objects.new("Rig", arm)
        bpy.context.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        # Independent deformation controls share the same rest axes. The pose solver
        # constrains the two-bone leg chains, so the soles can stay planted.
        for name, p in self.origin.items():
            b = arm.edit_bones.new(name)
            if self.emmy and name != "somersault":
                b.parent = arm.edit_bones["somersault"]
            b.head = local(p)
            b.tail = b.head + V((0, 0, 0.092))
            b.align_roll(V((0, -1, 0)))
        bpy.ops.object.mode_set(mode="OBJECT")
        rig.select_set(False)
        rig.show_in_front = False
        arm.display_type = "STICK"

    def attach(self, ob, name):
        ob.parent = self.obj
        ob.parent_type = "BONE"
        ob.parent_bone = name
        ob.location = (0, -0.092, 0)
        ob.rotation_euler = (0, 0, 0)
        ob.rotation_quaternion = Quaternion()

    def surface(self):
        # The sculpt is a smooth union. Only sample narrow bands around each
        # muscle. Crossing cells get one shared vertex and quads along their edges.
        k = self.k
        step = 0.0195 if k not in [1, 6, 7] else (0.0168 if self.emmy else 0.0245)
        if k == 11:
            # Keep the gaps below the toe tufts clear of ambiguous cell crossings.
            step = 0.0196
        lo = np.array([-0.824, -0.13, -1.78])
        hi = np.array([0.824, 2.21, 1.18])
        if k == 14:
            # Broad shoulders and forward knuckles of the silverback.
            lo[0], hi[0], hi[2], step = -1.055, 1.055, 1.32, 0.020764
        if k == 15:
            step = 0.01655
        shape = np.ceil((hi - lo) / step).astype(int)
        field = np.full(shape, 2.0, dtype=np.float32)
        parts = []
        for group, p, r, q in self.vol:
            R = np.asarray(q.to_matrix())
            f = np.asarray(p)
            scale = np.asarray(r)
            span = abs(R) @ scale + 0.137
            a = np.maximum(((f - span - lo) / step).astype(int), 0)
            b = np.minimum(((f + span - lo) / step + 1).astype(int), shape)
            section = tuple(slice(i, j) for i, j in zip(a, b))
            xyz = np.indices(b - a, dtype=np.float32).transpose(1, 2, 3, 0)
            points = lo + step * (xyz + a)
            points[..., 1] = np.maximum(points[..., 1], -0.14)
            # In the muscle's own axes, dividing by its radii turns the
            # ellipsoid into a unit sphere. Negative values lie inside it.
            dist = (np.linalg.norm((points - f) @ R / scale, axis=3) - 1.0) * np.min(scale)
            old = field[section]
            blur = min(0.087, np.min(scale) * 0.63)
            if group.startswith(("paw", "toe", "tail")):
                blur *= 0.59
            field[section] = np.minimum(dist, old) - np.maximum(blur - abs(old - dist), 0.0) ** 2 / (
                4 * blur
            )
            parts.append((group, f, scale, R))
        field = np.maximum(field, -(lo[1] + np.arange(shape[1]) * step)[None, :, None] + 0.002)
        if self.dog or self.emmy:
            close_diagonal_contacts(field, step)
        inside = field < 0
        idx = np.full(shape, -1, np.int32)
        sums = np.zeros((*shape, 3), np.float32)
        counts = np.zeros(shape, np.int16)
        faces = []
        for axis in range(3):
            a, b = (axis + 1) % 3, (axis + 2) % 3
            starts = np.array(np.where(np.diff(inside, axis=axis))).T
            e = np.eye(3, dtype=np.int32)
            ends = starts + e[axis]
            V = field[tuple(starts.T)]
            W = field[tuple(ends.T)]
            # Opposite signs mark an edge that crosses the skin. Interpolate
            # the crossing and share it among the four cells around that edge.
            pos = starts + (V / (V - W))[:, None] * e[axis]
            ring = np.stack((starts, starts - e[a], starts - e[a] - e[b], starts - e[b]), axis=1)
            ring[V >= 0] = ring[V >= 0, ::-1, :]
            faces.append(ring)
            for i in range(4):
                block = tuple(ring[:, i, :].T)
                sums[block] += pos
                counts[block] += 1
        active = counts > 0
        points = lo + (sums[active] / counts[active, None]) * step
        idx[active] = np.arange(len(points))
        polys = idx[tuple(np.concatenate(faces).transpose(2, 0, 1))]
        sk = "skin" if self.hip else "fur"
        mesh = bpy.data.meshes.new("Body")
        mesh.from_pydata(points[:, [0, 2, 1]] * [1, -1, 1], [], polys.tolist())
        mesh.update()
        obj = bpy.data.objects.new("Body", mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(self.mats[sk])
        bm = bmesh.new()
        bm.from_mesh(mesh)
        for _ in range(3):
            bmesh.ops.smooth_vert(
                bm, verts=bm.verts[:], factor=0.62, use_axis_x=True, use_axis_y=True, use_axis_z=True
            )
        bm.to_mesh(mesh)
        bm.free()
        obj.parent = self.obj
        obj.modifiers.new("Skin", "ARMATURE").object = self.obj
        # Distance-weighted influences across joints, limited to four per vertex for WebGL.
        names = list(self.origin)
        weights = np.zeros((len(points), len(names)), np.float32)
        for group, p, r, R in parts:
            value = (np.linalg.norm(((points - p) @ R) / r, axis=1) - 1.0) * np.min(r)
            f = (
                0.038
                if group.startswith(("tail", "paw", "toe", "wrist", "hock"))
                else 0.052
                if group.startswith(("arm", "foot", "elbow", "shin"))
                else 0.067
            )
            col = names.index(group)
            weights[:, col] = np.maximum(weights[:, col], np.exp(-value / f))
        # Relax the binding along the actual surface. Vertices on opposite
        # sides of the armpit can be close in space but far along the skin.
        # Use face edges to soften abrupt creases at wrists and folded knees.
        weights /= np.maximum(1e-8, weights.sum(axis=1, keepdims=True))
        src = polys.ravel()
        dst = np.roll(polys, 1, axis=1).ravel()
        degree = np.bincount(src, minlength=len(points))
        for _ in range(9):
            for col in range(weights.shape[1]):
                values = weights[:, col]
                adjacent = np.bincount(src, weights=values[dst], minlength=len(points))
                values[:] = 0.32 * values + 0.68 * (adjacent / np.maximum(1, degree))
        # Dropping weaker links removes some weight. Rescale the strongest
        # four to sum to one before assigning them to Blender vertex groups.
        picks = np.argsort(-weights, axis=1)[:, :4]
        vals = np.take_along_axis(weights, picks, axis=1)
        vals /= np.sum(vals, axis=1, keepdims=True)
        colors = coat(k, points)
        if k == 11:
            curl_fleece(mesh, points, colors)
        for i, bone in enumerate(self.tail):
            mask = picks[:, 0] == names.index(bone)
            if k == 3:
                part = points[mask]
                fringe = 0.026 * np.sin(part[:, 1] * 68) + 0.032 * np.sin(
                    part[:, 0] * 40 + part[:, 2] * 28
                )
                light = ramp(-0.847, -0.534, part[:, 2] + fringe) * ramp(1.12, 1.38, part[:, 1])
                colors[mask] = rgb("c17937") + (rgb("f0dfc9") - rgb("c17937")) * light[:, None]
            if k == 9:
                t = points[mask]
                light = ramp(1.065, 0.746, t[:, 1] + 0.022 * np.sin(t[:, 2] * 57))
                colors[mask] = rgb("c78343") + (rgb("f5cd90") - rgb("c78343")) * light[:, None]
            if k == 10:
                a, b, c = points[mask].T
                rings = 0.56 + 0.43 * np.sin(36 * (b - a - c * 0.48) + 0.47 * np.sin(47 * c))
                colors[mask] = rgb("30221b") + (rgb("715239") - rgb("30221b")) * rings[:, None]
            if k in (2, 4):
                colors[mask] = rgb("312627" if k == 2 else "513a2c")
            if k in (5, 8):
                colors[mask] = rgb("604c3f") * (
                    0.74 + 0.41 * np.sin((points[mask, 1] - points[mask, 2]) * 31)[:, None]
                )
        for front, side, a, e, w in self.chains:
            pad = self.origin[w]
            x, y, z = points.T
            line = np.cos((x - pad.x) * (2 * pi / (PAW[k] * 0.586)))
            crease = (
                ramp(0.29, 1, line)
                * ramp(0.117, 0.054, y)
                * ramp(0.065, 0.146, z - pad.z)
                * ramp(0.32, 0.197, z - pad.z)
                * ramp(0.14, 0.069, abs(x - pad.x))
            )
            colors *= 1.0 - 0.46 * crease[:, None]
            if k == 12:
                # Dark nails end each of her four pale toes.
                d = abs(x - pad.x) / PAW[k]
                tips = ramp(0.148, 0.166, z - pad.z + 0.015 * d)
                tips *= ramp(0.08, 0.043, y) * ramp(1.29, 1.05, d) * ramp(0.218, 0.193, z - pad.z)
                tips *= ramp(0.17, -0.72, line)
                colors[:] += (rgb("2d2625") - colors) * tips[:, None]
        if k == 7:
            colors[abs(points[:, 0]) > 0.48] *= 0.72
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set(
            "color", np.column_stack((colors, np.ones(len(colors)))).astype("f").ravel()
        )
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        groups = [obj.vertex_groups.new(name=n) for n in names]
        for i, (indices, values) in enumerate(zip(picks, vals)):
            for j, w in zip(indices, values):
                if w > 0.003:
                    groups[j].add([i], float(w), "REPLACE")
        # A flowing UV hair direction from the shoulder across the ribs, down the limbs.
        x, y, z = points.T
        blend = ramp(0.52, 0.97, y)
        horiz = (x * 0.65 + abs(x) * 0.45 + z * 0.983 - y * 0.21) * (1 - blend) + (
            x * 0.63 + 0.72 * y + z * 0.46
        ) * blend
        vert = y + z * 0.39 * blend - 0.036 * np.sin(z * 5.3 + 0.44)
        uv = np.stack([horiz, vert], axis=1) * 1.776
        layer = mesh.uv_layers.new(name="Coat")
        ind = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get("vertex_index", ind)
        layer.data.foreach_set("uv", uv[ind].astype("f").ravel())
        print("Sculpt", k, len(points), "vertices", len(polys), "quads")
