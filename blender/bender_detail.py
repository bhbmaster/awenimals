"""Bender's stocky silhouette and short, dark fringe over a white face."""

from math import cos, exp, tanh

import numpy as np

from anatomy import ramp, rgb, sat


def barrel(b):
    # Keep the pelvis, shoulder and paw targets of the shared cat gait.
    # Split the extra volume between bones so the back can still flex.
    h, length = b.H, b.length
    b.muscle("pelvis", (0, h - 0.027, -0.72 * length), (0.307, 0.308, 0.361), -0.1)
    b.muscle("lumbar", (0, h - 0.058, -0.12 * length), (0.354, 0.374, 0.523), 0.036)
    b.muscle("rib", (0, h - 0.029, 0.453 * length), (0.325, 0.336, 0.445), 0.109)


def coat(points):
    # The white coat wraps around the hips. A narrow dark root gives way
    # to the black tail, including its hook over the top of the rump.
    x, y, z = points.T
    mottling = np.sin(x * 27 + z * 8) * np.sin(y * 35 + x * 15)
    border = z + 0.012 * mottling + 0.008 * np.sin(x * 46 + y * 23)
    tail = ramp(-0.731, -0.835, border) * ramp(0.65, 0.823, y)
    tail = np.maximum(tail, ramp(1.079, 1.14, y) * ramp(-0.38, -0.57, z))
    ivory = rgb("f8f4ed") + (rgb("e6dcd3") - rgb("f8f4ed")) * ramp(0.66, 0.27, y)[:, None]
    pigment = ivory + (rgb("29252a") - ivory) * tail[:, None]
    shade = (0.68 + 0.32 * ramp(0.03, 0.57, y)) * (0.98 + 0.037 * mottling)
    return sat(pigment * shade[:, None])


def refine_head(ring, mapface, head, cx, cy, unit, Y, Z):
    """Sculpt in roster pixels, retaining the eyelid and lip landmarks."""

    def skull(a, b):
        point = ring(a, b)
        x = point.x / unit
        h = cy - (point.y - Y) / unit
        front = min(1.0, max(0.0, 2.1 * cos(a)))
        # Carry the lower jaw forward under the nose. Without support at
        # the chin the mouth folds under the chest during the head turn.
        chin = exp(-((x / 127) ** 2) - ((h - 484) / 94) ** 2)
        cheek = exp(-(((abs(x) - 115) / 85) ** 2) - ((h - 392) / 84) ** 2)
        forehead = exp(-((x / 168) ** 2) - ((h - 213) / 84) ** 2)
        bridge = exp(-((x / 40) ** 2) - ((h - 288) / 47) ** 2)
        iris = exp(-(((abs(x) - 94) / 36) ** 2) - ((h - 284) / 34) ** 2)
        point.z += front * (0.072 * chin + 0.045 * cheek + 0.037 * forehead)
        point.z += front * (0.018 * iris - 0.015 * bridge)
        # At the crown and chin all longitudes meet at one vertex. Taper
        # the sculpt there so the rear and front cannot pull apart.
        cap = min(1.0, b * 24, (1 - b) * 24)
        point.z = Z + (point.z - Z) * cap + 0.063 * (1 - b) ** 3
        return point

    def project(o, point):
        # Map the original portrait before easing the ear bases into the
        # skull. The same pivots still turn the ears independently.
        atlas = point.copy()
        x = point.x / unit
        h = cy - (point.y - Y) / unit
        if o != head:
            anchor = min(1.0, max(0.0, (h - 123) / 113))
            # Stay just inside the illuminated rim of the portrait.
            atlas.x *= 0.985 - 0.066 * anchor
            color = mapface(o, atlas)
            point.x *= 0.977 - 0.19 * anchor
            point.y -= 0.005 + 0.039 * anchor
            point.z -= 0.03 * anchor
            return color
        if point.z < Z:
            # Sample nape hair around the crown and cheek edges. Projecting
            # straight through a skull would leave eyes on the back.
            t = min(1.0, (Z - point.z) / 0.101)
            row = 149 + 0.133 * (h - 135)
            atlas.y += (h - row) * t * unit
            atlas.x *= 1.0 - 0.57 * max(0.0, 2 * t - 1)
        else:
            # Widen the dark pupils under the lids without moving the
            # blinks. The broad green-gold rim remains visible at a distance.
            dx = x + cx - (220 if x < 0 else 407)
            dy = h - (282 if x < 0 else 286)
            pupil = exp(-((dx / 30) ** 2 + (dy / 34) ** 2))
            atlas.x -= dx * 0.75 * pupil * unit
            atlas.y += dy * 0.45 * pupil * unit
            # Bender's little black fringe dips slightly off-centre.
            atlas.y += 0.035 * exp(-(((x - 3) / 34) ** 2) - ((h - 178) / 40) ** 2)
        color = mapface(o, atlas)
        # The reference portrait catches him mid-meow. Bring the resting
        # lips together, then let the existing animated jaw separate them.
        lip = exp(-(((x - 4) / 74) ** 2) - ((h - 449) / 81) ** 2)
        front = min(1.0, max(0.0, (point.z - Z) / 0.185))
        point.y += front * 0.024 * tanh((h - 449) / 23) * lip
        point.y += 0.012
        point.x *= 1.035
        return color

    return skull, project
