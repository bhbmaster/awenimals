"""Punch, a young Japanese macaque with a free right hand and a toy in his left."""

from math import cos, pi, sin

import numpy as np
from mathutils import Vector as V


SIDES = ((-1, "L"), (1, "R"))


def body(b):
    # Bent hind legs, rounded lumbar spine, short thick neck emerging from
    # a sloping shoulder. The skull is attached to the nape by fighters.py.
    b.bone("pelvis", (0, 0.655, -0.14))
    b.bone("lumbar", (0, 0.801, -0.034))
    b.bone("rib", (0, 0.975, 0.114))
    b.bone("nape", b.neck)
    b.muscle("pelvis", (0, 0.623, -0.131), (0.224, 0.242, 0.229), 0.449)
    b.muscle("lumbar", (0, 0.789, -0.072), (0.214, 0.313, 0.214), 0.667)
    b.muscle("lumbar", (0, 0.747, 0.044), (0.216, 0.274, 0.202), 0.63)
    b.muscle("rib", (0, 0.966, 0.105), (0.235, 0.238, 0.224), 0.914)
    b.bridge("nape", (0, 0.99, 0.112), (0, 1.184, 0.258), 0.183, 0.91, 0.865)
    for s, side in SIDES:
        arm, elbow, wrist, palm = [name + side for name in ("arm", "elbow", "wrist", "paw")]
        a, e = V((s * 0.192, 0.974, 0.142)), V((s * 0.374, 0.684, 0.085))
        w, p = V((s * 0.357, 0.561, 0.389)), V((s * 0.352, 0.519, 0.458))
        b.bone(arm, a)
        b.bone(elbow, e)
        b.bone(wrist, w)
        b.bone(palm, p)
        b.muscle(arm, a, (0.105, 0.134, 0.122))
        b.bridge(arm, a, e, 0.088, 0.967, 1.103)
        b.muscle(elbow, e, (0.075, 0.075, 0.083))
        b.bridge(elbow, e, w, 0.074, 0.986, 1.252)
        b.muscle(wrist, w, (0.054, 0.058, 0.058))
        b.bridge(wrist, w, p, 0.05, 1, 0.946)
        b.muscle(palm, p, (0.064, 0.051, 0.066), -0.71)
        b.muscle(palm, p + V((0, -0.058, 0.029)), (0.056, 0.042, 0.031))
        # Curled fingers and an opposable thumb. pawL serves as the grip
        # point for the stuffed orangutan in the live renderer.
        for i, length in enumerate((0.087, 0.099, 0.094, 0.074)):
            root = p + V((s * (i - 1.5) * 0.03, -0.012, 0.03))
            knuckle = root + V((0, -length * 0.53, 0.025))
            pad = root + V((-s * 0.006, -length, -0.006))
            b.bridge(palm, root, knuckle, 0.019, 1, 1.03)
            b.bridge(palm, knuckle, pad, 0.018, 1, 1.13)
        b.bridge(palm, p + V((-s * 0.04, 0.02, 0)), p + V((-s * 0.065, -0.045, 0.035)), 0.022)

        hip, knee, ankle, toe = [name + side for name in ("foot", "shin", "hock", "toe")]
        a, e = V((s * 0.137, 0.655, -0.141)), V((s * 0.206, 0.368, 0.099))
        w, p = V((s * 0.18, 0.108, -0.111)), V((s * 0.184, 0.055, 0.006))
        b.bone(hip, a)
        b.bone(knee, e)
        b.bone(ankle, w)
        b.bone(toe, p)
        b.bridge(hip, a, e, 0.129, 0.842, 0.994)
        b.muscle(hip, a.lerp(e, 0.336), (0.121, 0.222, 0.129), -0.641)
        b.muscle(knee, e, (0.083, 0.087, 0.093))
        b.bridge(knee, e, w, 0.077, 0.926, 1.209)
        b.muscle(ankle, w, (0.059, 0.066, 0.069))
        b.bridge(ankle, w, p, 0.054, 1, 1.156)
        b.muscle(ankle, (s * 0.18, 0.054, -0.088), (0.053, 0.053, 0.089))
        b.muscle(toe, p, (0.068, 0.05, 0.094))
        b.muscle(toe, p + V((0, -0.016, 0.026)), (0.079, 0.032, 0.081))
        for i, length in enumerate((0.139, 0.152, 0.139, 0.115)):
            offset = V((s * (i - 1.27) * 0.033, -0.023, 0))
            b.bridge(toe, p + offset + V((0, 0, 0.034)), p + offset + V((0, 0, length)), 0.025, 0.83, 1.1)
        b.bridge(toe, p + V((-s * 0.048, -0.009, 0)), p + V((-s * 0.088, -0.024, 0.081)), 0.029, 0.9)

    # Japanese macaques have a short, non-prehensile tail.
    prev = V((0, 0.677, -0.291))
    for i, (height, depth) in enumerate(((0.659, -0.385), (0.612, -0.453), (0.551, -0.493))):
        name = b.bone(f"tail{i:02}", prev)
        b.tail.append(name)
        tip = V((0.009 * i, height, depth))
        r = 0.059 - 0.009 * i
        b.bridge(name, prev, tip, r, 1, 1.1)
        b.muscle(name, tip, (r, r, r))
        prev = tip


def color(x, y, z):
    from anatomy import rgb, ramp

    # Brown-grey guard hairs on the back, a buff throat and paler underfur.
    side = abs(x)
    wave = np.sin(47 * x - 27 * y) * np.cos(41 * z + 17 * y)
    edge = 0.021 * wave + 0.013 * np.sin(93 * y - 31 * z)
    coat = np.tile(rgb("827161"), (len(x), 1))

    def wash(code, factor):
        coat[:] += (rgb(code) - coat) * factor[:, None]

    wash("584937", 0.71 * ramp(-0.04, -0.32, z + edge - 0.63 * (y - 0.74)))
    bib = ramp(0.098, 0.244, z + edge - 0.55 * (y - 0.8) - 0.41 * side)
    wash("c4af91", bib * ramp(0.398, 0.613, y) * ramp(0.269, 0.144, side))
    wash("6b594d", ramp(0.416, 0.122, y) * 0.79)
    bare = np.maximum(ramp(0.346, 0.44, z + edge * 0.27) * ramp(0.69, 0.54, y), ramp(0.143, 0.083, y))
    wash("a37563", bare)
    # Digit grooves follow the palms through the animation.
    fingers = np.cos((side - 0.352) * (2 * pi / 0.03)) * ramp(0.523, 0.449, y)
    toes = np.cos((side - 0.158) * (2 * pi / 0.033)) * ramp(0.017, 0.103, z)
    grooves = np.where(y > 0.2, fingers, toes)
    wash("4b3832", bare * ramp(-0.22, 1, grooves) * 0.72)
    return coat * (0.97 + 0.071 * wave + 0.038 * np.sin(93 * x - 41 * y + 65 * z))[:, None]


def step_at(t, dash):
    """Plant at a constant ground speed, then gather the foot under the hip."""
    duty, distance = (0.4, 1.45) if dash else (0.5, 1.05)
    phase = t % 1
    if phase <= duty:
        return distance * (duty * 0.5 - phase), 0
    swing = (phase - duty) / (1 - duty)
    return -0.5 * duty * distance * cos(pi * swing), sin(pi * swing) ** 2


def pose(b, clip, t):
    from actions import euler, ramp, solve

    op, out = b.origin, {}

    def key(name, point, q):
        out[name] = (point - op[name], q)

    def limb(names, root, goal, pole, end_rot):
        # Keep individual bone lengths while folding the high knees and elbows.
        first, middle, end, tip = names
        a = op[middle] - op[first]
        c = op[end] - op[middle]
        bend, distal = solve(root, goal, pole, a.length, c.length)
        key(first, root, a.rotation_difference(bend - root))
        key(middle, bend, c.rotation_difference(distal - bend))
        key(end, distal, end_rot)
        # Rotate the original wrist-to-hand offset to keep the toy grip
        # attached as the wrist turns. The same rule carries toes with ankles.
        key(tip, distal + end_rot @ (op[tip] - op[end]), end_rot)

    def pulse(at, up, down):
        return ramp(at - up, at, t) * (1 - ramp(at, at + down, t))

    walk, dash = clip in ("stride", "dash"), clip == "dash"
    idle = clip == "idle"
    guard, duck = clip == "guard", clip == "duck"
    hug, nap = clip == "hug", clip == "nap"
    parade, plush = clip == "parade", clip == "plush"
    blanket, fruit, perch = clip == "blanket", clip == "fruit", clip == "perch"
    kick = clip in ("sweep", "heavy", "air", "dive")
    phase = 2 * pi * t
    air = sin(pi * t) if clip in ("jump", "air", "dive") else 0
    settle = ramp(0, 0.94, t) if guard or duck or nap or hug else 0
    if idle or walk or guard or duck or nap or hug or clip == "jump":
        press = wind = 0
    else:
        # Match the mixer's mapping of the first contact to 40% of each clip.
        press, wind = pulse(0.4, 0.238, 0.461), pulse(0.171, 0.171, 0.173)
    if clip == "flurry":
        press = sum(pulse(at, 0.093, 0.111) for at in (0.4, 0.6, 0.8))
    hurt = press if clip == "hit" else 0
    strike = press - hurt
    embrace = settle
    if plush or parade:
        embrace = ramp(0.014, 0.283, t) * (1 - ramp(0.818, 1, t))
    if parade:
        # The four beats alternate feet at the actual 145 ms contact spacing.
        beats = [pulse(0.4 + i * 0.6 * 0.145 / 0.77, 0.064, 0.078) for i in range(4)]
        bob, sway = sum(beats), beats[0] - beats[1] + beats[2] - beats[3]
    else:
        bob, sway = (press if plush else 0), 0

    # A crouch is followed by extension through the hips. Walking tips the
    # spine forward, with a leftward weight shift to counter the trailing toy.
    breath = sin(phase) if idle else 0
    peek = pulse(0.369, 0.201, 0.297) if idle else 0
    tilt = 0.687 if walk else 0
    dip = 0.067 * wind + 0.078 * hurt + 0.063 * air
    dip += (0.349 if nap else 0.25 if duck else 0.142 if guard else 0.052) * settle
    thrust = 0.149 * strike - 0.084 * wind - 0.118 * hurt
    lift = 0.132 * bob + (0.169 if perch else 0.061 if clip == "upper" else 0) * strike
    if walk:
        tilt += 0.034 * sin(phase * 2) + 0.041 * dash
        dip += 0.021 + (0.043 if dash else 0.028) * cos(phase * 2)
    elif kick:
        tilt += 0.273 * strike if clip in ("dive", "sweep") else -0.186 * strike
    elif clip == "upper":
        tilt += 0.196 * wind - 0.255 * strike
    elif plush or parade or hug:
        tilt -= 0.129 * embrace
    else:
        tilt += (0.446 if nap else 0.272 if duck else 0.084) * settle
        tilt += 0.262 * strike - 0.324 * hurt + 0.062 * peek - 0.146 * air * cos(phase)
    swing = sin(phase) if walk else 0
    side = 0.052 * swing - 0.021 * breath + 0.079 * sway
    root = op["pelvis"] + V((side, lift - dip + 0.012 * breath, thrust * 0.39 - 0.088 * settle))
    yaw = -0.118 * swing + 0.154 * sway + 0.116 * wind - 0.203 * strike
    if clip in ("cross", "slap", "blanket", "breaker"):
        yaw += 0.159 * wind - 0.219 * strike
    roll = 0.074 * swing - 0.131 * sway + 0.131 * hurt
    pelvis = euler(tilt * 0.36, -yaw * 0.42, roll * 0.5)
    turn = euler(tilt, yaw, roll)
    key("pelvis", root, pelvis)
    for name, amount in (("lumbar", 0.72), ("rib", 1)):
        rot = euler(tilt * amount, yaw * amount, roll * amount)
        point = root + turn @ (op[name] - op["pelvis"]) + V((0, 0, thrust * 0.61 * amount))
        key(name, point, rot)

    def chest(name):
        return root + turn @ (op[name] - op["pelvis"]) + V((0, 0, thrust * 0.61))

    # Scan, glance down at the plush, then look up. Stabilise the eyes in a run.
    nod = 0.031 * breath + 0.216 * peek - 0.196 * hurt + 0.175 * embrace
    nod += 0.37 * nap * settle - 0.17 * (fruit or clip == "upper") * strike
    nod += 0.047 * sin(2 * phase) if walk else 0
    glance = -0.325 * peek + 0.091 * breath + 0.062 * swing - 0.089 * sway
    key("nape", chest("nape"), euler(nod, glance, -0.097 * peek - 0.268 * nap * settle + 0.084 * sway))

    for s, label in SIDES:
        hip, knee, ankle, toe = [name + label for name in ("foot", "shin", "hock", "toe")]
        shift, rise = step_at(t + (0.5 if s > 0 else 0), dash) if walk else (0, 0)
        if parade:
            rise = max(0, s * sway)
        drive = strike if kick and s > 0 else 0
        foot = op[ankle] + V((
            s * (0.05 * settle + 0.081 * air),
            0.146 * rise + 0.216 * air + 0.098 * bob + 0.103 * perch * strike
            + (0.071 if clip == "sweep" else 0.292) * drive,
            shift + 0.21 * nap * settle + 0.641 * drive - 0.102 * air,
        ))
        step = euler(-0.257 * rise - 0.731 * drive + 0.25 * air, s * 0.114, 0)
        limb((hip, knee, ankle, toe), root + pelvis @ (op[hip] - op["pelvis"]), foot,
             V((s * 0.51, 0.23, 1)), step)

        arm, elbow, wrist, hand = [name + label for name in ("arm", "elbow", "wrist", "paw")]
        shoulder = chest(arm)
        goal = op[wrist] + V((side, 0.027 * breath + lift - dip, 0))
        twist, turn_in = 0, 0
        if walk and s < 0:
            # Left fingers trail the toy by its arm, clear of the hind foot.
            goal = V((-0.412, 0.422 + 0.069 * swing, -0.139 + 0.103 * swing))
            twist = 0.68
        elif walk:
            # Land on the right hand as the opposite foot comes forward.
            shift, rise = step_at(t - 0.078, dash)
            goal = V((0.25, 0.155 + 0.183 * rise, 0.35 + shift))
            twist = -0.465 + 0.32 * rise
        elif s < 0:
            goal += V((-0.063 * strike, 0.039 * peek + 0.162 * air, -0.299 * strike + 0.049 * air))
            twist = 0.46 * strike
        else:
            # The empty hand leads. Scoop fruit from below, pass the blanket
            # overhead or drive the wrist up beneath the chin for an uppercut.
            reach = 0 if kick or parade or plush else strike
            high = 0.69 if clip == "upper" else 0.54 if blanket else 0.43 if fruit else 0.274
            curl = 0.535 if blanket else -0.232 if fruit or clip == "upper" else 0.023
            goal += V((
                -0.327 * reach + 0.093 * wind - 0.046 * peek,
                high * reach + curl * wind + 0.291 * air + 0.246 * hurt,
                (0.461 if clip == "upper" else 0.586) * reach - 0.234 * wind
                - 0.195 * hurt + 0.138 * air + 0.027 * breath,
            ))
            twist = -(1.31 if fruit or clip == "upper" else 0.824) * reach - 0.273 * air
            turn_in = -0.448 * reach if clip in ("slap", "cross") else 0
        if embrace:
            cradle = V((s * 0.236 + side, 0.69 + lift - dip, 0.618 + thrust * 0.49 - 0.071 * settle))
            goal = goal.lerp(cradle, embrace)
            turn_in -= s * 0.536 * embrace
        limb((arm, elbow, wrist, hand), shoulder, goal, V((s * 0.74, -0.53, -0.68)),
             euler(twist, turn_in, 0))

    point = root + pelvis @ (op[b.tail[0]] - op["pelvis"])
    for i, name in enumerate(b.tail):
        tilt_tail = 0.24 * strike + 0.17 * air + 0.12 * swing + 0.26 * settle
        rot = euler(tilt_tail, 0.196 * swing - 0.087 * breath, 0)
        key(name, point, rot)
        if i + 1 < len(b.tail):
            point += rot @ (op[b.tail[i + 1]] - op[name])
    return out
