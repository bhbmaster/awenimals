"""Species-specific rib cage, shoulder, leg and spine landmarks in Y-up space."""

from mathutils import Vector as V
from importlib import import_module

# Width of half the rib cage, hip height, trunk half-length, head Y and Z.
# The cat's withers sit just below the hips when walking. Orientals have a
# lighter build, long straight legs and a fine whip-like tail.
PROFILES = [
    (0.201, 1.136, 0.672, 1.535, 0.841),
    (0.203, 0.689, 0.140, 1.200, 0.216),
    (0.277, 0.813, 0.623, 1.159, 0.762),
    (0.271, 0.952, 0.570, 1.372, 0.801),
    (0.319, 0.692, 0.552, 1.064, 0.673),
    (0.254, 0.847, 0.607, 1.189, 0.735),
    (0.445, 0.708, 0.569, 1.013, 0.714),
    (0.489, 0.742, 0.180, 1.414, 0.128),
    (0.326, 0.851, 0.694, 1.219, 0.817),
    (0.302, 1.008, 0.633, 1.428, 0.885),
    (0.317, 0.61, 0.24, 1.618, 0.165),
    (0.220, 0.848, 0.500, 1.239, 0.683),
    (0.243, 1.021, 0.610, 1.407, 0.828),
    (0.304, 0.676, 0.654, 0.804, 0.839),
    (0.416, 1.29, 0.573, 1.505, 0.65),
    (0.235, 0.655, 0.265, 1.27, 0.269),
]
PAW = [
    0.054, 0.046, 0.068, 0.068, 0.073, 0.063, 0.139, 0.083,
    0.073, 0.079, 0.072, 0.060, 0.067, 0.084, 0.115, 0.056,
]

# Independent species supply the muscle volumes, coat and pose sampler.
SPECIES = {13: "badger", 14: "silverback", 15: "punch"}


def species(k):
    return import_module(SPECIES[k])


def dog_trunk(b):
    # Dog-specific landmarks keep the sternum close to elbow height. Separate
    # the chest depth from the width, so a leaner dog still has a deep breast.
    # The Shiba's egg-shaped rib cage tapers more quickly than the retriever's.
    # The last two values are the underside of the brisket and the loin.
    chest, waist, brisket, tuck = {
        3: (0.269, 0.194, 0.635, 0.790),    # Kabosu
        9: (0.301, 0.233, 0.645, 0.768),    # Enzo
        11: (0.213, 0.152, 0.518, 0.662),  # Rumi, before fleece
        12: (0.240, 0.171, 0.641, 0.836),  # Barkleigh
    }[b.k]
    H, L, B = b.H, b.length, b.radius
    back = H + B * 1.01

    # A short flat loin slopes into the croup. Ellipsoids overlap along the
    # spine, but leave a hollow directly in front of the stifle.
    b.muscle("pelvis", (0, H - 0.014, -0.86 * L), (0.865 * B, 0.942 * B, 0.497 * L), -0.129)
    b.muscle("lumbar", (0, back - waist, -0.29 * L), (waist, waist, 0.89 * L), 0.043)
    b.muscle("lumbar", (0, (back + tuck) / 2, -0.056 * L),
             (waist * 1.055, (back - tuck) / 2, 0.82 * L), 0.179)
    depth = (back - brisket) / 2
    b.muscle("rib", (0, back - depth + 0.018, 0.421 * L),
             (chest, depth * 0.934, 0.839 * L), 0.139)
    b.muscle("rib", (0, back - depth, 0.767 * L),
             (0.808 * chest, depth, 0.464 * L), 0.214)
    b.muscle("rib", (0, brisket + 0.615 * depth, 0.876 * L),
             (0.593 * chest, depth * 0.599, 0.349 * L), 0.272)

    # Run the nape from the shoulder up behind the skull. Give the throat a
    # separate taper, leaving clearance under the jaw in a three-quarter view.
    ruff = {3: 0.190, 9: 0.201, 11: 0.145, 12: 0.171}[b.k]
    b.bridge("rib", (0, H + 0.097, 0.35 * L), b.neck + V((0, 0.095, -0.094)),
             ruff, 0.939, 0.770)
    b.bridge("nape", (0, H + 0.031, 0.718 * L), b.neck + V((0, 0.122, -0.019)),
             ruff, 1.016, 0.752)
    b.bridge("nape", (0, H - 0.053, 0.976 * L), b.neck + V((0, 0.027, 0.043)),
             ruff * 0.776, 1.013)
    if b.k in (9, 11):
        # Extra feathering along Enzo's brisket and the top of Rumi's bib.
        b.bridge("rib", (0, brisket + depth * 0.41, 0.910 * L),
                 b.neck + V((0, -0.038, -0.082)), B * 0.636, 0.932, 0.631)
    for sign, label in ((-1, "L"), (1, "R")):
        scap = (sign * B * 0.509, H + 0.794 * B, L * 0.385)
        shoulder = (sign * B * 0.668, H - 0.043, L * 0.883)
        b.bridge("arm" + label, scap, shoulder, 0.432 * B, 0.728, 0.816)


def trunk(b):
    k, B, H, L = b.k, b.radius, b.H, b.length
    if b.dog:
        return dog_trunk(b)
    # Keep the top line of the spine continuous, with a narrower loin behind
    # the floating ribs, a sternum below the shoulder and a supple throat.
    hip = b.origin["pelvis"]
    fore = b.origin["rib"]
    withers = fore.y
    tuck = 0.045 if k in (0, 5) else 0.012
    b.muscle("pelvis", hip + V((0, 0.009, -0.018)), (0.91 * B, 1.018 * B, 0.505 * L), -0.074)
    b.muscle("lumbar", (0, H + 0.046, -0.248 * L), (0.817 * B, 0.828 * B, 0.861 * L), 0.072)
    b.muscle("lumbar", (0, H - 0.024 + tuck, -0.088 * L), (0.89 * B, 0.965 * B, 0.922 * L), 0.137)
    b.muscle("rib", (0, withers + 0.011, L * 0.35), (0.986 * B, 1.14 * B, 0.717 * L), 0.052)
    b.muscle("rib", (0, withers + 0.039, L * 0.674), (0.83 * B, 1.043 * B, 0.526 * L), 0.264)
    b.muscle("rib", (0, withers - 0.109, L * 0.766), (0.62 * B, 0.857 * B, 0.31 * L), 0.13)
    b.bridge(
        "rib", (0, withers + 0.103, L * 0.255), b.neck + V((0, 0.145, -0.085)), 0.725 * B, 0.95, 0.867
    )
    b.bridge(
        "nape", (0, withers + 0.055, L * 0.793), b.neck + V((0, 0.164, 0.012)), 0.681 * B, 1.047, 0.78
    )
    b.bridge("nape", (0, withers + 0.04, L * 0.923), b.neck + V((0, 0.046, 0.13)), 0.56 * B, 1.039)
    # Two moving shoulder blades slide backward over the outer ribs.
    for sign, label in ((-1, "L"), (1, "R")):
        scap = (sign * B * 0.577, withers + 0.79 * B, L * 0.437)
        shoulder = (sign * B * 0.668, withers - 0.034, L * 0.83)
        b.bridge("arm" + label, scap, shoulder, 0.432 * B, 0.72, 0.8)
    if k == 2:
        from bender_detail import barrel
        barrel(b)


def limb(b, front, sign, label):
    B, H, L, R = b.radius, b.H, b.length, PAW[b.k]
    hip = b.origin["pelvis"]
    rib = b.origin["rib"]
    if b.emmy:
        a = V((sign * 0.119, 0.524, -0.102))
        e = V((sign * 0.13, 0.367, 0.061))
        h = V((sign * 0.124, 0.166, -0.068))
        p = V((sign * 0.125, 0.081, 0.012))
    elif b.dog and front:
        # The elbow sits behind the shoulder and above a nearly vertical
        # radius. Short sloping pasterns place the pads ahead of the carpus.
        x = sign * B * (0.713 if b.k == 12 else 0.677)
        a = V((x, H + 0.036, L * 0.893))
        e = V((x * 1.030, H * 0.643, L * 0.690))
        h = V((x * 0.964, H * 0.202, L * 0.732))
        p = V((x * 0.966, R * 1.204, L * 0.822))
    elif b.dog:
        # Keep a pronounced bend at the stifle. The hock stands just
        # behind the paw, including when the rear haunch flexes.
        x = sign * B * 0.668
        a = V((x, H + 0.048, -L * 0.858))
        e = V((x * 1.092, H * 0.571, -L * 0.518))
        h = V((x * 0.974, H * 0.298, -L * 1.162))
        p = V((x * 0.976, R * 1.241, -L * 1.103))
    elif front:
        x = sign * B * 0.679
        a = V((x, rib.y + 0.062, L * 0.783))
        e = V((x * 1.056, rib.y * 0.613, L * 0.604))
        h = V((x * 0.96, 0.192 if b.k != 0 else 0.221, L * 0.737))
        p = V((x * 0.959, 0.089, L * 0.811))
    else:
        x = sign * B * 0.694
        a = V((x, hip.y + 0.084, -L * 0.872))
        e = V((x * 1.025, H * 0.554, -L * 0.554))
        h = V((x * 0.956, H * 0.291, -L * 1.101))
        p = V((x * 0.935, 0.094, -L * 0.982))
    arm = b.bone(("arm" if front else "foot") + label, a)
    mid = b.bone(("elbow" if front else "shin") + label, e)
    end = b.bone(("paw" if front else "toe") + label, p)
    flex = b.bone(("wrist" if front else "hock") + label, h)
    # actions.py uses the joint spacing here to solve each stride. Keeping
    # the wrist or hock separate lets the paw roll over its toes at lift-off.
    b.chains.append((front, sign, arm, mid, end))
    b.ankles[end] = flex
    upper = 1.57 if front else 1.948
    if b.dog or b.emmy:
        # Hindquarters are broad at the pelvis and thin below the knee.
        # Only the proximal half of the leg carries most of the bulk.
        upper = 1.472 if front else 1.713
    b.bridge(arm, a + V((0, 0.049, -0.012)), e, R * upper, 0.895, 0.865)
    if front:
        b.muscle(arm, a + V((0, -0.088, 0.036)), (R * 1.47, R * 2.38, R * 1.478), 0.218)
        b.bridge(mid, e + V((0, 0.034, 0)), h, R * 0.94, 0.937, 1.05)
        b.bridge(mid, e, e.lerp(h, 0.55), R * 1.058, 0.932)
        b.muscle(flex, h, (0.849 * R, 1.18 * R, 0.921 * R))
    else:
        # The haunch is broad at the top and narrows above the hock. The
        # gaskin and metatarsal each rotate about their own joint.
        if b.dog or b.emmy:
            b.muscle(arm, a.lerp(e, 0.342), (R * 1.661, R * 3.41, R * 2.312), -0.334)
        elif b.k == 0:
            b.muscle(arm, a.lerp(e, 0.399), (R * 2.236, R * 4.08, R * 2.739), -0.386)
        else:
            b.muscle(arm, a.lerp(e, 0.36), (R * 1.972, R * 3.224, R * 2.409), -0.318)
        b.bridge(arm, a + V((0, -0.033, -R * 1.399)), e, R * 1.338, 0.923)
        b.bridge(mid, e, h, R * 1.074, 0.878, 1.02)
        b.bridge(mid, e + V((0, 0.063, 0)), e.lerp(h, 0.71), R * 1.199, 0.871)
        b.muscle(flex, h, (R * 0.834, R * 1.024, R * 0.851))
    if b.dog or b.emmy:
        # The flared ends of the radius/tibia and the heel should be
        # legible through the coat without a pinched joint at the hock.
        b.muscle(mid, e, (R * 0.946, R * 1.102, R * 1.179))
        if not front:
            b.muscle(flex, h + V((0, R * 0.396, -R * 0.305)),
                     (0.655 * R, 0.965 * R, 0.709 * R), -0.325)
    b.bridge(flex, h, p, R * 0.79, 0.937, 1.075)
    b.muscle(flex, p + V((0, 0.012, 0.011)), (R * 0.872, R * 1.16, R * 0.94))
    b.muscle(end, p + V((0, -p.y + R * 0.863, 0.041)), (R * 1.16, R * 0.818, R * 1.36), -0.05)
    if b.k == 11:
        # Soft cuffs drape over the wrists and flare just above the toes.
        b.bridge(mid, e, h, 0.081, 0.914, 0.97)
        b.bridge(flex, h, p, 0.073, 0.976, 1.05)
        b.muscle(end, p + V((0, -0.011, 0.035)), (0.087, 0.082, 0.114), -0.16)
        for side in (-1, 1):
            b.bridge(
                end,
                p + V((side * 0.041, 0.024, 0.016)),
                p + V((side * 0.068, -0.035, 0.086)),
                0.035,
            )
    for i in range(4):
        d = i - 1.5
        b.muscle(
            end,
            (p.x + d * R * 0.586, R * 0.622, p.z + 0.047 + R * (1.16 - 0.183 * abs(d))),
            (R * 0.382, R * 0.637, R * 0.791),
        )


def feline_tail(k):
    # Cubic centerlines vary with temperament, from an alert hook to a loose
    # question mark. More rings keep a waving tail smooth in silhouette.
    paths = {
        0: [(0, 0, 0), (-0.035, -0.108, -0.616), (0.012, 0.678, -0.776), (0.164, 0.683, -0.544)],
        2: [(0, 0, 0), (-0.07, 0.028, -0.471), (-0.278, 0.948, -0.457), (-0.4, 0.763, -0.103)],
        4: [(0, 0, 0), (-0.044, -0.07, -0.588), (-0.234, 0.492, -0.749), (-0.214, 0.549, -0.509)],
        5: [(0, 0, 0), (-0.11, 0.09, -0.522), (-0.086, 1.062, -0.437), (-0.125, 0.852, -0.028)],
        8: [(0, 0, 0), (-0.056, -0.19, -0.599), (-0.156, 0.861, -0.797), (-0.286, 0.751, -0.479)],
    }
    a, b, c, d = map(V, paths[k])
    ts = [i / 13 for i in range(14)]
    return [a * (1 - t) ** 3 + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t**3 * d for t in ts]
