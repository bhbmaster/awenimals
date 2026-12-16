"""Honey badger. Low swinging gait, broad digging forefeet and a loose shoulder girdle."""

from math import pi, sin, cos
import numpy as np
from mathutils import Vector as V
from actions import euler, ramp, solve
from anatomy import rgb, ramp as blend


def body(b):
    b.bone("pelvis", (0, 0.677, -0.52))
    b.bone("lumbar", (0, 0.65, -0.056))
    b.bone("rib", (0, 0.662, 0.434))
    b.bone("nape", b.neck)
    b.muscle("pelvis", (0, 0.671, -0.525), (0.293, 0.314, 0.403), 0.077)
    b.muscle("lumbar", (0, 0.648, -0.096), (0.287, 0.292, 0.635), 0.021)
    b.muscle("rib", (0, 0.646, 0.335), (0.308, 0.322, 0.46), 0.018)
    b.muscle("rib", (0, 0.661, 0.539), (0.272, 0.32, 0.289), -0.162)
    b.bridge("nape", (0, 0.711, 0.48), (0, 0.758, 0.857), 0.236, 1.03, 0.67)
    for s, side in ((-1, "L"), (1, "R")):
        for front in (True, False):
            if front:
                ids = ("arm", "elbow", "wrist", "paw")
                landmarks = [(0.19, 0.704, 0.509), (0.226, 0.397, 0.324),
                             (0.21, 0.149, 0.466), (0.218, 0.086, 0.552)]
            else:
                ids = ("foot", "shin", "hock", "toe")
                landmarks = [(0.18, 0.66, -0.568), (0.215, 0.394, -0.383),
                             (0.209, 0.173, -0.672), (0.21, 0.08, -0.555)]
            a, e, w, p = [b.bone(n + side, (x * s, y, z)) for n, (x, y, z) in zip(ids, landmarks)]
            A, E, W, P = [b.origin[k] for k in (a, e, w, p)]
            b.chains.append((front, s, a, e, p))
            b.bridge(a, A, E, 0.142 if front else 0.161, 0.85, 1.25)
            b.bridge(e, E, W, 0.096 if front else 0.091, 0.92, 1.19)
            b.bridge(w, W, P, 0.078, 1.12)
            b.muscle(p, P, (0.115 if front else 0.096, 0.085, 0.131))
            # Five broad digits, with longer tapered tips on the excavating paws.
            for j in range(-2, 3):
                base = P + V((j * (0.046 if front else 0.039), -0.026, 0.103 - abs(j) * 0.017))
                b.muscle(p, base, (0.036, 0.054, 0.073))
                if front:
                    b.muscle(p, base + V((0.003 * j, -0.011, 0.091)), (0.026, 0.036, 0.069), 0.24)
    # The short, bristly brush is carried above the back when scenting.
    start = V((0, 0.768, -0.805))
    for j in range(9):
        u = (j + 1) / 9
        end = V((0.022 * u, 0.768 + 0.31 * u ** 1.65, -0.805 - 0.484 * u))
        name = b.bone("tail%02d" % j, start)
        b.tail.append(name)
        r = 0.092 + 0.025 * sin(pi * u) - 0.041 * u ** 5
        b.bridge(name, start, end, r, 1, 1.13)
        start = end


def color(x, y, z):
    # Silver grizzle fades to a narrow cream border over the black sides.
    dust = np.sin(56 * y + 13 * x) * np.cos(49 * z - 19 * x)
    ripple = 0.008 * dust + 0.011 * np.sin(11 * z + 8 * x)
    tail = np.clip((-z - 0.805) / 0.484, 0, 1)
    hem = 0.715 + 0.134 * blend(0.32, 0.91, z) + 0.041 * np.cos(5 * z + 2.7)
    hem = hem + (0.768 + 0.31 * tail ** 1.65 - hem) * blend(0.13, 0.41, tail)
    border = y - hem + ripple
    ink = rgb("242127") * (0.69 + 0.33 * blend(0.08, 0.55, y))[:, None]
    silver = rgb("bdbbb5") * (1 + 0.16 * dust + 0.079 * np.cos(x * 111 - 8 * z))[:, None]
    silver += (rgb("f4eede") - silver) * blend(0.094, 0.022, border)[:, None]
    c = ink + (silver - ink) * blend(-0.018, 0.024, border)[:, None]
    claw = blend(0.696, 0.733, z + 0.29 * abs(abs(x) - 0.218)) * blend(0.123, 0.076, y)
    return np.clip(c + (rgb("ad987d") - c) * claw[:, None], 0, 1)


def pose(b, clip, t):
    rest = b.origin
    out = {}

    def key(name, point, q=None):
        out[name] = (point - rest[name], q or euler())

    def pulse(at, width, release):
        return ramp(at - width, at, t) * (1 - ramp(at, at + release, t))

    phase = 2 * pi * t
    run = 1 if clip == "stride" else 1.21 if clip == "dash" else 0
    resting = clip in ("guard", "duck", "nap", "hug")
    down = ramp(0, 0.87, t) if resting else 0
    hug = down if clip == "hug" else 0
    nap = down if clip == "nap" else 0
    loaf = down * (0.48 if clip in ("hug", "guard") else 1)
    air = sin(pi * t) if clip in ("jump", "air", "dive") else 0
    attack = not (run or resting or clip in ("idle", "jump", "hit", "roll"))
    impact = pulse(0.4, 0.232, 0.474) if attack else 0
    wind = pulse(0.18, 0.18, 0.19) if attack else 0
    recoil = pulse(0.36, 0.32, 0.63) if clip == "hit" else 0
    spin = ramp(0.062, 0.931, t) if clip == "roll" else 0
    curl = sin(pi * spin)
    high = clip in ("upper", "breaker", "tunnel", "air")
    lunge = impact if clip == "houdini" else 0
    scoop = clip in ("tunnel", "gravel")
    dig = clip in ("scrabble", "flurry")
    # Separate paw contacts follow the game's nonlinear startup clock.
    first = pulse(0.4, 0.179, 0.156) if dig else 0
    second = pulse(0.609, 0.151, 0.215) if dig else 0
    if clip == "flurry":
        first += pulse(0.8, 0.133, 0.185)
    sniff = pulse(0.405, 0.373, 0.329) if clip == "idle" else 0
    track = pulse(0.811, 0.135, 0.182) if clip == "idle" else 0
    sway = sin(phase) * run
    # Shoulders swing into each forefoot. The raised snout samples the air
    # after two short breaths near the ground.
    pitch = 0.158 * sniff + 0.195 * run + 0.169 * loaf - 0.113 * hug
    pitch += (0.24 if scoop else 0.122) * wind - (0.34 if high else 0.064) * impact
    pitch += 0.143 * (first + second) - 0.234 * recoil + (t - 0.5) * 0.39 * air
    yaw = 0.17 * sniff * cos(phase) + 0.11 * sway + 0.19 * (first - second)
    yaw += 0.47 * lunge - (0.324 if clip == "houdini" else 0.11) * wind
    roll = 0.11 * sway + 0.18 * (first - second) + 0.21 * nap - 0.302 * lunge
    shift = 0.176 * impact + 0.093 * lunge - 0.1 * wind - 0.197 * recoil
    sink = 0.244 * loaf + 0.091 * curl
    low = (0.179 if scoop else 0.093) * wind + 0.106 * sniff + 0.095 * run
    rise = (0.216 if high else 0.054) * impact + 0.126 * lunge + 0.181 * air
    rear = V((-0.035 * sway, -sink - 0.045 * run + 0.043 * air, 0.31 * shift))
    fore = V((0.061 * sway, rise - sink - low + 0.024 * cos(phase * 2) * run, shift))
    tilt = euler(pitch, yaw, roll)
    hips = euler(-0.04 * air, -yaw * 0.56, -0.36 * roll)
    key("pelvis", rest["pelvis"] + rear, hips)
    # Blend the middle of the back between hips and shoulders. lerp moves
    # it along a line while slerp turns it along a rotation arc.
    key("lumbar", rest["lumbar"] + rear.lerp(fore, 0.48), hips.slerp(tilt, 0.47))
    key("rib", rest["rib"] + fore, tilt)

    def chest(p):
        return rest["rib"] + fore + tilt @ (p - rest["rib"])

    nod = (0.26 + 0.052 * sin(phase * 6)) * sniff - 0.215 * track + 0.119 * run - 0.163 * hug
    nod += 0.136 * wind - 0.176 * impact * scoop + 0.14 * nap
    key("nape", chest(rest["nape"]), tilt @ euler(nod, -0.61 * yaw, -0.54 * roll))

    for front, s, a, e, p in b.chains:
        w = ("wrist" if front else "hock") + a[-1]
        A, E, W, P = (rest[k] for k in (a, e, w, p))
        base = chest(A) if front else A + rear
        step = phase + (pi if s == 1 else 0) + (0 if front else 2.64)
        stride = 0.239 * run * sin(step)
        lift = max(0, cos(step)) ** 2 * run
        lead = s == (1 if clip in ("cross", "heavy") else -1)
        both = clip in ("heavy", "breaker", "dive", "gravel", "houdini", "tunnel")
        strike = impact if front and (both or lead) else 0
        paw = (first if s == -1 else second) if front else 0
        if dig:
            strike = 0
        rise = (0.793 if high else 0.127 if clip == "sweep" else 0.466) * strike
        reach = 0.594 * strike + 0.274 * paw + 0.243 * loaf
        if not front:
            reach = 0.217 * loaf - 0.194 * air
        else:
            rise += 0.141 * paw + 0.361 * hug + 0.129 * wind * (not scoop)
            reach += 0.207 * air + 0.169 * hug + 0.172 * wind * scoop
        lateral = (-0.236 * strike + 0.159 * wind) if clip in ("slap", "cross", "sweep") else 0
        angle = -0.111 * lift - 0.43 * strike + 0.24 * nap + 0.27 * curl
        foot = P + V((s * (0.058 * loaf + lateral), 0.138 * lift + rise + 0.21 * air + 0.217 * curl, stride + reach))
        bend = V((s * 0.317, 0, -1 if front else 1))
        sole = euler(angle, s * (0.107 * loaf + 0.336 * hug), 0)
        joint, ankle = solve(base, foot + sole @ (W - P), bend, (A - E).length, (E - W).length)
        key(a, base, (E - A).rotation_difference(joint - base))
        key(e, joint, (W - E).rotation_difference(ankle - joint))
        key(w, ankle, sole)
        key(p, ankle + sole @ (P - W), sole)

    tip = rest[b.tail[0]] + rear
    for j, name in enumerate(b.tail):
        u = (j + 1) / len(b.tail)
        flick = (0.135 + 0.115 * run) * sin(phase - 1.82 * u)
        q = euler(0.226 * run + 0.166 * sniff - 0.482 * nap + 0.112 * impact, flick, 0)
        key(name, tip, q)
        if j + 1 < len(b.tail):
            tip += q @ (rest[b.tail[j + 1]] - rest[name])
    if clip == "roll":
        # Roll the tucked skeleton about the spine, including the attached head.
        axis = V((0, 0.573, 0))
        turn = euler(0, 0, 2 * pi * spin)
        for k, (offset, q) in out.items():
            key(k, axis + turn @ (rest[k] + offset - axis), turn @ q)
    return out
