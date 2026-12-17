"""Pose the Blender deformation controls and bake a named timeline for WebGL.

Each marker is a clip. Attack peaks are sampled at a common phase, then synced
to the combat clock on playback. Positions are authored in Y-up stage space.
"""

import bpy, json
from math import pi, sin, cos, sqrt
from mathutils import Vector as V, Euler, Quaternion
from pathlib import Path
from conformation import SPECIES, species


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
    # The law of cosines gives the elbow's distance along the reach axis.
    # Project the pole off that axis to choose which way the elbow bends.
    prop = (upper**2 - lower**2 + dist**2) / (2 * dist)
    bend = (pole - axis * axis.dot(pole)).normalized()
    elbow = shoulder + axis * prop + bend * sqrt(max(0, upper**2 - prop**2))
    return elbow, shoulder + axis * min(diff.length, dist + 0.022)


# Travel per stride (match world.js), stance fraction, paw clearance,
# vertical excursion. Enzo reaches long and low, Barkleigh tracks close
# to the ground, Rumi prances and Kabosu has a compact springy trot.
TROTS = {
    3: (1.34, 0.464, 0.132, 0.033),
    9: (1.53, 0.485, 0.123, 0.027),
    11: (1.38, 0.428, 0.166, 0.045),
    12: (1.53, 0.476, 0.111, 0.024),
}


def footfall(t, sign, front, cat_walk, stance):
    """Sample touchdown, loaded stance, toe-off and recovery in stride time."""
    # A walking cat sets down a hind paw a quarter cycle ahead of the
    # ipsilateral forepaw. Trotting pairs touch down on opposite diagonals.
    delay = (0.25 if cat_walk else 0.5) if front else 0
    cycle = (t - delay + (0.5 if sign > 0 else 0)) % 1
    if cycle <= stance:
        return stance * 0.5 - cycle, 0, 0, 0
    swing = (cycle - stance) / (1 - stance)
    # Hermite recovery. Velocity matches the ground at both ends, so a
    # paw continues back after toe-off, then reaches through before planting.
    travel = swing * swing * (3 - 2 * swing) - cycle + stance * 0.5
    arch = sin(pi * swing) ** 1.4
    early = cos(pi * swing)
    return travel, arch * (1 + 0.26 * early), arch * (1 + early), arch * (1 - early)


def sample(body, clip, t):
    # t runs from 0 to 1. src/world.js maps the first active attack frame
    # to 0.4, so fast and slow attacks can share the same contact pose.
    k = body.k
    if k in SPECIES:
        return species(k).pose(body, clip, t)
    if k == 10:
        from dancer import pose

        return pose(body, clip, t)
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
    travelling = clip in ("stride", "dash") and not (em or pen or hip)
    cat_walk = travelling and not dog and clip == "stride"
    yaw = pitch = roll = side = fwd = chestUp = hipUp = loaf = reach = liftPaw = swat = flap = tip = 0.0
    nod = 0.0
    both = False
    lead = -1
    # A weight shift into the supporting side precedes a forepaw lift.
    sit = k == 0 and clip in ("idle", "honk", "loud", "echo", "peek", "guard")
    flip = em and clip in ("flip", "backflip", "rebound")
    tuck_air = 0.0
    roll_air = 0.0
    if clip == "idle":
        chestUp = 0.012 * sin(phase)
        roll = 0.019 * sin(phase)
        if k == 8:
            loaf = 0.069 + 0.032 * sin(phase)
        if k == 1:
            pitch = 0.032 * sin(phase)
        if k in (3, 9):
            # Enzo leans into a greeting with his chin tipped up, while
            # Kabosu settles over a back paw and holds her sideways glance.
            lean = ramp(0.04, 0.33, t) * (1 - ramp(0.51, 0.975, t))
            side = (0.034 if k == 9 else -0.024) * lean
            fwd = (0.041 if k == 9 else -0.018) * lean
            chestUp -= (0.027 if k == 9 else 0.009) * lean
            hipUp = 0.009 * sin(phase - 0.75)
            roll += side
            nod = -0.041 * lean + 0.016 * sin(phase - 0.41)
            yaw = (0.047 if k == 9 else -0.086) * lean
        if k == 7:
            roll = 0.074 * sin(phase)
            flap = 0.13 + 0.11 * sin(phase)
        if k == 6:
            yaw = 0.046 * sin(phase)
            nod = 0.053 * cos(phase)
    if travelling:
        distance, stance, clearance, bob = TROTS.get(k, (1.18, 0.604, 0.111, 0.023))
        if clip == "dash":
            distance *= 1.28
            stance = 0.327 if k == 11 else 0.348
            clearance *= 1.19
            bob = 0.052
        # At the trot both girdles sink into the supporting diagonal
        # and spring up through suspension. A walking cat vaults over
        # each planted limb instead, opposing the rise of hip and rib.
        compression = 2 * (phase - pi * stance)
        hipUp = -0.038 + (bob if cat_walk else -bob) * cos(compression + 0.18)
        chestUp = -0.071 - bob * cos(compression - 0.13)
        side = 0.021 * sin(phase)
        yaw = -0.071 * cos(phase + 0.19)
        roll = -0.034 * sin(phase)
        pitch = 0.053 + 0.027 * sin(compression)
        fwd = 0.045
        if clip == "dash":
            pitch += 0.055
            chestUp -= 0.059
            fwd += 0.065
    elif stride:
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
        power = [1.09, 0.97, 0.86, 1.06, 0.83, 0.984, 1.0, 1.0, 1.14, 1.06, 1.0, 0.94, 1.04][k]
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
        if k == 11:
            # Spring from the hind legs. Keep the paw close until the last beat.
            hipUp -= 0.082 * wind
            chestUp += 0.061 * hit - 0.048 * wind
            pitch -= 0.095 * hit
            liftPaw *= 0.92
            reach -= 0.102 * wind
        if k == 12:
            # Barkleigh leads with her shoulder, sweeping the nose past the paw.
            chestUp -= 0.059 * wind
            fwd += 0.087 * hit
            side -= lead * 0.047 * hit
            pitch += 0.097 * wind - 0.079 * hit
            nod += 0.126 * wind - 0.028 * hit
    # Voice, skill and special clips.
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
    if clip == "offer":
        # Enzo plants the far paw before offering the near one.
        lead = -1
        side = 0.097 * sweep
        fwd = 0.194 * hit - 0.099 * wind
        roll = -0.14 * sweep
        liftPaw = 0.833 * hit
        reach = 0.737 * hit
        swat = 0.153 * hit
        nod = 0.092 * wind - 0.106 * hit
        chestUp = 0.083 * hit
    if clip == "plead":
        # Chin dips first, then the eyes turn up and one ear drops.
        loaf = 0.254 * sweep
        nod = 0.293 * hit - 0.114 * lift
        fwd = 0.116 * hit
        roll = 0.102 * sweep
        chestUp = -0.11 * sweep
        yaw = -0.15 * sweep
        liftPaw = 0.148 * sweep
    if clip == "woof":
        loaf = 0.17 * wind
        fwd = -0.15 * wind + 0.174 * hit
        nod = 0.186 * wind - 0.237 * hit
        pitch = -0.08 * hit
        chestUp = 0.08 * hit
    if clip == "zoomies":
        # Three bounds. The hind feet gather beneath the body before takeoff.
        beat = (t - 0.4) * 0.73 / 0.12 * pi
        bound = (0.5 + 0.5 * cos(beat)) * ramp(0, 0.29, t) * (1 - ramp(0.774, 1, t))
        hipUp = 0.112 * bound - 0.034 * sweep
        chestUp = 0.166 * bound - 0.057 * sweep
        reach = 0.56 * bound
        liftPaw = 0.448 * bound
        both = True
        side = 0.058 * sin(beat * 0.5) * sweep
        pitch = -0.132 * bound + 0.046 * sweep
        nod = 0.095 * sin(beat) * sweep
        fwd = 0.106 * sweep
    if k == 9 and clip in ("guard", "nap"):
        # The stretched-out, chin-up pose from Enzo's blanket photo.
        loaf = (1 if clip == "nap" else 0.89) * scoop
        chestUp = -0.106 * scoop
        hipUp = -0.172 * scoop
        fwd = 0.058 * scoop
        nod = (0.132 if clip == "nap" else -0.108) * scoop
    if clip == "silent":
        fwd = 0.113 * sweep
        nod = -0.119 * hit
        yaw = 0.172 * wind
        chestUp = 0.048 * hit
    if clip == "observe":
        yaw = 0.245 * wind - 0.29 * hit
        nod = 0.18 * wind - 0.204 * hit
        fwd = -0.088 * wind + 0.197 * hit
        roll = 0.122 * sweep
        reach = 0.63 * hit
        liftPaw = 0.524 * hit
    if clip in ("prism", "mirage"):
        roll = 0.287 * sin(phase * 2) * sweep
        yaw = 0.273 * sin(phase)
        pitch = 0.172 * wind - 0.275 * hit
        nod = -0.205 * sweep
        chestUp = 0.093 * abs(bounce)
        hipUp = 0.055 * abs(bounce)
        fwd = 0.191 * hit
    if clip in ("ram", "fort"):
        loaf = 0.881 * sweep
        fwd = -0.133 * wind + (0.29 if clip == "ram" else 0.129) * hit
        nod = 0.209 * wind - 0.152 * hit
        roll = 0.068 * lift
        chestUp = 0.089 * hit
        if clip == "fort":
            hipUp = -0.064 * sweep
            yaw = 0.12 * wind
    if k == 11:
        if clip == "idle":
            # Lean onto the right foreleg and ask for attention with the left.
            ask = ramp(0.09, 0.34, t) * (1 - ramp(0.44, 0.69, t))
            side = 0.064 * ask + 0.017 * sin(phase * 3)
            liftPaw = 0.15 * ask
            reach = 0.064 * ask
            roll = 0.105 * ask - 0.038 * sin(phase)
            nod = -0.073 * ask + 0.036 * cos(phase * 2)
            chestUp = 0.021 * cos(phase * 2 - 0.41)
            hipUp = 0.016 * sin(phase * 3)
        elif stride:
            nod = -0.056 + 0.023 * sin(phase * 2)
        elif clip in ("guard", "nap"):
            chestUp = -0.064 * scoop
            pitch = 0.124 * scoop
            nod = (0.23 if clip == "nap" else -0.105) * scoop
        elif clip in ("cling", "hug"):
            # Settle onto the haunches before reaching up with both paws.
            # Open wide on approach, then draw the forelegs in for the hug.
            embrace = ramp(0.07, 0.4, t)
            if clip == "cling":
                embrace *= 1 - ramp(0.67, 0.99, t)
            plead = embrace * sin((t - 0.4) * pi * 6)
            both = True
            loaf = 0.18 * wind
            chestUp = 0.423 * embrace
            hipUp = -0.091 * embrace
            fwd = -0.244 * embrace
            pitch = -0.715 * embrace
            nod = 0.482 * embrace - 0.072 * plead
            roll = 0.079 * plead
            liftPaw = 1.037 * embrace + 0.04 * plead
            reach = 0.25 * embrace
            swat = (0.202 - 0.238 * ramp(0.34, 0.57, t)) * embrace
        elif clip == "tug":
            # Pin the plush under one paw and pull back with a quick head shake.
            pull = ramp(0.41, 0.6, t) * (1 - ramp(0.66, 0.99, t))
            shake = sin((t - 0.4) * pi * 6) * pull
            fwd = 0.131 * hit - 0.236 * pull
            chestUp = -0.193 * hit + 0.102 * pull
            hipUp = -0.121 * pull
            pitch = 0.212 * hit - 0.193 * pull
            nod = 0.144 * hit - 0.167 * pull
            yaw = -0.186 * wind + 0.399 * shake
            roll = 0.203 * shake
            liftPaw = 0.262 * wind + 0.075 * hit
            reach = 0.428 * hit - 0.247 * pull
        elif clip == "dexter":
            # The paws go forward into the play bow. Land, then spring again.
            # Combat maps first contact to .4 and the next to .4 + .6*.23/.56.
            bow = ramp(0, 0.164, t) * (1 - ramp(0.17, 0.335, t))
            first = ramp(0.19, 0.4, t) * (1 - ramp(0.4, 0.526, t))
            second = ramp(0.526, 0.646, t) * (1 - ramp(0.646, 0.92, t))
            pounce = first + second
            land = ramp(0.4, 0.526, t) * (1 - ramp(0.526, 0.614, t))
            both = True
            fwd = 0.193 * pounce - 0.097 * bow
            chestUp = -0.251 * bow + 0.143 * pounce - 0.126 * land
            hipUp = 0.051 * bow + 0.113 * pounce - 0.08 * land
            pitch = 0.302 * bow - 0.185 * pounce + 0.174 * land
            nod = -0.242 * bow + 0.236 * pounce
            roll = 0.143 * (first - second)
            reach = 0.346 * bow + 0.534 * pounce + 0.203 * land
            liftPaw = 0.493 * pounce
            swat = 0.087 * sweep
        elif clip == "lasers":
            # Brace wide, with the gaze steady through all four pulses.
            brace = ramp(0.02, 0.321, t) * (1 - ramp(0.764, 1, t))
            both = True
            chestUp = -0.119 * brace
            hipUp = -0.092 * brace
            fwd = 0.053 * brace
            reach = 0.164 * brace
            swat = 0.086 * brace
            nod = 0.135 * wind
        elif clip == "biscuit":
            # Scoop under the treat and flick it forward off the muzzle.
            toss = ramp(0.176, 0.4, t) * (1 - ramp(0.435, 0.725, t))
            chestUp = -0.143 * wind + 0.095 * toss
            hipUp = -0.058 * wind
            pitch = 0.174 * wind - 0.17 * toss
            nod = 0.289 * wind - 0.332 * toss + 0.073 * sin(phase * 2) * hit
            liftPaw = 0.357 * hit
            reach = 0.192 * hit
            side = 0.046 * hit
    if k == 12:
        if clip == "idle":
            # Nose down, then track the toy across and look up to ask for it.
            sniff = ramp(0.013, 0.31, t) * (1 - ramp(0.49, 0.813, t))
            chestUp = -0.093 * sniff + 0.013 * sin(phase)
            fwd = 0.064 * sniff
            pitch = 0.107 * sniff
            nod = 0.146 * sniff + 0.024 * sin(phase * 5) * sniff
            yaw = 0.207 * sin(phase) * sniff
            side = 0.038 * sin(phase)
            roll = -0.089 * sin(phase)
        elif stride:
            # Low head carriage and a longer, flatter reach on the approach.
            pitch += 0.074
            nod = 0.086 + 0.037 * cos(phase * 2)
            fwd += 0.046
            chestUp -= 0.026
        elif clip in ("nap", "guard"):
            chestUp -= 0.127 * scoop
            pitch = 0.196 * scoop
            nod = (0.079 if clip == "nap" else -0.113) * scoop
        elif clip == "hug":
            # Rest her chin forward, the way she leans over her rope toy.
            chestUp = -0.156 * a
            pitch = 0.192 * a
            nod = -0.094 * a
            fwd = 0.063 * a
            liftPaw = 0.411 * a
            reach = 0.541 * a
            swat = 0.064 * a
        elif clip == "yap":
            # A quick double bark. The second impulse follows the first by .15 s.
            second = 0.4 + 0.6 * 0.15 / (0.57 - 0.102)
            bark = ramp(0.124, 0.4, t) * (1 - ramp(0.4, 0.507, t))
            bark += ramp(0.507, second, t) * (1 - ramp(second, 0.814, t))
            chestUp = 0.089 * bark - 0.062 * wind
            hipUp = -0.079 * sweep
            pitch = -0.084 * bark
            nod = 0.13 * wind - 0.239 * bark
            fwd = 0.162 * bark - 0.069 * wind
            roll = 0.07 * lift
            both = True
            swat = 0.079 * sweep
            reach = 0.145 * sweep
        elif clip == "chew":
            # Brace over the bone, give two little bites, then pitch it ahead.
            bite = wind * sin(4 * pi * min(1, t / 0.31))
            pitch = 0.203 * wind - 0.078 * hit
            chestUp = -0.189 * wind + 0.038 * hit
            roll = 0.14 * wind - 0.086 * hit
            nod = 0.097 * wind + 0.131 * bite - 0.113 * hit
            fwd = 0.077 * wind + 0.186 * hit
            both = True
            reach = 0.301 * sweep
            swat = -0.06 * wind
        elif clip == "squirrel":
            # Wind the shoulders to one side and whip the plush across the body.
            throw = ramp(0.196, 0.4, t) * (1 - ramp(0.496, 0.84, t))
            yaw = -0.361 * wind + 0.322 * throw
            side = -0.114 * wind + 0.087 * throw
            roll = 0.192 * wind - 0.172 * throw
            nod = 0.171 * wind - 0.223 * throw
            pitch = 0.147 * wind - 0.14 * throw
            fwd = -0.104 * wind + 0.153 * throw
            chestUp = -0.176 * wind + 0.091 * throw
            hipUp = -0.113 * wind
            liftPaw = 0.391 * throw
            swat = 0.062 * throw
            reach = 0.383 * throw
        elif clip == "fetch":
            # A straight, fast head flick followed by a low, watchful stance.
            flick = ramp(0.201, 0.4, t) * (1 - ramp(0.42, 0.65, t))
            watch = ramp(0.413, 0.64, t) * (1 - ramp(0.76, 1, t))
            chestUp = -0.207 * wind + 0.068 * flick - 0.132 * watch
            hipUp = -0.107 * wind
            pitch = 0.211 * wind - 0.122 * flick + 0.096 * watch
            nod = 0.178 * wind - 0.188 * flick - 0.142 * watch
            fwd = 0.117 * sweep
            both = True
            reach = 0.317 * sweep
            liftPaw = 0.174 * flick
        elif clip == "stampede":
            # Four calls at .13 s intervals. Alternate leading paws on each one.
            call = (t - 0.4) / (0.6 * 0.13 / (0.98 - 0.22))
            calling = ramp(-1.41, -0.16, call) * (1 - ramp(3.13, 4.23, call))
            beat = calling * (0.5 + 0.5 * cos(2 * pi * call))
            lean = calling * cos(pi * call)
            chestUp = -0.182 * wind + 0.138 * calling + 0.052 * beat
            hipUp = -0.096 * sweep
            pitch = 0.147 * wind - 0.193 * calling
            nod = -0.083 * wind - 0.143 * beat
            fwd = -0.127 * wind + 0.069 * calling
            roll = 0.109 * lean
            side = 0.049 * lean
            both = True
            reach = 0.206 * sweep
            liftPaw = 0.379 * calling
    if flip:
        # Rotate around the abdomen, with an actual takeoff, a shorter radius
        # through the inversion, then an open landing on her hind paws.
        travel = t if clip != "rebound" else min(t / 0.66, 1.0)
        tuck_air = ramp(0.068, 0.301, travel) * (1.0 - ramp(0.666, 0.919, travel))
        roll_air = (1 if clip != "backflip" else -1) * 2 * pi * ramp(0.053, 0.938, travel)
        pitch = 0.273 * tuck_air
        roll = 0.041 * lift
        nod = 0.26 * tuck_air
        chestUp = -0.067 * tuck_air
        hipUp = 0.073 * tuck_air
        fwd = 0.039 * tuck_air
    if sit:
        loaf = 0.0
    compressed = loaf * (
        0.152 if hip else 0.12 if pen else 0.211 if em else min(0.435, H - body.radius - 0.07)
    )
    rear = V((-side * 0.59, hipUp - compressed * 0.91, fwd * 0.36))
    fore = V((side, chestUp - compressed, fwd))
    tilt = euler(pitch, yaw, roll)
    out = {}

    def setbone(name, point, q=None):
        # Blender stores the pose as a change from each bone's rest position.
        out[name] = (point - op[name], q or Quaternion())

    def onrib(point):
        return op["rib"] + fore + tilt @ (point - op["rib"])

    if em:
        setbone("somersault", op["somersault"], euler(roll_air))
    if sit:
        # The slope of his spine and the two long forelegs give Winstony
        # his distinctive side view. The rear paws stay alongside the haunch.
        look_fwd = fwd * 0.56
        h = chestUp * 0.245
        rear = V((0, 0.278, -0.509)) - op["pelvis"]
        fore = V((0, 1.031 + h, 0.162 + look_fwd * 0.36)) - op["rib"]
        tilt = euler(-0.485 + pitch * 0.28, yaw, roll)
        setbone("pelvis", op["pelvis"] + rear, euler(-0.647))
        setbone("lumbar", V((0, 0.646, -0.229)), euler(-0.791))
        setbone("rib", op["rib"] + fore, tilt)
        lift_head = -0.109 * t if clip == "guard" else 0.0
        head = V((0, 1.381 + h + lift_head, 0.361 + look_fwd))
        setbone("nape", head, euler(nod + pitch + 0.077, yaw * 0.38, roll))
    else:
        if travelling:
            rear.z += 0.017 * sin(compression + 0.21)
            fore.z -= 0.014 * sin(compression)
        elif stride and not em and not pen:
            # Fore and hind girdles yaw oppositely. The shorter reach under the
            # planted shoulder keeps the scapula moving rather than the neck.
            rear += V((0.028 * sin(phase + 0.85), -0.039, 0.042 * sin(phase * 2)))
            fore += V((-0.029 * sin(phase), -0.028, -0.021 * sin(phase * 2)))
        setbone("pelvis", op["pelvis"] + rear, euler(pitch * 0.22, -yaw * 0.56, -roll * 0.35))
        setbone(
            "lumbar", op["lumbar"] + rear.lerp(fore, 0.55), euler(pitch * 0.56, yaw * 0.19, roll * 0.46)
        )
        setbone("rib", op["rib"] + fore, tilt)
        stabilize = V((0, -chestUp * 0.64 - 0.032, 0.045)) if stride and not pen else V()
        setbone(
            "nape",
            onrib(op["nape"]) + V((0, -0.079 * loaf, 0.075 * loaf)) + stabilize,
            tilt
            @ euler(nod - 0.51 * pitch if stride else nod, -0.51 * yaw, -0.66 * roll if stride else 0),
        )
    for front, s, a, e, w in body.chains:
        A, E, W = op[a], op[e], op[w]
        S = onrib(A) if front else A + rear
        target = W.copy()
        arc = 0.0
        strideLift = 0.0
        if travelling:
            # As the shoulders take more of the weight, allow a slightly
            # earlier push-off at the rear. Match the game's side-on travel
            # at the 1.076 radian three-quarter body angle.
            step, arc, curl, extend = footfall(
                t, s, front, cat_walk, stance if front else stance - 0.024
            )
            target.z += step * distance / sin(1.076)
            if front:
                # Follow the forward lean into a dash. This also leaves
                # room for the gathered hind paw under short-backed dogs.
                target.z += fwd * 0.68
            target.y += arc * clearance * (1 if front else 1.07)
            target.x -= s * arc * (0.025 if dog else 0.012)
            # Swing the shoulder blade forward as the forearm unfolds.
            # Toes trail the rising wrist, then straighten ahead of contact.
            S.z += step * distance * (0.345 if front else 0.183)
            S.y += 0.023 * arc - 0.022
            strideLift = -0.74 * curl + 0.43 * extend if front else 0.79 * curl
        elif stride:
            # Leave the two-legged shuffle and special attack beats intact.
            delay = pi if pen or em or dog else pi * 0.537
            angle = phase + (0 if s < 0 else pi) - (delay if front else 0)
            if pen or em:
                angle += 0.4
            part = (angle / (2 * pi)) % 1
            support = 0.435 if clip == "dash" else 0.51 if dog or em else 0.57
            flight = 1.0 - support
            arc = sin(pi * min(1.0, part / flight))
            strideLift = arc
            # Smoothly decelerate the free paw into contact.
            rollBack = (
                1.0 - 2.0 * (part - flight) / support if part >= flight else -cos(pi * part / flight)
            )
            span = 0.207 if em else 0.184 if pen else 0.354 if dog else 0.367
            target.z += rollBack * stride * span
            target.y += arc * (0.105 if hip or pen else 0.139 if front else 0.153)
            target.x -= s * arc * (0.036 if dog else 0.013)
            S.z += (0.105 if front else 0.074) * rollBack
            S.y += 0.029 * arc - 0.022
        rot = 0.289 * curl - 0.094 * extend if travelling else -arc * 0.35
        if front:
            swipe = both or s == lead
            amount = liftPaw if swipe else 0
            if clip == "flurry":
                swipe = True
                amount = liftPaw * (0.33 + 0.67 * (0.5 + 0.5 * cos((t - 0.32) * 14) * s))
            if k == 12 and clip == "stampede":
                amount *= 0.5 - 0.5 * s * cos(pi * call)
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
        if k in (9, 11, 12) and clip in ("guard", "nap"):
            target = W + V((s * (0.068 if front else 0.157), 0, 0.59 if front else -0.36)) * scoop
            rot = 0.03 * scoop
        if k == 11:
            if clip == "dexter" and not front:
                target.y += 0.187 * pounce
                target.z -= 0.146 * pounce
                rot -= 0.274 * pounce
            elif clip == "lasers" and not front:
                target.x += s * 0.044 * brace
                target.z -= 0.064 * brace
        if clip == "zoomies" and not front:
            target.z += sweep * (0.19 - 0.448 * bound)
            target.y += 0.193 * bound
        if flip:
            target.y += 0.253 * tuck_air
            target.z += 0.189 * tuck_air
            target.x -= s * 0.071 * tuck_air
            rot += 0.783 * tuck_air
        # A separate wrist/hock control lets a foot leave toe-last and
        # straighten for landing without rotating the whole shin.
        ankle = body.ankles.get(w)
        H0 = op[ankle] if ankle else W
        if ankle:
            swing_angle = (-0.464 if front else -0.41) * strideLift
            swing_angle += -0.46 * liftPaw if front and swipe else 0.391 * loaf
            if front:
                swing_angle += 0.766 * loaf
            if k in (9, 11, 12) and clip in ("guard", "nap"):
                swing_angle = (-0.981 if front else 0.49) * scoop
            hinged = target + euler(swing_angle) @ (H0 - W)
        else:
            hinged = target
        length1 = (E - A).length
        length2 = (H0 - E).length
        pole = V((s * (0.074 - 0.201 * loaf if front else 0.183), 0, -1 if front else 1))
        bend, sole = solve(S, hinged, pole, length1, length2)
        if sit:
            if front:
                S = V((s * 0.143, 1.123 + h, 0.253 + look_fwd * 0.3))
                bend = V((s * 0.126, 0.669 + h * 0.4, 0.263 + look_fwd * 0.15))
                sole = V((s * 0.099, 0.192, 0.316))
                target = V((s * 0.095, W.y, 0.364))
            else:
                # Fold each hock under the knee and keep all four pads on the floor.
                S = V((s * 0.145, 0.287, -0.620))
                bend = V((s * 0.181, 0.456, -0.072))
                sole = V((s * 0.172, 0.044, -0.327))
                target = V((s * 0.175, 0.060, -0.098))
        elif not ankle:
            target = sole
        elif not stride and (front and amount > 0.1 or flip or clip == "jump"):
            target += sole - hinged
        else:
            # Preserve footfall position; the slight excess travel at a fully
            # extended reach comes from a mobile shoulder or hip.
            S += (hinged - sole) * 0.74
            bend += (hinged - sole) * 0.86
            sole = hinged
        setbone(a, S, (E - A).rotation_difference(bend - S))
        setbone(e, bend, (H0 - E).rotation_difference(sole - bend))
        if ankle:
            setbone(ankle, sole, (W - H0).rotation_difference(target - sole))
        setbone(w, target, euler(rot, swat * s if front else 0, 0))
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
        if k == 9:
            # A feathered retriever tail follows the pelvis while trotting.
            # Save the quicker, broad sweep for his standing greeting.
            wag = 0.288 * sin(phase - 1.24 * u) if travelling else (
                0.802 * sin(phase * 2 - 0.83 * u) * (1 if looping else sweep)
            )
            q = euler(
                0.136 * sin(phase - u) * u + 0.157 * hit, wag * (0.53 + 0.47 * u), 0.04 * sin(phase)
            )
        if k == 11:
            # A fast wag travels from root to tip, slowing as Rumi settles.
            energy = 0.52 if travelling else 1
            if not looping:
                energy = 0.19 * sweep if clip in ("nap", "lasers") else sweep
            wag = sin(phase * (3 if clip == "idle" else 2 if not stride else 1) - 1.16 * u)
            q = euler(
                (0.32 + 0.116 * sin(phase * 2 - u)) * energy,
                (0.546 + 0.465 * u) * wag * energy,
                -0.137 * wag * energy,
            )
        if k == 12:
            # Keep the tail's natural upward hook when she's alert. The tip
            # follows the croup, trailing low as she stretches into a run.
            wag = sin(phase * (2 if clip in ("idle", "hug") else 1) - 1.49 * u)
            wag *= 0.367 if travelling else 0.65 if looping else 0.88 * sweep
            carry = -0.283 * stride - 0.861 * loaf + 0.094 * hit
            q = euler(carry, wag * (0.57 + 0.43 * u), -0.308 * wag * u)
        if fold > 0:
            q = euler(0, fold * u * 1.87, 0) @ q
        if sit:
            # Descend behind the seat, then turn the tail tip across the floor.
            v = V(
                (
                    -0.502 * u * u + 0.074 * u * sin(phase),
                    0.058 + 0.163 * (1 - u) ** 8 + 0.052 * u**5 * (1 + lift),
                    -0.626 - 1.01 * u + 0.449 * u**3,
                )
            )
            if i:
                q = (op[name] - op[body.tail[i - 1]]).rotation_difference(v - anchor)
            anchor = v
        else:
            anchor = op[name] + rear if not i else anchor + q @ (op[name] - op[body.tail[i - 1]])
        setbone(name, anchor, q)
    return out


traits = [
    ["peek", "echo", "honk", "loud", "nova", "observe", "silent"],
    ["skip", "spring", "blitz", "rebound", "flip", "backflip", "prism", "mirage"],
    ["tilt", "rewind", "stun", "question"],
    ["curl", "wow", "leap", "orbit"],
    ["glare", "vacuum", "counter", "refuse"],
    ["snap", "bubble", "pop", "chorus"],
    ["chomp", "skid", "rush", "quake"],
    ["flap", "slide", "slam", "avalanche"],
    ["bonk", "tank", "meow", "roar", "ram", "fort"],
    ["offer", "plead", "woof", "zoomies"],
    ["groove", "shuffle", "dance", "disco"],
    ["cling", "tug", "dexter", "lasers", "biscuit"],
    ["squirrel", "yap", "chew", "fetch", "stampede"],
    ["scrabble", "roll", "houdini", "tunnel", "gravel"],
    ["knuckle", "shoulder", "drum", "tremor", "melon"],
    ["perch", "blanket", "plush", "parade", "fruit"],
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
        frames = (
            36
            if clip in ("idle", "dexter", "stampede")
            else 28
            if clip
            in (
                "stride",
                "dash",
                "flip",
                "backflip",
                "rebound",
                "zoomies",
                "plead",
                "mirage",
                "prism",
                "groove",
                "shuffle",
                "dance",
                "disco",
                "cling",
                "tug",
                "lasers",
                "biscuit",
                "squirrel",
                "yap",
                "chew",
                "fetch",
            )
            else 14
        )
        if body.k in SPECIES and clip in traits[body.k]:
            frames = 48 if clip == "drum" else 28
        # rigPlayer in src/world.js samples this single action at
        # (start + phase * frames) / 24 seconds. Key both endpoints so
        # phase 1 still belongs to this clip when the next pose differs.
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
