"""Pose the Blender deformation controls and bake a named timeline for WebGL.

Each marker is a clip. Attack peaks are sampled at a common phase, then synced
to the combat clock on playback. Positions are authored in Y-up stage space.
"""

import bpy, json
from math import pi, sin, cos, sqrt
from mathutils import Vector as V, Euler, Quaternion
from pathlib import Path


def ramp(a, b, t):
    f = min(1, max(0, (t - a) / (b - a)))
    return f * f * (3 - 2 * f)


def euler(x=0, y=0, z=0):
    return Euler((x, y, z), "XYZ").to_quaternion()


def solve(shoulder, goal, pole, upper, lower):
    """Analytic IK. Avoid a straight elbow singularity on fully extended paws."""
    diff = goal - shoulder
    dist = max(0.003, min(upper + lower - 0.0001, diff.length))
    axis = diff.normalized()
    prop = (upper**2 - lower**2 + dist**2) / (2 * dist)
    bend = (pole - axis * axis.dot(pole)).normalized()
    elbow = shoulder + axis * prop + bend * sqrt(max(0, upper**2 - prop**2))
    return elbow, shoulder + axis * min(diff.length, dist + 0.022)


def sample(body, clip, t):
    k = body.k
    op = body.origin
    H = body.H
    em, pen, hip, dog = body.emmy, body.bird, body.hip, body.dog
    looping = clip in ("idle", "stride", "dash")
    # Contact, recovery and a shorter opposing anticipation.
    c = 0.4
    hit = ramp(0.13, c, t) * (1 - ramp(0.5, 1, t))
    wind = sin(pi * min(1, t / 0.31))
    sweep = sin(pi * t)
    lift = sin(t * pi * 2)
    bounce = sin(t * pi * 4)
    if looping:
        hit = wind = sweep = 0.0
    stride = 1.0 if clip == "stride" else 1.26 if clip == "dash" else 0.0
    phase = t * 2 * pi
    yaw = pitch = roll = side = fwd = chestUp = hipUp = loaf = reach = liftPaw = swat = flap = tip = 0.0
    nod = 0.0
    both = False
    lead = -1
    if clip == "idle":
        chestUp = 0.012 * sin(phase)
        roll = 0.019 * sin(phase)
        if k == 8:
            loaf = 0.069 + 0.032 * sin(phase)
        if k == 1:
            pitch = 0.032 * sin(phase)
        if k == 7:
            roll = 0.074 * sin(phase)
            flap = 0.13 + 0.11 * sin(phase)
        if k == 6:
            yaw = 0.046 * sin(phase)
            nod = 0.053 * cos(phase)
    if stride:
        # Forward drive alternates with a compression at each diagonal footfall.
        side = (0.064 if pen else 0.025) * sin(phase)
        hipUp = -(0.052 if pen else 0.036) * cos(phase * 2)
        chestUp = -0.061 + 0.044 * cos(phase * 2 - 0.7)
        yaw = 0.081 * sin(phase + 0.7)
        roll = (0.142 if pen else 0.036) * sin(phase + 0.47)
        pitch = 0.061 + 0.043 * sin(phase * 2)
        fwd = 0.054
        if em:
            chestUp = 0.053 * cos(phase * 2 - 0.4)
            pitch = 0.13
            hipUp = 0.064 * cos(phase * 2)
        if pen:
            flap = 0.44 + 0.26 * cos(phase)
        if clip == "dash":
            chestUp -= 0.082
            fwd = 0.125
    if clip in ("duck", "guard", "nap", "tuck"):
        scoop = ramp(0, 0.87, t)
        if clip == "nap":
            loaf = scoop
        elif clip == "guard":
            loaf = scoop * (1 if k == 8 else 0.58)
        elif clip == "tuck":
            loaf = scoop * 0.75
        else:
            loaf = scoop * 0.952
        if clip == "duck":
            fwd = -0.11 * scoop
            nod = 0.18 * scoop
        if clip == "guard":
            fwd = -0.063 * scoop
            nod = 0.132 * scoop
        if clip == "nap":
            nod = 0.24 * scoop
            roll = 0.08 * scoop
        if clip == "tuck":
            nod = -0.12 * scoop
    if clip == "jump":
        chestUp = 0.065 * lift
        hipUp = -0.025
        loaf = 0.36 * (1.0 - ramp(0, 0.26, t)) + 0.225 * ramp(0.81, 1, t)
        pitch = -0.22 + 0.42 * t
        reach = 0.52 * sweep + 0.045
        liftPaw = 0.491 * sweep + 0.093
        both = True
        if pen:
            flap = 1.05 + 0.3 * lift
    if clip == "hit":
        pitch = -0.17 * hit
        roll = 0.11 * hit
        fwd = -0.183 * hit
        hipUp = -0.068 * hit
        nod = -0.32 * hit
        chestUp = 0.028 * hit
    if clip == "hug":
        a = ramp(0.04, 0.82, t)
        loaf = 0.28 * a
        roll = 0.072 * a
        lead = 1
        liftPaw = 0.725 * a
        reach = 0.367 * a
        swat = 0.154 * a
        if pen:
            flap = 1.06 * a
        if em:
            nod = 0.21 * a
            fwd = 0.105 * a
    if clip in ("jab", "cross", "slap", "upper", "heavy", "sweep", "air", "dive", "flurry", "breaker"):
        # The hindquarters shift opposite the reaching paw. Each breed has a
        # separate reach, windup and center-of-mass trajectory.
        lead = 1 if clip in ("cross", "heavy") else -1
        power = [1.09, 0.97, 0.86, 1.06, 0.83, 0.984, 1.0, 1.0, 1.14][k]
        high = clip in ("upper", "breaker", "air")
        heavy = clip in ("breaker", "heavy", "dive")
        both = heavy or clip == "air"
        low = clip == "sweep"
        if clip == "flurry":
            hit = sin(pi * min(1, t / 1.0)) ** 0.58
        reach = hit * (0.517 if high else 0.646 if heavy else 0.524) * power - 0.047 * wind
        liftPaw = hit * (0.879 if high else 0.119 if low else 0.58) + wind * 0.19
        swat = (
            (-0.258 * wind + 0.194 * hit)
            if clip in ("cross", "slap", "air")
            else -0.14 * wind + 0.059 * hit
        )
        roll = lead * (0.074 * hit + 0.033 * wind)
        side = -lead * 0.047 * hit
        fwd = (0.213 if heavy else 0.14) * hit - 0.107 * wind
        yaw = lead * (0.282 * wind - 0.174 * hit)
        pitch = 0.133 * wind + (-0.18 if high else 0.066) * hit
        chestUp = -(0.131 if heavy else 0.068) * wind + (0.18 if high else 0.052) * hit
        hipUp = -0.087 * wind
        if low:
            loaf = 0.7 * sweep
            nod = 0.11 * hit
        if em:
            pitch = 0.212 * wind - 0.23 * hit
            fwd = 0.177 * hit - 0.1 * wind
            hipUp = 0.024 * hit - 0.087 * wind
            chestUp = 0.055 * hit - 0.097 * wind
            roll = 0.135 * hit * lead
        if pen:
            flap = (1.28 if high else 1.02) * hit
            roll = 0.183 * hit * lead
            liftPaw = reach = 0.0
        if hip:
            reach *= 0.46
            liftPaw *= 0.33
            nod = 0.13 * wind - 0.21 * hit
            fwd += 0.15 * hit
            roll *= 0.56
        if dog and not high:
            nod += hit * 0.103
        if k == 4:
            loaf += 0.26 * sweep
        if k == 5:
            chestUp += 0.047 * hit
        if k == 2:
            roll += 0.103 * hit
        if k == 0:
            yaw += 0.071 * wind
            nod = 0.15 * wind - 0.087 * hit
        if k == 3 and clip in ("jab", "cross"):
            reach += 0.071 * hit
            swat -= 0.097 * hit
        if k == 8 and heavy:
            chestUp += 0.068 * hit
            pitch -= 0.106 * hit
        if k == 8:
            chestUp -= 0.063 * wind
            hipUp -= 0.053 * sweep
    # Four distinct voice, skill and special clips per fighter.
    if clip in ("honk", "loud", "peek", "echo", "nova"):
        nod = 0.137 * wind - 0.282 * hit
        chestUp = 0.1 * hit - 0.042 * wind
        fwd = 0.245 * hit - 0.079 * wind
        if clip == "peek":
            yaw = 0.27 * wind
            pitch = 0.236 * hit
            nod = -0.14 * hit
        if clip == "echo":
            nod += 0.147 * bounce
            fwd += 0.076 * bounce
        if clip == "loud":
            chestUp += 0.124 * hit
            pitch = -0.12 * hit
        if clip == "nova":
            reach = 0.711 * hit
            liftPaw = 0.742 * hit
            both = True
            loaf = 0.56 * wind
            pitch = -0.17 * hit
            chestUp = 0.233 * hit
            fwd = 0.103 * hit
    if clip in ("skip", "spring", "blitz", "rebound"):
        reps = {"skip": 1, "spring": 2, "blitz": 3, "rebound": 5}[clip]
        beat = sin(pi * reps * t) ** 2
        chestUp = 0.076 * beat - 0.081 * wind
        hipUp = -0.08 * wind + 0.064 * beat
        roll = 0.17 * sin(phase * reps)
        nod = -0.157 * beat
        pitch = 0.149 * beat - 0.141 * wind
        fwd = 0.13 * beat + 0.054 * sweep
    if clip in ("tilt", "stun", "rewind", "question"):
        roll = (0.104 if clip == "tilt" else -0.065) * hit
        yaw = -0.253 * hit + 0.143 * wind
        fwd = 0.08 * hit - 0.06 * wind
        nod = -0.21 * hit
        if clip == "rewind":
            fwd = 0.278 * hit - 0.199 * wind
            pitch = 0.18 * hit
            loaf = 0.29 * sweep
        if clip == "question":
            chestUp = 0.098 * hit
            nod += 0.099 * bounce
            liftPaw = 0.41 * hit
            reach = 0.16 * hit
    if clip in ("curl", "leap", "wow", "orbit"):
        pitch = 0.108 * wind - 0.221 * hit
        fwd = 0.132 * hit - 0.05 * wind
        if clip == "curl":
            loaf = 0.55 * sweep
            yaw = 0.33 * lift
            tip = 1.27 * sweep
            pitch = 0.21 * hit
        elif clip == "wow":
            loaf = 0.37 * hit
            roll = 0.152 * hit
            fwd = 0.269 * hit
            stride = 1.13
        else:
            both = True
            reach = 0.51 * sweep
            liftPaw = 0.43 * sweep
            if clip == "orbit":
                roll = 0.31 * lift
                liftPaw += 0.193 * abs(bounce)
    if clip in ("glare", "counter", "vacuum", "refuse"):
        loaf = 0.46 * hit
        nod = -0.212 * hit
        fwd = -0.09 * wind
        if clip == "glare":
            yaw = -0.29 * hit
            roll = 0.066 * hit
        if clip == "vacuum":
            loaf = 0.926 * sweep
            roll = 0.04 * lift
            nod = -0.088 * sweep
        if clip in ("counter", "refuse"):
            fwd = 0.26 * hit - 0.136 * wind
            reach = 0.527 * hit
            liftPaw = 0.585 * hit
            swat = 0.13 * hit
            both = clip == "refuse"
            pitch = -0.265 * hit + 0.138 * wind
            chestUp = 0.16 * hit
    if clip in ("snap", "bubble", "pop", "chorus"):
        cycles = {"snap": 1, "pop": 3, "bubble": 1, "chorus": 5}[clip]
        pulse = sin(t * pi * cycles) ** 2
        fwd = 0.101 * hit + 0.064 * pulse
        nod = -0.212 * pulse
        chestUp = 0.076 * pulse
        if clip == "snap":
            pitch = -0.274 * hit
            chestUp = 0.166 * hit
            liftPaw = 0.694 * hit
            reach = 0.313 * hit
            both = True
        if clip == "bubble":
            loaf = 0.771 * hit
            nod = 0.189 * hit
        if clip == "chorus":
            roll = 0.072 * bounce
    if clip in ("chomp", "skid", "rush", "quake"):
        nod = 0.125 * wind - 0.1 * hit
        fwd = 0.184 * hit - 0.071 * wind
        side = 0.036 * lift
        if clip == "chomp":
            loaf = 0.735 * hit
            nod = 0.314 * hit
        if clip in ("skid", "rush"):
            stride = 1.0
            pitch = 0.06 * hit
            roll = 0.087 * bounce
            yaw = 0.263 * lift
        if clip == "quake":
            chestUp = -0.15 * hit
            hipUp = 0.141 * hit
            loaf = 0.17 * sweep
            pitch = 0.17 * hit
    if clip in ("flap", "slide", "slam", "avalanche"):
        flap = hit * (1.33 if clip == "avalanche" else 0.917) + 0.15 * sweep
        if clip == "flap":
            roll = -0.37 * hit
            fwd = 0.103 * hit
        if clip in ("slide", "slam"):
            pitch = hit * 0.943
            nod = -0.52 * hit
            chestUp = -0.084 * hit
            fwd = 0.247 * hit
            hipUp = 0.23 * hit
        if clip == "avalanche":
            roll = 0.19 * bounce
            nod = 0.157 * lift
            pitch = 0.121 * hit
    if clip in ("bonk", "tank", "meow", "roar"):
        if clip == "bonk":
            fwd = -0.116 * wind + 0.29 * hit
            nod = 0.258 * hit
            roll = -0.154 * hit
            chestUp = 0.069 * wind
        if clip == "tank":
            loaf = 0.986 * sweep
            pitch = -0.098 * hit
            fwd = 0.181 * hit
            tip = 0.76 * hit
        if clip == "meow":
            loaf = 0.384 * sweep
            nod = -0.371 * hit
            chestUp = 0.118 * hit
        if clip == "roar":
            pitch = 0.156 * wind - 0.197 * hit
            nod = -0.244 * hit
            chestUp = 0.21 * hit
            hipUp = -0.13 * sweep
            fwd = 0.106 * hit
            liftPaw = 0.357 * hit
            reach = 0.323 * hit
            both = True
    compressed = loaf * (
        0.152 if hip else 0.12 if pen else 0.211 if em else min(0.435, H - body.radius - 0.07)
    )
    rear = V((-side * 0.59, hipUp - compressed * 0.91, fwd * 0.36))
    fore = V((side, chestUp - compressed, fwd))
    tilt = euler(pitch, yaw, roll)
    out = {}

    def setbone(name, point, q=None):
        out[name] = (point - op[name], q or Quaternion())

    def onrib(point):
        return op["rib"] + fore + tilt @ (point - op["rib"])

    setbone("pelvis", op["pelvis"] + rear, euler(pitch * 0.22, -yaw * 0.56, -roll * 0.35))
    setbone("lumbar", op["lumbar"] + rear.lerp(fore, 0.55), euler(pitch * 0.56, yaw * 0.19, roll * 0.46))
    setbone("rib", op["rib"] + fore, tilt)
    setbone("nape", onrib(op["nape"]) + V((0, -0.079 * loaf, 0.075 * loaf)), tilt @ euler(nod, 0, 0))
    for front, s, a, e, w in body.chains:
        A, E, W = op[a], op[e], op[w]
        S = onrib(A) if front else A + rear
        target = W.copy()
        arc = 0.0
        if stride:
            # Walking cats touch down with the hind paw just before the
            # forepaw on the same side. Faster gaits move toward a trot.
            delay = pi if pen or em or clip == "dash" or dog else pi * 0.537
            angle = phase + (0 if s < 0 else pi) - (delay if front else 0)
            if pen or em:
                angle += 0.4
            arc = max(0, sin(angle))
            # The stance half moves back at walking speed to hold ground contact.
            step = angle % (2 * pi)
            rollBack = 1.0 - 2.0 * (step - pi) / pi if step >= pi else -cos(angle)
            target.z += rollBack * stride * (0.194 if em or pen else 0.323)
            target.y += arc * (0.106 if hip or pen else 0.154)
            target.x -= s * arc * (0.042 if dog else 0.012)
            S.z -= 0.099 * cos(angle)
            S.y += 0.027 * sin(angle)
        rot = -arc * 0.35
        if front:
            swipe = both or s == lead
            amount = liftPaw if swipe else 0
            if clip == "flurry":
                swipe = True
                amount = liftPaw * 0.33 + 0.67 * (0.5 + 0.5 * cos((t - 0.32) * 14) * s)
            if swipe:
                target.z += reach
                target.x += s * swat
                target.y += amount
                rot -= amount * 1.192
            # Fold the forepaws inward. The elbow hinges rearward as the chest drops.
            tuck = loaf * (1.0 - min(1.0, amount))
            target.z -= 0.22 * tuck
            target.x -= s * 0.14 * tuck
            target.y += 0.077 * tuck
            rot += 0.59 * tuck
        else:
            target.z += 0.132 * loaf
            target.y += 0.021 * loaf
            if clip == "jump" or (clip in ("orbit", "leap", "quake", "avalanche")):
                target.z -= 0.172 * sweep
                target.y += 0.17 * sweep
                rot -= 0.38 * sweep
            if clip == "vacuum" and s == -1:
                target.x -= 0.119 * sweep
            if em and clip in ("blitz", "skip", "spring", "rebound"):
                target.y += 0.124 * abs(bounce)
                target.z += 0.087 * lift * s
        length1 = (E - A).length
        length2 = (W - E).length
        pole = V((s * (0.123 - 0.292 * loaf if front else 0.123), 0, -1 if front else 1))
        bend, sole = solve(S, target, pole, length1, length2)
        if not front and clip in ("idle", "stride", "dash", "duck", "guard", "nap", "tuck"):
            sole.y = target.y
        if not front and em:
            sole.y = target.y
        if front and liftPaw < 0.03 and clip != "jump":
            sole.y = target.y
        setbone(a, S, (E - A).rotation_difference(bend - S))
        setbone(e, bend, (W - E).rotation_difference(sole - bend))
        setbone(w, sole, euler(rot, swat * s if front else 0, 0))
    for s, l in ((-1, "L"), (1, "R")):
        if body.bird or em:
            name = "arm" + l
            f = flap if both or clip != "flap" or s == -1 else 0.18 * flap
            setbone(name, onrib(op[name]), tilt @ euler(-0.46 * f, 0, s * f))
    anchor = None
    for i, name in enumerate(body.tail):
        u = i / (len(body.tail) - 1)
        swing = (0.116 if dog else 0.257) * sin(t * 2 * pi - u * 1.58)
        if not looping:
            swing *= sweep
        # The tail hangs low when resting. Curl the last third around
        # the flank and let its tip lag a walking or balancing cat.
        fold = loaf if not dog and not em else 0
        low = 0.68 if stride and not dog and not em else 0
        bend = (0.096 * sin(phase - u * 2.2) if looping else 0) * u
        q = euler(
            (-0.064 - low) * u + bend - fold * (1.21 + u * 0.33),
            (swing + tip) * u + 0.21 * fold,
            -0.145 * lift * u if looping else 0,
        )
        if fold > 0:
            q = euler(0, fold * u * 1.87, 0) @ q
        anchor = op[name] + rear if not i else anchor + q @ (op[name] - op[body.tail[i - 1]])
        setbone(name, anchor, q)
    return out


traits = [
    ["peek", "echo", "honk", "loud", "nova"],
    ["skip", "spring", "blitz", "rebound"],
    ["tilt", "rewind", "stun", "question"],
    ["curl", "wow", "leap", "orbit"],
    ["glare", "vacuum", "counter", "refuse"],
    ["snap", "bubble", "pop", "chorus"],
    ["chomp", "skid", "rush", "quake"],
    ["flap", "slide", "slam", "avalanche"],
    ["bonk", "tank", "meow", "roar"],
]


def animate(body):
    scene = bpy.context.scene
    scene.render.fps = 24
    rig = body.obj
    rig.animation_data_create()
    clips = [
        "idle",
        "stride",
        "dash",
        "guard",
        "duck",
        "jump",
        "hit",
        "hug",
        "nap",
        "jab",
        "cross",
        "slap",
        "upper",
        "heavy",
        "air",
        "sweep",
        "dive",
        "flurry",
        "breaker",
    ] + traits[body.k]
    at = 0
    timeline = {}
    for clip in clips:
        frames = 36 if clip == "idle" else 20 if clip in ("stride", "dash") else 12
        timeline[clip] = [at, frames]
        scene.timeline_markers.new(clip, frame=at)
        for j in range(frames + 1):
            for name, (pos, rot) in sample(body, clip, j / frames).items():
                bone = rig.pose.bones[name]
                bone.rotation_mode = "QUATERNION"
                bone.location = pos
                bone.rotation_quaternion = rot
                bone.keyframe_insert(data_path="location", frame=at + j, group=name)
                bone.keyframe_insert(data_path="rotation_quaternion", frame=at + j, group=name)
        at += frames + 1
    scene.frame_start = 0
    scene.frame_end = at - 1
    rig.animation_data.action.name = "Choreography"
    rig["timings"] = json.dumps(timeline)
    scene.frame_set(0)


def studio(body):
    scene = bpy.context.scene
    body.obj.data.display_type = "STICK"
    # Editable Cycles material preview. The browser uses the same tangent flow
    # texture and implements a cheaper hair pass bound to the same skeleton.
    if not body.hip:
        mat = body.mats["fur"]
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(
            str(Path(__file__).resolve().parent.parent / "art" / "coat.webp")
        )
        tex.image.pack()
        tex.location = (-880, -90)
        bsdf = nodes.get("Principled BSDF")
        mix = nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 0.82
        mix.location = (-286, 195)
        orig = nodes.get("Color Attribute") or next(n for n in nodes if n.type == "VERTEX_COLOR")
        orig.location = (-880, 294)
        links.new(orig.outputs["Color"], mix.inputs[1])
        links.new(tex.outputs["Color"], mix.inputs[2])
        links.new(mix.outputs[0], bsdf.inputs["Base Color"])
        bump = nodes.new("ShaderNodeBump")
        bump.location = (-285, -163)
        bump.inputs["Strength"].default_value = 0.28
        bump.inputs["Distance"].default_value = 0.034
        links.new(tex.outputs["Color"], bump.inputs["Height"])
        links.new(bump.outputs[0], bsdf.inputs["Normal"])
        if "Sheen Weight" in bsdf.inputs:
            bsdf.inputs["Sheen Weight"].default_value = 0.23
    # Area lights are deliberately kept out of the GLB. Each arena lights the moving rig.
    for name, loc, col, energy, size in [
        ("Sunlit window", (-3, -4, 5), (1, 0.867, 0.719), 401, 3.5),
        ("Sky fill", (4, -2, 2.7), (0.67, 0.813, 1), 163, 4.6),
        ("Backlight", (-1, 2.7, 3.6), (1, 0.869, 0.657), 571, 2.3),
    ]:
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.shape = "DISK"
        data.size = size
        data.color = col
        light = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(light)
        light.location = loc
        light.rotation_euler = (V((0, 0, 0.855)) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.objects.new("Pet portrait", bpy.data.cameras.new("Portrait lens"))
    bpy.context.collection.objects.link(cam)
    cam.location = (-3.91, -4.23, 1.58)
    cam.rotation_euler = (V((0, 0, 0.929)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 68
    scene.camera = cam
    scene.world = bpy.data.worlds.new("Skylight")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (
        0.021,
        0.026,
        0.034,
        1,
    )
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 780
    scene.render.resolution_percentage = 100
