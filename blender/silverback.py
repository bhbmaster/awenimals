"""Harambe. A knuckle walker with a standing display and articulated hands.

Y is up, Z is forward. The four-contact walk follows the diagonal footfall
sequence measured in western gorillas (doi:10.1038/s41598-025-21780-2).
"""

from math import pi, sin, cos
from mathutils import Vector as V
import numpy as np

from actions import euler, ramp, solve


SIDES = ((-1, "L"), (1, "R"))


def color(x, y, z):
    from anatomy import rgb, ramp as fade

    # Strands of lighter guard hair interleave with the darker undercoat.
    a = abs(x)
    grain = np.sin(123 * x + 22 * y + 14 * np.sin(6 * z + y))
    grain += 0.47 * np.sin(211 * x - 49 * z + 13 * y)
    edge = 0.016 * grain + 0.024 * np.sin(41 * x + 7 * y)
    col = np.tile(rgb("211f22"), (len(x), 1))

    def paint(hex_color, amount):
        col[:] += (rgb(hex_color) - col) * np.clip(amount, 0, 1)[:, None]

    paint("493c38", 0.41 * fade(0.7, 1.52, y) + 0.08 * grain)
    # The saddle follows the arched lumbar spine and fans out over the hips.
    saddle = fade(0.203, -0.141, z + edge + 0.22 * a)
    saddle *= fade(0.476, 0.94, y - 0.49 * z + edge)
    saddle *= fade(0.492, 0.302, a + edge)
    paint("aba7a1", saddle * (0.64 + 0.12 * grain))
    paint("d5d3cc", saddle * 0.29 * fade(1.04, 1.362, y + edge - 0.345 * z))
    # Warm bare sternum, pads and short dark nails. The knuckle creases stay
    # attached to the curled digits when the hand opens for the chest beat.
    bare = fade(0.417, 0.524, z) * fade(0.39, 0.226, a + edge)
    bare *= fade(1.31, 1.14, y) * fade(0.51, 0.817, y)
    paint("4c423f", bare)
    hand = fade(0.317, 0.19, y + edge * 0.36) * fade(0.155, 0.362, z)
    foot = fade(0.176, 0.094, y) * fade(0.091, -0.029, z)
    paint("51494a", hand + foot)
    paint("211d20", hand * fade(0.046, 0.014, y))
    paint("716461", foot * fade(-0.179, -0.097, z) * fade(0.088, 0.051, y))
    return np.clip(col * (0.88 + 0.12 * fade(0, 0.727, y) + 0.055 * grain)[:, None], 0, 1)


def body(b):
    # The raised shoulder girdle sits well in front of the short pelvis.
    b.bone("pelvis", (0, 0.824, -0.374))
    b.bone("lumbar", (0, 0.989, -0.112))
    b.bone("rib", (0, 1.172, 0.222))
    b.bone("nape", b.neck)
    b.muscle("pelvis", (0, 0.843, -0.355), (0.321, 0.311, 0.306), 0.27)
    b.muscle("lumbar", (0, 0.977, -0.122), (0.36, 0.512, 0.339), 0.98)
    b.muscle("lumbar", (0, 0.844, 0.035), (0.323, 0.327, 0.338), 0.82)
    b.muscle("rib", (0, 1.111, 0.184), (0.45, 0.536, 0.383), 0.872)
    b.muscle("rib", (0, 1.325, 0.232), (0.403, 0.263, 0.365), 0.44)
    b.bridge("nape", (0, 1.338, 0.248), b.neck + V((0, 0.133, -0.029)), 0.237, 1.13, 0.85)
    for s, label in SIDES:
        # Sloping traps, paired pectorals, latissimus and a rounded rump.
        b.bridge("rib", (s * 0.09, 1.464, 0.283), (s * 0.409, 1.286, 0.234), 0.151)
        b.muscle("rib", (s * 0.184, 1.058, 0.419), (0.246, 0.192, 0.156), 0.51)
        b.bridge("lumbar", (s * 0.218, 0.99, -0.214), (s * 0.339, 1.21, 0.11), 0.121)
        b.muscle("pelvis", (s * 0.121, 0.818, -0.462), (0.204, 0.231, 0.249), 0.12)

        arm, elbow, wrist, palm, fingers = [
            part + label for part in ("arm", "elbow", "wrist", "paw", "digits")
        ]
        b.bone(arm, (s * 0.438, 1.273, 0.319))
        b.bone(elbow, (s * 0.568, 0.748, 0.249))
        b.bone(wrist, (s * 0.509, 0.233, 0.468))
        b.bone(palm, (s * 0.499, 0.106, 0.526))
        b.bone(fingers, (s * 0.499, 0.058, 0.532))
        A, E, W, P = [b.origin[n] for n in (arm, elbow, wrist, palm)]
        b.muscle(arm, A, (0.229, 0.248, 0.235), -0.15)
        b.bridge(arm, A, E, 0.172, 1.1, 1.07)
        b.muscle(arm, A.lerp(E, 0.49) + V((0, 0, 0.064)), (0.162, 0.248, 0.149), 0.204)
        b.bridge(elbow, E, W, 0.127, 1.08, 1.04)
        b.muscle(elbow, E.lerp(W, 0.31), (0.174, 0.276, 0.183), -0.432)
        b.bridge(wrist, W, P, 0.086, 1.23, 0.912)
        b.muscle(palm, P, (0.126, 0.084, 0.075), -0.298)
        # Four curled fingers: middle and ring knuckles touch down first.
        for j in range(4):
            d = j - 1.5
            at = P + V((s * 0.058 * d, -0.061 + 0.012 * (d**2 - 0.25), 0.014 - 0.012 * d**2))
            b.muscle(palm, at, (0.035, 0.048, 0.049), -0.12)
            b.muscle(fingers, at + V((0, -0.004, -0.044)), (0.034, 0.035, 0.067), 0.27)
        b.bridge(palm, P + V((-s * 0.086, 0.063, -0.016)), P + V((-s * 0.126, -0.011, -0.054)), 0.037)

        hip, knee, ankle, foot = [part + label for part in ("foot", "shin", "hock", "toe")]
        b.bone(hip, (s * 0.218, 0.812, -0.374))
        b.bone(knee, (s * 0.26, 0.46, -0.131))
        b.bone(ankle, (s * 0.236, 0.158, -0.452))
        b.bone(foot, (s * 0.229, 0.069, -0.315))
        H, K, L, F = [b.origin[n] for n in (hip, knee, ankle, foot)]
        b.bridge(hip, H, K, 0.161, 1.03, 1)
        b.muscle(hip, H.lerp(K, 0.43), (0.178, 0.264, 0.186), -0.644)
        b.bridge(knee, K, L, 0.115, 1.022, 1)
        b.muscle(knee, K.lerp(L, 0.47), (0.136, 0.221, 0.121), 0.79)
        b.bridge(ankle, L, F, 0.086, 1.03, 0.89)
        b.muscle(foot, F, (0.114, 0.069, 0.218), -0.095)
        for j in range(4):
            b.muscle(foot, F + V((s * (j - 1.14) * 0.047, -0.03, 0.201 - 0.018 * j)),
                     (0.032, 0.039, 0.067), 0.11)
        b.muscle(foot, F + V((-s * 0.118, -0.014, 0.106)), (0.057, 0.052, 0.095))
        b.chains.append((False, s, hip, knee, foot))


def footfall(t, s, front, dash):
    # Long support, short low recovery, with a moment of four-limb contact.
    cycle = (t + (0.5 if s == 1 else 0) - (0.525 if front else 0)) % 1
    support = 0.515 if dash else 0.645
    free = max(0, (cycle - support) / (1 - support))
    reach = -cos(pi * free) if free else 1 - 2 * cycle / support
    lift = sin(pi * free) ** 2
    return reach * (0.403 if dash else 0.343), lift


def pose(b, clip, t):
    op, keys = b.origin, {}

    def key(bone, p, q):
        keys[bone] = (p - op[bone], q)

    def window(a, peak, hold, end):
        return ramp(a, peak, t) * (1 - ramp(hold, end, t))

    phase = 2 * pi * t
    walk = clip in ("stride", "dash")
    dash = clip == "dash"
    idle = clip == "idle"
    steady = ramp(0.008, 0.931, t)
    nap = steady if clip == "nap" else 0
    hug = steady if clip == "hug" else 0
    guard = steady if clip == "guard" else 0
    crouch = steady if clip == "duck" else 0.62 * guard
    jump = sin(pi * t) if clip in ("jump", "air", "dive") else 0
    wind = window(0, 0.154, 0.155, 0.34)
    hit = window(0.113, 0.4, 0.439, 0.913)
    hurt = hit if clip == "hit" else 0
    drum = window(0, 0.326, 0.752, 1) if clip == "drum" else 0
    slam = window(0, 0.194, 0.211, 0.398) if clip == "tremor" else 0
    floor = window(0.245, 0.4, 0.538, 0.997) if clip == "tremor" else 0
    ram = window(0.176, 0.4, 0.527, 1) if clip == "shoulder" else 0
    throw = window(0.185, 0.4, 0.438, 0.937) if clip == "melon" else 0
    scoop = wind if clip == "melon" else 0
    glance = window(0.054, 0.374, 0.504, 0.887) if idle else 0
    lead = 1 if clip in ("cross", "heavy", "dive") else -1
    double = clip in ("breaker", "dive")
    strike = clip in ("knuckle", "jab", "cross", "slap", "upper", "heavy", "air", "sweep",
                      "dive", "breaker", "flurry")
    high = clip in ("upper", "breaker", "air")
    low = clip in ("sweep", "dive")
    swing = hit if strike else 0
    coil = wind if strike or clip == "shoulder" else 0
    # Four alternating beats. Playback reaches phase .4 at .20 s, then maps
    # the remaining .83 s to the last 60 percent of the authored clip.
    impacts = [window(a - 0.081, a, a + 0.004, a + 0.086)
               for a in (0.4 + 0.6 * i * 0.14 / 0.83 for i in range(4))] if drum else []
    pulse = sum(impacts)
    alternating = sum(impacts[::2]) - sum(impacts[1::2])
    # For a display the pelvis moves forward between the feet, while the
    # torso and shoulder girdle rotate up around it. Keep the muzzle level.
    stand = drum + 0.83 * slam + 0.48 * throw + (0.51 if high else 0.12) * swing
    sway = sin(phase) if walk else 0
    bounce = cos(phase * 2 - 0.76) if walk else 0
    breath = 0.016 * sin(phase) if idle else 0
    dip = (0.242 * crouch + 0.474 * nap + 0.169 * hug + 0.203 * floor
           + 0.069 * coil + 0.119 * scoop + 0.126 * ram + (0.042 if walk else 0))
    drive = 0.215 * ram + 0.102 * swing + 0.044 * floor - 0.127 * hurt - 0.093 * coil
    hips = op["pelvis"] + V((0.037 * sway, 0.037 * stand - dip + 0.032 * bounce,
                              0.137 * stand + drive * 0.64 - 0.066 * nap))
    pitch = -0.751 * stand + 0.209 * floor + 0.175 * ram + 0.106 * crouch + 0.24 * nap
    pitch += 0.127 * scoop + 0.084 * coil - 0.159 * hurt + (0.121 if low else 0) * swing
    yaw = 0.098 * sway + 0.263 * ram + lead * (0.213 * coil - 0.244 * swing)
    roll = -0.038 * sway - 0.127 * ram + 0.074 * alternating + 0.159 * hurt + 0.133 * nap
    pivot = euler(pitch, 0.37 * yaw, 0.52 * roll)
    chest = hips + pivot @ (op["rib"] - op["pelvis"])
    chest += V((-0.042 * sway - 0.066 * glance, breath - 0.031 * bounce - 0.026 * pulse,
                drive * 0.47 + 0.051 * glance))
    turn = euler(pitch * 0.86, yaw, roll)
    key("pelvis", hips, euler(pitch * 0.47, -0.217 * yaw, -0.325 * roll))
    key("lumbar", hips.lerp(chest, 0.451), pivot)
    key("rib", chest, turn)
    head = chest + euler(pitch * 0.648, yaw * 0.659, roll) @ (op["nape"] - op["rib"])
    head += V((0, -0.065 * glance - 0.13 * nap - 0.028 * ram, 0.033 * glance))
    key("nape", head, euler(0.103 * glance - 0.116 * drum + 0.289 * nap + 0.22 * floor
                            - 0.247 * hurt + 0.157 * ram + 0.093 * hug + 0.074 * scoop,
                            0.32 * yaw - 0.243 * glance, roll * 0.72 - 0.081 * glance))

    def limb(start, middle, end, origin, goal, pole, plant):
        # Clamp free reaches; a planted knuckle takes up the last centimetres
        # with scapular translation so it never floats during weight transfer.
        bend, actual = solve(origin, goal, pole, (op[middle] - op[start]).length,
                             (op[end] - op[middle]).length)
        shift = (goal - actual) * plant
        for bone, next_bone, p, q in ((start, middle, origin, bend), (middle, end, bend, actual)):
            key(bone, p + shift, (op[next_bone] - op[bone]).rotation_difference(q - p))
        return actual + shift

    for i, (s, label) in enumerate(SIDES):
        hip, knee, ankle, toe = [n + label for n in ("foot", "shin", "hock", "toe")]
        step, lift = footfall(t, s, False, dash) if walk else (0, 0)
        sole = op[toe] + V((s * (0.056 * stand + 0.169 * nap), 0.109 * lift + 0.234 * jump,
                            step + 0.322 * nap - 0.131 * jump + (0.193 if s < 0 else -0.122) * ram))
        foot = euler(0.319 * lift + 0.385 * jump, s * (0.131 * stand + 0.703 * nap), 0)
        goal = sole + foot @ (op[ankle] - op[toe])
        socket = op[hip] + hips - op["pelvis"]
        socket.z += 0.129 * step
        end = limb(hip, knee, ankle, socket, goal, V((s * (0.11 + 0.81 * nap), 0, 1)), 1 - jump)
        key(ankle, end, foot)
        key(toe, sole + end - goal, foot)

        arm, elbow, wrist, paw, fingers = [
            n + label for n in ("arm", "elbow", "wrist", "paw", "digits")
        ]
        socket = chest + turn @ (op[arm] - op["rib"])
        step, lift = footfall(t, s, True, dash) if walk else (0, 0)
        socket.z += 0.196 * step
        socket.y += 0.027 * lift
        hand = op[wrist] + V((s * (0.036 * lift + 0.108 * crouch), 0.125 * lift,
                              step + 0.142 * crouch + 0.11 * ram))
        # Positive around X folds the wrist back as the curled digits leave the floor.
        angle, twist, tilt, spread = 0.378 * lift, 0, 0, 0
        if s == 1:
            hand += V((0, 0.101 * glance, 0.133 * glance))
            angle -= 0.361 * glance
        if hug or nap or guard:
            hand = hand.lerp(V((s * 0.318, 0.774 + 0.078 * s, 0.914)), hug)
            hand = hand.lerp(V((s * 0.279, 0.203, 0.689 + 0.082 * s)), nap)
            hand = hand.lerp(V((s * 0.303, 0.907, 0.707)), guard)
            tilt = -s * (0.908 * hug + 0.796 * nap + 1.42 * guard)
            angle = -0.694 * hug - 0.087 * nap - 1.686 * guard
            spread = 0.87 * hug + 0.84 * guard
        if jump:
            hand += V((s * 0.112, 0.526 * jump, 0.265 * jump)) * jump
            angle -= 0.648 * jump
        if strike:
            power = swing if double or s == lead else 0
            if clip == "flurry":
                power = sum(window(a - 0.158, a, a + 0.007, a + 0.176)
                            for a in (0.4, 0.715) if s < 0)
                if s > 0:
                    power = window(0.397, 0.557, 0.573, 0.745)
            if s == lead or double:
                hand += V((s * 0.193, 0.443, -0.159)) * coil
            height = 1.531 if high else 0.412 if low else 1.106
            cross = 0.047 if clip in ("knuckle", "slap", "cross") else 0.294
            hand = hand.lerp(V((s * cross, height, 1.342)), power)
            angle -= (1.387 if high else 0.933) * power
            twist -= s * 0.409 * power
            spread = power if clip == "slap" else 0
        if drum:
            # Arms open to either side of the chest. Each cupped palm
            # sweeps across the midline on its own contact, then rebounds.
            contact = sum(impacts[i::2])
            hand = hand.lerp(chest + V((s * 0.642, -0.15, 0.597)), drum)
            hand = hand.lerp(chest + V((s * 0.271, -0.04, 0.443)), contact)
            spread = 0.89 * drum
            tilt = -s * 1.595 * drum
            twist = s * 0.232 * drum
        if slam or floor:
            hand = hand.lerp(V((s * 0.511, 2.018, 0.816)), slam)
            hand = hand.lerp(V((s * 0.419, 0.225, 1.197)), floor)
            angle = -1.908 * slam
            spread = 0.69 * slam
        if throw or scoop:
            hand = hand.lerp(V((s * 0.225, 0.404, 0.817)), scoop)
            hand = hand.lerp(V((s * 0.249, 1.178, 1.261)), throw)
            tilt = -s * 0.787 * (scoop + throw)
            angle = -0.983 * (scoop + throw)
            spread = 0.89 * throw + 0.73 * scoop
        pole = V((s * (0.46 + 0.955 * drum), -0.147 - 0.81 * drum, -1 + 0.93 * drum))
        end = limb(arm, elbow, wrist, socket, hand, pole, 1 - ramp(0.234, 0.449, hand.y))
        palm = euler(angle, twist, tilt)
        key(wrist, end, palm)
        key(paw, end + palm @ (op[paw] - op[wrist]), palm)
        # Apply the finger bend in the hand's own axes, then turn the whole
        # hand. The fingers open toward the chest even as the wrist twists.
        key(fingers, end + palm @ (op[fingers] - op[wrist]), palm @ euler(-1.347 * spread))
    return keys
