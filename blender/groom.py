"""Cycles strand groom. Generated after GLB export, so the web build only
downloads the skin. The renderer in surfaces.js plants a lighter coat there."""

import bpy
import numpy as np


def vectors(data, name, width=3, dtype=np.float32):
    values = np.empty((len(data), width), dtype)
    data.foreach_get(name, values.reshape(-1))
    return values


def unit(v):
    return v / np.maximum(0.00001, np.linalg.norm(v, axis=1, keepdims=True))


def hair_nodes(sleek=False):
    # Mesh edges retain ordinary skin weights until evaluated. The last modifier
    # converts them to tapered strands, so the groom follows any edited pose.
    mat = bpy.data.materials.new("Guard hair")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.49 if sleek else 0.82
    bsdf.inputs["Sheen Weight"].default_value = 0.12 if sleek else 0.29
    pigment = mat.node_tree.nodes.new("ShaderNodeAttribute")
    pigment.attribute_name = "Pigment"
    pigment.location = (-460, 317)
    mat.node_tree.links.new(pigment.outputs["Color"], bsdf.inputs["Base Color"])
    tree = bpy.data.node_groups.new("Tapered coat", "GeometryNodeTree")
    tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    def add(name, x, y=0):
        node = tree.nodes.new(name)
        node.location = (x, y)
        return node

    source = add("NodeGroupInput", -570)
    strands = add("GeometryNodeMeshToCurve", -361)
    rad = add("GeometryNodeInputNamedAttribute", -361, -205)
    rad.data_type = "FLOAT"
    rad.inputs["Name"].default_value = "Width"
    taper = add("GeometryNodeSetCurveRadius", -98)
    profile = add("GeometryNodeCurvePrimitiveCircle", 126, -242)
    profile.inputs["Resolution"].default_value = 3
    profile.inputs["Radius"].default_value = 1
    fiber = add("GeometryNodeCurveToMesh", 320)
    finish = add("GeometryNodeSetMaterial", 545)
    finish.inputs["Material"].default_value = mat
    output = add("NodeGroupOutput", 770)
    link = tree.links.new
    link(source.outputs[0], strands.inputs["Mesh"])
    link(strands.outputs[0], taper.inputs["Curve"])
    link(rad.outputs["Attribute"], taper.inputs["Radius"])
    link(taper.outputs[0], fiber.inputs["Curve"])
    link(profile.outputs[0], fiber.inputs["Profile Curve"])
    if "Scale" in fiber.inputs:
        link(rad.outputs["Attribute"], fiber.inputs["Scale"])
    link(fiber.outputs[0], finish.inputs[0])
    link(finish.outputs[0], output.inputs[0])
    return tree


def groom(body, portrait):
    if body.hip:
        return
    sleek = body.k == 12
    tree = hair_nodes(sleek)
    rng = np.random.default_rng(4311 + body.k)
    for face in (False, True):
        src = bpy.data.objects["head-face" if face else "Body"]
        if sleek:
            shader = src.active_material.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Roughness"].default_value = 0.62 if face else 0.56
        mesh = src.data
        mesh.calc_loop_triangles()
        tri = vectors(mesh.loop_triangles, "vertices", 3, np.int32)
        v = vectors(mesh.vertices, "co")
        points = v[tri]
        weights = np.linalg.norm(
            np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0]), axis=1
        )
        if face:
            # Leave the muzzle and eyes clear and add wisps to the outer cheeks.
            center = points.mean(1)
            weights *= np.clip(
                (abs(center[:, 0]) - 0.18) * 8
                + 0.86 * (center[:, 1] + 0.27)
                + np.maximum(0, center[:, 2] - 0.33) * 7,
                0,
                1,
            )
        count = 14300 if face else 47000 if body.emmy else 112000 if body.bird else 87500
        picked = rng.choice(len(tri), count, p=weights / weights.sum())
        corners = tri[picked]
        ratios = rng.dirichlet([1, 1, 1], size=count).astype("f")

        def sample(values):
            return np.sum(values * ratios[:, :, None], axis=1)

        origin = sample(v[corners])
        normal = unit(sample(vectors(mesh.vertices, "normal")[corners]))
        x, y, z = origin.T
        if face:
            indices = vectors(mesh.loop_triangles, "loops", 3, np.int32)[picked]
            uv = sample(vectors(mesh.uv_layers.active.data, "uv", 2)[indices])
            width, height = portrait.size
            pixels = np.empty(height * width * 4, np.float32)
            portrait.pixels.foreach_get(pixels)
            pixels = pixels.reshape((height, width, 4))
            col = pixels[
                np.clip((uv[:, 1] * height).astype(int), 0, height - 1),
                np.clip((uv[:, 0] * width).astype(int), 0, width - 1),
                :3,
            ]
            col = np.clip(col, 0.007, 1)
            vec = np.stack((x * 4, np.ones_like(z) * 0.69, (z - 0.227) * 4), axis=1)
            length = 0.019 if not body.bird else 0.043
        else:
            col = sample(vectors(mesh.color_attributes["Color"].data, "color", 4)[corners])[:, :3]
            flow = np.clip((z - 0.4) * 2.1, 0, 1)
            vec = np.stack((x * 0.37, flow * 0.93, -1 + flow * 0.61), axis=1)
            vec[y > 0.84] = [0.11, 0.38, 0.79]
            length = [
                0.022,
                0.019,
                0.032,
                0.036,
                0.044,
                0.026,
                0,
                0.061,
                0.035,
                0.052,
                0.034,
                0.061,
                0.022,
                0.043,
                0.052,
                0.048,
            ][body.k]
            if body.k == 9:
                # Downward feathering at the tail, breast and cuffs.
                fringe = np.clip((y - 0.86) * 3.9, 0, 1)
                vec[:, 2] -= fringe * 2
                vec[:, 1] += 0.32 * np.sin(x * 42 + z * 13)
                length = length * (1 + 0.63 * fringe[:, None] + 0.45 * flow[:, None])
            if body.k == 13:
                # Short raised brush carries the pale mantle to its very tip.
                brush = np.clip((y - 0.88) * 4.7, 0, 1)
                vec[:, 1] += 0.58 * brush
                vec[:, 2] += 0.61 * brush
                length *= (0.48 + flow * 0.52 + 0.33 * brush)[:, None]
            if body.k in (14, 15):
                gorilla = body.k == 14
                hands = (z < (0.236 if gorilla else 0.6)) & (y < (-0.37 if gorilla else -0.295))
                bare = hands | (z < (0.15 if gorilla else 0.125))
                if gorilla:
                    bare |= (y < -0.5) & (abs(x) < 0.26) & (abs(z - 0.95) < 0.25)
                vec[:, 2] = -0.92
                vec[:, 1] *= 0.36
                length *= np.where(bare, 0.008, 1.0)[:, None]
        # Flow combed toward the tail on the back and toward the toes on the legs.
        if sleek:
            # Barkleigh's guard hairs lie flat. Comb the dark saddle back,
            # then down over the flanks into her tan socks and cream feet.
            if face:
                length = 0.011
            else:
                saddle = np.clip((z - 0.43) * 1.91, 0, 1)
                vec[:, 1] = 0.12 + 1.05 * saddle
                vec[:, 2] = -1 + 0.83 * saddle
                length *= (0.52 + 0.48 * saddle[:, None])
        spread = rng.normal(size=origin.shape) * (0.078 if sleek else 0.31 if body.bird else 0.145)
        tangent = unit(vec - normal * (normal * vec).sum(1, keepdims=True) + spread)
        length *= rng.uniform(0.45, 1.28, (count, 1))
        lift = rng.uniform(0.18, 0.4, (count, 1)) if sleek else rng.uniform(0.37, 0.96, (count, 1))
        tip = origin + length * unit(tangent + normal * lift)
        mid = origin + length * 0.53 * unit(tangent + normal * (0.43 + lift))
        roots = origin - normal * (0.0008 if sleek else 0.0019)
        if body.k == 11:
            # Poodle curls aligned into little locks. Keep clear of the eyes
            # and part the breast curls around the harness webbing.
            side = unit(np.cross(normal, tangent))
            lock = (np.sin(49 * x + 23 * z) + np.cos(31 * y - 15 * x))[:, None]
            if face:
                length *= 1.45
            else:
                collar = np.abs((z - 1.09) * 0.84 - (y + 0.595) * 0.54)
                chest = np.abs((z - 0.942) * 0.87 - (y + 0.415) * 0.50)
                belly = np.abs((z - body.H) * 0.13 - (y + 0.102) * 0.99)
                clear = np.minimum(np.minimum(collar, chest), belly)
                under = np.clip((clear - 0.025) * 19, 0, 1)
                length *= np.where(z > 0.46, 0.42 + 0.58 * under, 1.0)[:, None]
            curl = [roots]
            for u in (0.22, 0.46, 0.72, 1.0):
                twist = 5.2 * u + lock
                fan = side * np.sin(twist) + tangent * np.cos(twist)
                curl.append(origin + length * u * (normal * 0.57 + tangent * 0.38 + fan * 0.31))
            strand, taper = curl, [1, 0.94, 0.81, 0.55, 0.06]
        else:
            strand, taper = [roots, mid, tip], [1, 0.74, 0.056]
        n = len(strand)
        groomMesh = bpy.data.meshes.new("Cheek down" if face else "Guard coat")
        groomMesh.vertices.add(count * n)
        groomMesh.vertices.foreach_set("co", np.stack(strand, axis=1).astype("f").ravel())
        groomMesh.edges.add(count * (n - 1))
        pairs = np.repeat(np.arange(n), 2)[1:-1]
        groomMesh.edges.foreach_set(
            "vertices", (np.arange(count)[:, None] * n + pairs).astype("i").ravel()
        )
        radius = rng.uniform(0.00037, 0.00071, (count, 1)) * np.array(taper)
        a = groomMesh.attributes.new("Width", "FLOAT", "POINT")
        a.data.foreach_set("value", radius.astype("f").ravel())
        col = np.clip(col * rng.uniform(0.44, 1.28, (count, 1)), 0, 1)
        a = groomMesh.attributes.new("Pigment", "FLOAT_COLOR", "POINT")
        a.data.foreach_set(
            "color",
            np.repeat(np.column_stack((col, np.ones(count))), n, axis=0).astype("f").ravel(),
        )
        groomMesh.update()
        hairs = bpy.data.objects.new(groomMesh.name, groomMesh)
        bpy.context.collection.objects.link(hairs)
        hairs.parent = src
        if not face:
            # Quantize weights into batches and assign all strand points together.
            nearest = corners[np.arange(count), ratios.argmax(1)]
            weights = np.zeros((len(mesh.vertices), len(src.vertex_groups)), dtype=np.float32)
            for vertex in mesh.vertices:
                for influence in vertex.groups:
                    weights[vertex.index, influence.group] = influence.weight
            for group in src.vertex_groups:
                g = hairs.vertex_groups.new(name=group.name)
                batch = np.rint(weights[nearest, group.index] * 40).astype(int)
                for i in np.unique(batch):
                    if i:
                        indices = (np.where(batch == i)[0][:, None] * n + np.arange(n)).reshape(-1)
                        g.add(indices.tolist(), i / 40, "REPLACE")
            hairs.modifiers.new("Follow pose", "ARMATURE").object = body.obj
        hairs.modifiers.new("Render strands", "NODES").node_group = tree
        hairs.hide_set(True)  # The dense coat is visible in renders. Unhide to edit.
        hairs["render_only"] = True
