"""The dancer balances on two hind feet. The wrists hang free of the chest."""

from math import sin, cos, pi
from mathutils import Vector as V
from actions import euler, ramp, solve

sides = ((-1, "L"), (1, "R"))


def body(b):
    b.bone("pelvis", (0, 0.616, -0.024))
    b.bone("lumbar", (0, 0.916, 0))
    b.bone("rib", (0, 1.24, 0.046))
    b.bone("nape", b.neck)
    b.muscle("pelvis", (0, 0.647, -0.006), (0.316, 0.321, 0.278))
    b.muscle("lumbar", (0, 0.893, 0.032), (0.316, 0.491, 0.285), 0.11)
    b.muscle("rib", (0, 1.212, 0.067), (0.271, 0.351, 0.256), 0.12)
    b.muscle("nape", (0, 1.44, 0.112), (0.216, 0.194, 0.216), 0.18)
    for s, label in sides:
        a, e, w, p = [name + label for name in ("arm", "elbow", "wrist", "paw")]
        b.bone(a, (s * 0.206, 1.275, 0.088))
        b.bone(e, (s * 0.339, 1.061, 0.198))
        b.bone(w, (s * 0.402, 1.175, 0.444))
        b.bone(p, (s * 0.419, 1.10, 0.529))
        b.bridge(a, b.origin[a], b.origin[e], 0.102, 1, 1)
        b.bridge(e, b.origin[e], b.origin[w], 0.083, 0.979, 1)
        b.muscle(w, b.origin[w], (0.074, 0.078, 0.077))
        b.bridge(w, b.origin[w], b.origin[p], 0.067)
        b.muscle(p, b.origin[p], (0.072, 0.079, 0.061))
        for i in range(-1, 2):
            b.muscle(
                p, b.origin[p] + V((i * 0.038, -0.044 + 0.009 * abs(i), 0.012)), (0.031, 0.048, 0.046)
            )
        hip, knee, hock, toe = [name + label for name in ("foot", "shin", "hock", "toe")]
        b.bone(hip, (s * 0.167, 0.657, -0.018))
        b.bone(knee, (s * 0.194, 0.413, 0.108))
        b.bone(hock, (s * 0.229, 0.231, -0.065))
        b.bone(toe, (s * 0.26, 0.073, 0.034))
        b.bridge(hip, b.origin[hip], b.origin[knee], 0.131, 1, 1.17)
        b.bridge(knee, b.origin[knee], b.origin[hock], 0.089, 1, 1.15)
        b.bridge(hock, b.origin[hock], b.origin[toe], 0.063, 1, 1.04)
        b.muscle(toe, b.origin[toe] + V((s * 0.012, -0.009, 0.048)), (0.077, 0.063, 0.121))
        for i in range(-1, 2):
            b.muscle(
                toe,
                b.origin[toe] + V((s * 0.028 + i * 0.042, -0.026, 0.124 - 0.013 * abs(i))),
                (0.038, 0.041, 0.057),
            )
        b.chains.append((False, s, hip, knee, toe))
    prev = V((0, 0.671, -0.197))
    for j, (x, y, z) in enumerate(
        [
            (-0.04, 0.601, -0.314),
            (-0.123, 0.531, -0.391),
            (-0.236, 0.488, -0.401),
            (-0.346, 0.481, -0.385),
            (-0.452, 0.511, -0.36),
            (-0.529, 0.562, -0.345),
            (-0.567, 0.647, -0.341),
            (-0.581, 0.748, -0.353),
            (-0.596, 0.84, -0.372),
            (-0.632, 0.914, -0.401),
            (-0.685, 0.965, -0.425),
        ]
    ):
        name = b.bone(f"tail{j:02}", prev)
        b.tail.append(name)
        r = 0.068 - 0.0023 * j
        b.bridge(name, prev, (x, y, z), r, 1, 1.04)
        b.muscle(name, (x, y, z), (r, r, r))
        prev = V((x, y, z))


def pose(b, clip, t):
    op = b.origin
    out = {}

    def key(name, position, q=None):
        out[name] = (position - op[name], q or euler())

    def chain(first, next_bone, point, target):
        key(first, point, (op[next_bone] - op[first]).rotation_difference(target - point))

    # Contact times transformed by the same startup curve as the browser mixer.
    accents = {
        "groove": (0.4, 0.663),
        "shuffle": (0.4, 0.631),
        "dance": (0.4, 0.55, 0.70),
        "disco": (0.4, 0.529, 0.658, 0.787),
        "flurry": (0.4, 0.6, 0.8),
    }
    looping = clip in ("idle", "stride", "dash")
    contacts = accents.get(
        clip, () if looping or clip in ("guard", "duck", "hug", "nap", "jump") else (0.4,)
    )

    def pulse(at):
        length = 0.126 if len(contacts) > 1 else 0.26
        return ramp(at - length, at, t) * (1 - ramp(at, at + length * 1.3, t))

    # Give each paw every other beat. Their difference changes sign with
    # the leading paw, so the torso rocks in time with the dance.
    beats = [sum(pulse(at) for at in contacts[i::2]) for i in range(2)]
    touch = max(beats)
    alternate = beats[0] - beats[1]
    dancing = clip in ("dance", "disco", "groove", "shuffle")
    kick = clip in ("disco", "shuffle", "heavy", "sweep", "breaker", "dive", "air")
    steps = {"stride": 1, "dash": 1.34}.get(clip, 0)
    air = sin(pi * t) if clip in ("jump", "air", "dive") else 0
    tuck = t if clip in ("guard", "duck", "nap", "hug") else 0
    nap = t if clip == "nap" else 0
    hug = t if clip == "hug" else 0
    crouch = tuck - hug
    guard = t if clip == "guard" else 0
    hurt = touch if clip == "hit" else 0
    phase = 2 * pi * t
    sway = sin(phase) if looping else alternate if dancing else 0
    rock = cos(phase * 2) if looping else -touch if dancing else 0
    # Hips move first. The shoulders counterbalance, while the eyes stay level.
    shift = 0.058 * sway + (0.084 * alternate if kick else 0)
    dip = -0.025 * (1 - rock) - 0.208 * crouch - 0.073 * nap - 0.097 * hug + 0.046 * touch
    lean = 0.075 * steps + 0.127 * crouch + 0.31 * nap + 0.205 * hug - 0.223 * hurt
    push = (0.19 if not kick else 0.07) * touch - 0.37 * hurt
    hips = V((shift, dip, -0.024 * crouch))
    thorax = V((-0.043 * sway, dip - 0.077 * crouch - 0.115 * nap + 0.021 * rock, push + lean * 0.76))
    turn = euler(lean, 0.171 * alternate - 0.089 * sway, 0.154 * sway - 0.13 * hurt)
    key("pelvis", op["pelvis"] + hips, euler(0, -0.08 * sway, 0.068 * sway))
    key(
        "lumbar",
        op["lumbar"] + hips.lerp(thorax, 0.47),
        euler(lean * 0.63, 0.05 * alternate, 0.129 * sway),
    )
    key("rib", op["rib"] + thorax, turn)

    def upper(v):
        return op["rib"] + thorax + turn @ (v - op["rib"])

    key(
        "nape",
        upper(op["nape"]),
        euler(
            0.041 * rock + 0.29 * nap + 0.161 * hug - 0.218 * hurt,
            -0.112 * sway,
            0.09 * sway + 0.151 * hurt - 0.166 * nap,
        ),
    )
    for i, (s, label) in enumerate(sides):
        hip, knee, hock, toe = [name + label for name in ("foot", "shin", "hock", "toe")]
        stride = s * sin(phase) * steps
        lift = max(0, s * cos(phase)) ** 2 * steps
        strike = beats[i] if kick else 0
        leg = op[hip] + hips
        sole = op[toe] + V(
            (
                s * (0.046 * lift + 0.017 * air),
                0.133 * lift + 0.248 * air + 0.45 * strike,
                0.261 * stride + 0.599 * strike - 0.143 * air + 0.323 * nap,
            )
        )
        ankle = sole + V((-s * 0.031, 0.158 - 0.132 * strike, -0.099 - 0.087 * strike))
        bend, ankle = solve(
            leg, ankle, V((s * 0.37, 0.3, 1)), (op[hip] - op[knee]).length, (op[hock] - op[knee]).length
        )
        chain(hip, knee, leg, bend)
        chain(knee, hock, bend, ankle)
        chain(hock, toe, ankle, sole)
        key(toe, sole, euler(-0.78 * strike + 0.272 * air - 0.19 * lift, s * 0.157, 0))

        a, e, w, p = [name + label for name in ("arm", "elbow", "wrist", "paw")]
        shoulder = upper(op[a])
        reach = 0 if kick or hurt else beats[i]
        if clip == "slap":
            reach = touch
        if clip == "cross":
            reach = beats[1 - i]
        bounce = s * (0.109 * cos(phase - 0.45) if looping else 0.105 * alternate)
        goal = upper(op[w]) + V(
            (
                s * (-0.23 * reach - 0.153 * guard - 0.198 * hug - 0.08 * nap + 0.024 * sway),
                bounce
                + 0.081
                + 0.113 * guard
                - 0.265 * nap
                - 0.21 * hug
                + 0.207 * air
                - 0.146 * strike
                + 0.073 * stride,
                0.308 * reach - 0.084 * guard + 0.113 * hug - 0.133 * strike,
            )
        )
        if clip == "upper":
            goal.y += 0.274 * reach
        if clip == "dance":
            goal.x += s * 0.131 * reach
        elbow, wrist = solve(
            shoulder, goal, V((s * 0.65, -1, -0.16)), (op[e] - op[a]).length, (op[w] - op[e]).length
        )
        paw = wrist + V((s * 0.018, -0.092 + 0.116 * reach - 0.029 * bounce, 0.073 + 0.036 * reach))
        chain(a, e, shoulder, elbow)
        chain(e, w, elbow, wrist)
        chain(w, p, wrist, paw)
        key(p, paw, euler(-0.756 * reach - 0.052 * sway, 0, 0.084 * s))
    # Propagate the wave out to the free tip without stretching the tail.
    loc = op[b.tail[0]] + hips
    for j, name in enumerate(b.tail):
        f = (j + 1) / len(b.tail)
        wave = sin(phase - f * 2.11) if looping else alternate * cos(f * 1.81)
        q = euler(0.243 * f * wave, 0.26 * f * wave, -0.143 * f * wave - 0.158 * nap)
        key(name, loc, q)
        if j + 1 < len(b.tail):
            loc += q @ (op[b.tail[j + 1]] - op[name])
    return out
