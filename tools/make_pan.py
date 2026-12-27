# The chef's copper pan of "Flambe for Everyone": one mesh for both engines (Godot and Three.js). python3 tools/make_pan.py
# out: godot-trial/assets/pan.json { p: positions, n: normals, m: material per vertex, i: triangles }. Unit = one stage pixel. y up, the handle points to +x.
import json, math, os
P, N, M, I = [], [], [], []
def quad(a, b, c, d): I.extend([a, b, c, a, c, d])
def lathe(prof, mat, seg=56):   # each step of the profile is flat, round it is smooth
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        dx, dy = r1 - r0, y1 - y0; L = math.hypot(dx, dy); nr, ny = dy / L, -dx / L; s = len(P)
        for k in range(seg + 1):
            a = math.tau * k / seg; c, z = math.cos(a), math.sin(a)
            for r, y in ((r0, y0), (r1, y1)): P.append((r * c, y, r * z)); N.append((nr * c, ny, nr * z)); M.append(mat)
        for k in range(seg): quad(s + k * 2, s + k * 2 + 1, s + k * 2 + 3, s + k * 2 + 2)
lathe([(0, 0), (112, 0), (124, 4), (134, 14), (160, 56), (170, 60), (172, 65)], 0)          # copper outside
lathe([(172, 65), (166, 68), (157, 60), (131, 20), (120, 11), (0, 10)], 1)                    # tin inside
lathe([(146, 42.5), (0, 42.5)], 2)                                                            # the brandy
# handle: an oval bar on a curve, thick at the rivets, a ring at the end
def bar(pts, mat, seg=14):
    s = len(P)
    for j, (x, y, w, h) in enumerate(pts):
        a, b = pts[max(0, j - 1)], pts[min(len(pts) - 1, j + 1)]; tx, ty = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, ty); ux, uy = -ty / L, tx / L
        for k in range(seg + 1):
            q = math.tau * k / seg; c, z = math.cos(q), math.sin(q); P.append((x + ux * c * h, y + uy * c * h, z * w)); nx, nz = c / h, z / w; l = math.hypot(nx, nz); N.append((ux * nx / l, uy * nx / l, nz / l)); M.append(mat)
    for j in range(len(pts) - 1):
        for k in range(seg): a = s + j * (seg + 1) + k; quad(a, a + 1, a + seg + 2, a + seg + 1)
bar([(148, 38, 1, 1), (150, 38, 34, 9), (178, 50, 32, 9), (206, 64, 17, 9), (260, 84, 14, 8), (330, 102, 15, 8), (392, 112, 19, 8), (404, 113, 12, 6), (408, 113, 1, 1)], 3)
def ball(x, y, z, r, mat, n=8):
    s = len(P)
    for a in range(n + 1):
        for b in range(n + 1):
            u, v = math.pi * a / n, math.tau * b / n; d = (math.sin(u) * math.cos(v), math.cos(u), math.sin(u) * math.sin(v)); P.append((x + d[0] * r, y + d[1] * r, z + d[2] * r)); N.append(d); M.append(mat)
    for a in range(n):
        for b in range(n): q = s + a * (n + 1) + b; quad(q, q + 1, q + n + 2, q + n + 1)
for z in (-18, 18): ball(160, 57, z, 7, 1); ball(180, 60, z * 0.8, 6, 1)
f = lambda v: [round(x, 3) for t in v for x in t]
out = os.path.join(os.path.dirname(__file__), '..', 'godot-trial', 'assets', 'pan.json')
json.dump({'p': f(P), 'n': f(N), 'm': M, 'i': I}, open(out, 'w'), separators=(',', ':')); print(len(P), 'points', len(I) // 3, 'triangles', os.path.getsize(out) // 1024, 'KB')
