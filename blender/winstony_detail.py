"""Winstony's white and ginger coat, wedge-shaped muzzle and broad, cupped ears."""

from math import cos, exp, sin
import numpy as np
from mathutils import Vector
from anatomy import ramp, rgb, sat


def coat(points):
    """Paint in the standing pose so patches move with the skin as he sits."""
    x, y, z = points.T
    edge = 0.015 * np.sin(53 * z + 15 * x) + 0.013 * np.sin(37 * y + 26 * z)
    # Break up the white with soft apricot over his shoulders and haunches.
    shoulder = ((z - 0.25) / 0.27) ** 2 + ((y - 1.32 - x * 0.63) / 0.205) ** 2
    hip = ((z + 0.54) / 0.32) ** 2 + ((y - 1.31 + 0.51 * x) / 0.26) ** 2
    patch = ramp(1.12, 0.75, np.minimum(shoulder, hip) + edge * 7)
    # The fine tail curves upward behind the pelvis in rest coordinates.
    tail = ramp(-0.78, -0.92, z + edge)
    rings = np.sin(34 * (z + 0.44 * y) + np.sin(18 * y + 7 * x))
    ginger = rgb("e7a665") + (rgb("fbd19c") - rgb("e7a665")) * (0.5 + 0.33 * rings[:, None])
    spots = np.maximum(0.86 * patch, tail)
    color = rgb("f6f1eb") + (ginger - rgb("f6f1eb")) * spots[:, None]
    shade = (0.76 + 0.24 * ramp(0.04, 0.47, y)) * (0.984 + 0.58 * edge)
    return sat(color * shade[:, None])


def pinna_point(a, b, side, cx, cy, unit, y, z):
    """Cross sections from the temple to the tip, in the 627 px portrait."""
    # Guide both rims separately. A symmetric cone would sample the black
    # background below his ears when they rotate toward the camera.
    t = 1 - (1 - b) ** 0.69
    root = (1 - t) ** 3
    arch = 3 * t * (1 - t) ** 2
    rim = 3 * t**2 * (1 - t)
    tip = t**3
    # Continue into the temple so the root stays hidden during ear flicks.
    # The two Bezier curves share a tangent at the rounded tip.
    inner = (
        249 * root + 155 * arch + 49 * rim + 23 * tip,
        158 * root + 118 * arch + 40 * rim + 67 * tip,
    )
    outer = (
        216 * root + 89 * arch - 3 * rim + 23 * tip,
        285 * root + 270 * arch + 94 * rim + 67 * tip,
    )
    s = side * sin(a)
    weight = 0.5 + 0.5 * s
    u = inner[0] + (outer[0] - inner[0]) * weight
    h = inner[1] + (outer[1] - inner[1]) * weight
    # The shell thins towards the tip, curling forward along its outer lip.
    facing = cos(a)
    width = (1 - t) ** 0.72
    bowl = 0.074 * facing - 0.087 * max(0, facing) ** 4
    fold = 0.021 * exp(-((s - 0.75) / 0.19) ** 2) * max(0, facing)
    depth = 0.047 - 0.09 * t + width * (bowl + fold - 0.043 * s)
    x = (u if side < 0 else 627 - u) - cx
    return Vector((x * unit * 1.10, y + (cy - h - 12) * unit, z + depth))


def refine_head(ring, mapface, head, cx, cy, unit, y, z):
    """Shape the jaw in 3D and invert the silhouette changes for UV sampling."""

    def width(h):
        return 1.04 + 0.16 * exp(-((h - 394) / 83) ** 2)

    def sculpt(a, b):
        p = ring(a, b)
        h = cy - (p.y - y) / unit
        u = cx + p.x / unit
        front = max(0, cos(a))
        # His chin comes forward with the jaw, rounding the profile underneath
        # the pink nose. Lift the whisker pads to meet it on both sides.
        jaw = max(0, (h - 267) / 197)
        p.z += 0.107 * jaw**2 * (1 - 0.92 * front**2)
        p.z -= 0.043 * exp(-((h - 348) / 83) ** 2) * front**3
        for sign in (-1, 1):
            pad = ((u - 338 - sign * 46) / 42) ** 2 + ((h - 398) / 47) ** 2
            p.z += 0.028 * exp(-pad) * front
        p.z += (z + 0.182 - p.z) * jaw**13
        p.x *= width(h)
        p.y = y + (cy - h) * unit * 0.87
        return p

    def portrait(joint, p):
        q = p.copy()
        if joint == head:
            q.y = y + (p.y - y) / 0.87
            q.x /= width(cy - (q.y - y) / unit)
            # Wrap crown hairs behind the ears instead of projecting another
            # pair of eyes through the skull when he turns away.
            rear = min(1, max(0, (z - p.z) / 0.104))
            q.y += (y + 139 * unit - q.y) * rear
            q.x *= 1 - 0.28 * rear
        else:
            q.x /= 1.10
            q.y += 12 * unit
        return mapface(joint, q)

    return sculpt, portrait
