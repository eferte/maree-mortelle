#!/usr/bin/env python3
"""Fabrique assets/t_palissade.bsm sans Blender : un pâté de pieux taillés en pointe, liés par deux traverses.
Le format est celui de tools/build_assets.py (write_bsm), les coordonnées sont déjà celles du jeu."""
import os, random, struct

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
verts, tris = [], []


def box(x0, x1, y0, y1, z0, z1, col, tip=0.0):
    """Pavé ; avec tip > 0, coiffé d'une pointe de cette hauteur."""
    b = len(verts)
    for z in (z0, z1):
        verts.extend([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)])
    for i in range(4):
        j = (i + 1) % 4
        shade = (0.78, 1.0, 0.9, 0.7)[i]
        c = tuple(int(v * shade) for v in col)
        tris.append((b + i, b + j, b + 4 + j, c))
        tris.append((b + i, b + 4 + j, b + 4 + i, c))
    top = tuple(min(255, int(v * 1.15)) for v in col)
    if tip > 0.0:
        verts.append(((x0 + x1) / 2, (y0 + y1) / 2, z1 + tip))
        a = len(verts) - 1
        for i in range(4):
            shade = (0.85, 1.2, 1.05, 0.8)[i]
            tris.append((b + 4 + i, b + 4 + (i + 1) % 4, a, tuple(min(255, int(v * shade)) for v in col)))
    else:
        tris.append((b + 4, b + 5, b + 6, top))
        tris.append((b + 4, b + 6, b + 7, top))


rnd = random.Random(16)
woods = [(122, 92, 60), (104, 78, 50), (136, 104, 68), (92, 70, 46)]
n, half = 5, 0.9
step = 2 * half / n
for ix in range(n):
    for iy in range(n):
        if 0 < ix < n - 1 and 0 < iy < n - 1:
            continue  # le coeur ne se voit pas
        x = -half + ix * step + rnd.uniform(-0.02, 0.02)
        y = -half + iy * step + rnd.uniform(-0.02, 0.02)
        h = rnd.uniform(1.35, 1.75)
        box(x + 0.02, x + step - 0.02, y + 0.02, y + step - 0.02, 0.0, h, rnd.choice(woods), tip=0.32)
# Coeur plein, plus bas, et deux traverses qui ceinturent les pieux.
box(-half + step, half - step, -half + step, half - step, 0.0, 1.2, (70, 54, 38))
for z in (0.45, 1.05):
    box(-half - 0.05, half + 0.05, -half - 0.05, half + 0.05, z, z + 0.12, (66, 50, 34))

with open(os.path.join(OUT, "t_palissade.bsm"), "wb") as f:
    f.write(b"BSM1")
    f.write(struct.pack("<HHH", 1, len(verts), len(tris)))
    for p in verts:
        f.write(struct.pack("<hhh", *[max(-32767, min(32767, int(round(c * 256)))) for c in p]))
    for t in tris:
        f.write(struct.pack("<HHHBBBB", t[0], t[1], t[2], t[3][0], t[3][1], t[3][2], 1))
print("t_palissade", "verts", len(verts), "tris", len(tris))
