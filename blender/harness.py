"""Rumi's padded Y harness, separate collar and enamel tag, bound to the body rig."""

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

    web = bpy.data.meshes.new("Rumi webbing")
    web.from_pydata(verts, [], faces)
    web.update()
    web.materials.append(body.mats["silk"])
    attr = web.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    attr.data.foreach_set("color", colors)
    web.polygons.foreach_set("use_smooth", [True] * len(faces))
    obj = bpy.data.objects.new("Red harness", web)
    bpy.context.collection.objects.link(obj)
    obj.parent = body.obj
    joints = [obj.vertex_groups.new(name=g.name) for g in skin.vertex_groups]
    for i, weights in enumerate(groups):
        for j, w in weights:
            if w > 0:
                joints[j].add([i], w, "REPLACE")
    obj.modifiers.new("Follow coat", "ARMATURE").object = body.obj
