"""Skin-fitted collars and Rumi's padded Y harness, bound to the body rig."""

import bpy
from math import cos, sin, pi
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
from anatomy import local, rgb


def harness(body):
    skin = bpy.data.objects["Body"]
    mesh = skin.data
    mesh.calc_loop_triangles()
    triangles = [tuple(f.vertices) for f in mesh.loop_triangles]
    points = [v.co.copy() for v in mesh.vertices]
    tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)
    basis = [V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))]
    verts, faces, colors, groups = [], [], [], []
    scarlet, red, trim = "f12b36", "ca102d", "26202b"

    def sample(start, ray, lift):
        # Interpolate the same four-bone influences used by the underlying skin.
        hit, normal, tri, _ = tree.ray_cast(local(start), local(ray))
        corners = triangles[tri]
        # Map the hit to the three unit axes. The resulting x, y and z are
        # the shares of each corner's bone weights to give this strap vertex.
        coords = barycentric_transform(hit, *(points[i] for i in corners), *basis)
        weights = {}
        for index, amount in zip(corners, coords):
            for g in mesh.vertices[index].groups:
                weights[g.group] = weights.get(g.group, 0) + max(0, amount) * g.weight
        best = sorted(weights.items(), key=lambda item: -item[1])[:4]
        total = sum(w for _, w in best)
        # Mostly radial offset avoids roughness from individual curls.
        outward = (local(ray) + normal * 0.24).normalized()
        return hit + lift * outward, [(i, w / total) for i, w in best]

    def vertex(point, binding, color):
        verts.append(point)
        groups.append(binding)
        colors.extend((*rgb(color), 1.0))

    def strap(path, half, segments, lift, collar=False, closed=True):
        # Rolled dark piping and a slightly raised scarlet webbing core.
        hem = "971221" if collar else trim
        profile = [
            (-1, -0.018, hem),
            (-1, -0.003, hem),
            (-0.78, 0, hem),
            (-0.70, 0.002, red),
            (0, 0.005, scarlet),
            (0.70, 0.002, red),
            (0.78, 0, hem),
            (1, -0.003, hem),
            (1, -0.018, hem),
        ]
        base, n = len(verts), len(profile)
        for i in range(segments + (0 if closed else 1)):
            origin, ray, across = path(i / segments)
            for width, rise, color in profile:
                pt, weights = sample(origin + across * (width * half), ray, lift + rise)
                vertex(pt, weights, color)
        for i in range(segments):
            a = base + i * n
            b = base if i == segments - 1 and closed else a + n
            for j in range(n):
                k = (j + 1) % n
                faces.append((a + j, b + j, b + k, a + k))
        return verts[base + n // 2], groups[base + n // 2]

    def band(center, tilt):
        def loop(t):
            a = 2 * pi * t
            ray = V((sin(a), -sin(tilt) * cos(a), cos(tilt) * cos(a)))
            return V(center), ray, V((0, cos(tilt), sin(tilt)))

        return loop

    if body.k == 12:
        # Barkleigh's collar has a broad teal pad, a narrower patterned
        # front strap and two raised graphite keepers on either side.
        path = band((0, 1.224, 0.643), 0.66)
        count = 128
        sections = [(-1, 0), (-1, 0.012), (-0.8, 0.018), (0, 0.021),
                    (0.8, 0.018), (1, 0.012), (1, 0)]
        n = len(sections)
        for i in range(count):
            origin, ray, across = path(i / count)
            front = i if i < count // 2 else i - count
            keeper = front in (-10, -9, -8, 3, 4)
            pad = front < -10 or front > 4
            half = 0.054 if pad else 0.044 if keeper else 0.034
            for w, rise in sections:
                if keeper:
                    tint = "39363c" if abs(w) == 1 else "817e80"
                elif pad:
                    tint = "173843" if abs(w) == 1 else "348494" if w == 0 else "256775"
                elif front in (-6, -4):
                    tint = "89ccc0"
                else:
                    tint = "e4d9c7" if abs(front) < 2 - 1.8 * w else "665f60"
                pt, weight = sample(origin + across * (w * half), ray, rise + (0.012 if keeper else 0.004))
                vertex(pt, weight, tint)
        for i in range(count):
            a, b = i * n, ((i + 1) % count) * n
            for j in range(n):
                k = (j + 1) % n
                faces.append((a + j, b + j, b + k, a + k))
        return bind(body, skin, verts, faces, colors, groups, "Teal collar")

    clasp, binding = strap(band((0, 1.09, 0.595), 0.57), 0.034, 48, 0.035, collar=True)
    strap(band((0, 0.942, 0.415), 0.52), 0.044, 60, 0.043)
    strap(band((0, body.H, 0.102), 1.44), 0.041, 52, 0.037)

    # Run the breastplate under the sternum between the forelegs.
    pivot = V((0, body.H, 0.23))

    def keel(t):
        angle = 0.07 + 1.86 * t
        return pivot, V((0, -sin(angle), cos(angle))), V((1, 0, 0))

    strap(keel, 0.059, 34, 0.041, closed=False)

    # Use the clasp's weights throughout the pendant to preserve its shape.
    def medal(origin, radius, tint, star=False):
        base = len(verts)
        for z, scale, pigment in [(-0.007, 0.92, trim), (0.0, 1, trim), (0.006, 0.84, tint)]:
            for j in range(20):
                a = j * pi / 10
                r = radius * scale * (0.64 if star and j % 4 == 2 else 1)
                vertex(origin + local((r * sin(a), r * cos(a), z)), binding, pigment)
        for j in range(40):
            nxt = j + 1 if j % 20 != 19 else j - 19
            faces.append((base + j, base + j + 20, base + nxt + 20, base + nxt))
        faces.append(tuple(base + j for j in range(20)))
        faces.append(tuple(base + j for j in range(59, 39, -1)))

    medal(clasp + local((0, -0.036, 0.006)), 0.022, "cfd4da")
    medal(clasp + local((0, -0.091, 0.021)), 0.064, "08b8aa", True)

    bind(body, skin, verts, faces, colors, groups, "Red harness")


def bind(body, skin, verts, faces, colors, groups, name):
    web = bpy.data.meshes.new("Rumi webbing" if body.k == 11 else "Barkleigh webbing")
    web.from_pydata(verts, [], faces)
    web.update()
    web.materials.append(body.mats["silk"])
    attr = web.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    attr.data.foreach_set("color", colors)
    web.polygons.foreach_set("use_smooth", [True] * len(faces))
    obj = bpy.data.objects.new(name, web)
    bpy.context.collection.objects.link(obj)
    obj.parent = body.obj
    joints = [obj.vertex_groups.new(name=g.name) for g in skin.vertex_groups]
    for i, weights in enumerate(groups):
        for j, w in weights:
            if w > 0:
                joints[j].add([i], w, "REPLACE")
    obj.modifiers.new("Follow coat", "ARMATURE").object = body.obj
