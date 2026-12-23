"""What the four-legged animals after the Triceratops share: legs and toes, a head built level in its own frame, eyes and lids, building, the review stance, light parts.
Each animal's folder keeps only its own measurements, muscles, skin and paint. World: x forward (0 = hip joint), y left, z up, metres."""
import sys, os, time, numpy as np
from sdf import *
from sdf import _smin
from bits import _interp, claw, join, eyeball, rot, bend, bez_rings
from skin import smoothstep as S

mm = 1e-3
BODY = np.array([[-1, 0, 0], [0, 1, 0]], float)
LEGROT = [[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]]


def spine(SP, SEC, h):
    """SP rows, front to back: world x, top, bottom, half-width. SEC: section shapes keyed by -x."""
    return loft(-SP[:, 0], np.array([[(0, t)] + [(a * w, b + q * (t - b)) for a, q in _interp(SEC, -x)] + [(0, b)] for x, t, b, w in SP]), h)


def leg_loft(T, h, pk):
    """Rows, top down: height, back x, front x, inner y, outer y. pk: where along the depth the leg is widest."""
    Q = []
    for z, xb, xf, yi, yo in T[::-1]:
        yc, w, d = (yi + yo) / 2, (yo - yi) / 2, xf - xb
        Q.append([(yc, xf), (yc + w * .74, xf - d * .13), (yo, xb + d * pk), (yc + w * .72, xb + d * .15), (yc, xb), (yc - w * .74, xb + d * .15), (yi, xb + d * .50), (yc - w * .74, xf - d * .13)])
    return loft(T[::-1, 0], np.array(Q), h, ring=True)


def add_toes(m, T, k=.040):
    """name, root x, y, angle out (deg), length, radius, height of the root, hoof length (0 = none)"""
    for nm, x, y, ang, L, r, z0, hoof in T:
        m.group(nm, k); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([x, y, 0]); P = []
        for t in np.linspace(0, 1, 11):
            z = z0 * (1 - t) ** 1.6 + (r * .80 if hoof else z0 * .55 + .02) * (1 - (1 - t) ** 1.6)
            P.append((*(o + d * L * t)[:2], z, r * (1.02 - .10 * t) * (1 + .05 * np.cos(t * 4 * np.pi)), r * (.98 - .14 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=130)
        if hoof:
            e = np.array(P[-1][:3]); m.claws.append((e - d * r * .5 + [0, 0, .004], d + [0, 0, -.16], d + [0, 0, -.42], hoof * .84 + r * .35, r * .80, r * 1.10, 'hoof'))


def claws(m):
    V, F = join([claw(*c) for c in m.claws]); return join([(V, F), (V * [1, -1, 1], F[:, ::-1])])


class Head:
    """Skull frame: u back from the front of the beak, v up, y out (tables in mm). Jaw frame: s forward of the hinge, h up."""

    def __init__(self, org, pitch, hinge, closed, UP, SHAPE, LO, eye, er):
        self.org, self.pitch, self.hinge, self.closed = org, np.radians(pitch), hinge, closed
        self.UP, self.SHAPE, self.LO, self.eye, self.er = np.array(UP, float), SHAPE, np.array(LO, float), eye, er
        c, s = np.cos(self.pitch), np.sin(self.pitch); self.c, self.s = c, s
        self.SK = np.array([[-c, s, org[0] * c - org[1] * s], [s, c, -org[0] * s - org[1] * c]]); self.SKi = np.linalg.inv(np.vstack([self.SK, [0, 0, 1]]))[:2]

    def jaw_rot(self, gape):
        a = np.radians(self.closed - gape); J = np.array([[-np.cos(a), np.sin(a), 0], [np.sin(a), np.cos(a), 0]]); J[:, 2] = -J[:, :2] @ self.hinge; return J

    def sk2w(self, p):
        p = np.atleast_2d(np.asarray(p, float)).copy(); p[:, 0], p[:, 2] = self.SKi @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))]); return p

    def jw2w(self, p, gape):
        p = np.atleast_2d(np.asarray(p, float)).copy(); J = np.linalg.inv(np.vstack([self.jaw_rot(gape), [0, 0, 1]]))[:2]
        p[:, 0], p[:, 2] = J @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))]); return self.sk2w(p)

    def uv(self, P):
        x, z = P[:, 0], P[:, 2]; return (self.SK[0, 0] * x + self.SK[0, 1] * z + self.SK[0, 2]) * 1e3, (self.SK[1, 0] * x + self.SK[1, 1] * z + self.SK[1, 2]) * 1e3

    def sh(self, u, v, gape):
        return self.jaw_rot(gape) @ np.vstack([u * mm, v * mm, np.ones(len(u))]) * 1e3

    def upper(self, h, k=1):
        Q = []
        for u, top, lip, w, pal in self.UP:
            H = top - lip
            Q.append([(0, top)] + [(a * w, lip + b * H) for a, b in _interp(self.SHAPE, u)] + [(w * .94, lip + 2 * k), (w * .82, lip + k), (w * .66, lip + pal * .55), (w * .36, lip + pal * .95), (0, lip + pal)])
        return loft(self.UP[:, 0] * mm, np.array(Q) * mm, h)

    def lower(self, h, k=1):
        Q = []
        for s_, top, bot, w, fl in self.LO[::-1]:
            H = top - bot
            Q.append([(0, top - fl), (w * .38, top - fl * .95), (w * .64, top - fl * .5), (w * .78, top - 3 * k), (w * .90, top + k), (w * .99, top - H * .16), (w * 1.0, top - H * .42), (w * .84, bot + H * .20), (w * .46, bot + H * .03), (0, bot)])
        return loft(self.LO[::-1, 0] * mm, np.array(Q) * mm, h)

    def surf_y(self, m, u, v, top=.5):
        y = np.arange(.0, top, .0005); f = m.at(np.c_[np.repeat(self.sk2w([u * mm, 0, v * mm]), len(y), 0)[:, 0], y, np.repeat(self.sk2w([u * mm, 0, v * mm]), len(y), 0)[:, 2]])
        i = np.where(f < 0)[0]; return y[i.max()] if len(i) else .02

    def W(self, *p): return self.sk2w(np.array(p, float) * mm)

    def J(self, gape, *p): return self.jw2w(np.array(p, float) * mm, gape)

    def mid(self, gape, u, v, y, s_, h_, y2, r1, r2, f=.5):
        """A point carried part way between skull and jaw."""
        return [*(self.sk2w([u * mm, y * mm, v * mm])[0] * (1 - f) + self.jw2w([s_ * mm, y2 * mm, h_ * mm], gape)[0] * f), r1 * mm, r2 * mm]

    def ring(self, m, u, v, ru, rv, turn, w, r_, lift, drop):
        P = []
        for q in np.linspace(0, 2 * np.pi, 15):
            a_, b_ = ru * np.cos(q), rv * np.sin(q); uu, vv = u + a_ * np.cos(turn) - b_ * np.sin(turn), v + a_ * np.sin(turn) + b_ * np.cos(turn)
            P.append((uu, self.surf_y(m, uu, vv) / mm + lift - drop * max(0, -np.sin(q)) ** .7, vv, w, r_))
        return self.W(*P)

    def eyes(self, m, sink=.80, up=.68, low=.56):
        """Carved socket with lids wrapped round the ball. Sets m.eye."""
        ER, k_ = self.er, self.er / .050; yc = self.surf_y(m, *self.eye) - sink * ER; e = np.array([self.eye[0] * mm, yc, self.eye[1] * mm]); m.eye = self.sk2w(e)[0]
        m.group('socket', .010 * k_, 1); m.tube('socket', self.sk2w([[e[0], yc - .01 * k_, e[2], ER * .95, ER * .72], [e[0], yc + .07 * k_, e[2], ER * .99, ER * .78]]), 0, wide=(1, 0, 0))
        m.group('lids', .010 * k_)
        for up_, tilt in ((1, up), (-1, low)):
            for k, (r, off) in enumerate(((.0078, 0), (.0110, .55))):
                L = []
                for t in np.linspace(0, np.pi, 11):
                    a_, q_ = np.cos(t) * (1.02 + .18 * k), np.sin(t) * (tilt + (.28 if up_ > 0 else .32) * k) * up_ - .08 * np.cos(t); R = 1.10 - .06 * k
                    o = max(np.sqrt(max(R ** 2 - min(a_ * a_ + q_ * q_, R ** 2 * .93), 0)), ((0, .60) if up_ > 0 else (0, .52))[k])
                    L.append([e[0] - a_ * ER, yc + o * ER - .002 * k * k_ - .003 * k_ * (abs(np.cos(t)) > .95), e[2] + q_ * ER, r * k_ * ((.65 + .35 * np.sin(t)) if k == 0 else (.12 + .88 * np.sin(t)))])
                m.tube('lids', self.sk2w(L), .007 * k_, n=30)

    def tongue(self, gape, rows):
        fl = lambda s_: np.interp(s_, self.LO[::-1, 0], (self.LO[:, 1] - self.LO[:, 4])[::-1])
        return bez_rings(self.jw2w(np.array([(s_, 0, fl(s_) + u_, w, t) for s_, u_, w, t in rows], float) * mm, gape), (0, 1, 0))

    def lining(self, P, N, gape, u0, u1, k=1.):
        """1 on palate and jaw floor, 0 on outside skin. P, N folded to +y. The mouth runs from u0 to u1; k = size against a Triceratops head."""
        u, v = self.uv(P); w = P[:, 1] / mm; s_, h_ = self.sh(u, v, gape); UP, LO = self.UP, self.LO; vn = N[:, 0] * self.SK[1, 0] + N[:, 2] * self.SK[1, 1]
        lip, W_, pal = (np.interp(u, UP[:, 0], UP[:, i]) for i in (2, 3, 4)); top, Wl = (np.interp(s_, LO[::-1, 0], LO[::-1, i]) for i in (1, 3)); sj = self.hinge[0] * 1e3
        a = S(.93, .84, w / W_) * S(.15, -.25, vn) * (v < lip + pal + 14 * k) * (v > lip - 14 * k) * (u > u0) * (u < u1)
        b = S(.98, .90, w / Wl) * S(-.15, .25, vn) * (h_ > top - 75 * k) * (h_ < top + 10 * k) * (s_ > sj - u1) * (s_ < sj - u0)
        d = (u > u0) * (u < u1) * (v < lip + pal + 14 * k) * (h_ > top - 75 * k) * (w < .8 * W_) * (N[:, 1] < .5)
        return np.clip(np.maximum.reduce([a, b, d]), 0, 1)


def settle(V):
    """Press the soles softly onto the ground (height 0)."""
    z = V[:, 2] - .014; k = .040; V[:, 2] = np.where(z < k, k * np.exp(np.clip((z - k) / k * 1.6, -20, 0)) * (z < k), z); V[:, 2] -= k * np.exp(-1.6 * 1.35) * np.clip((k - z) / k, 0, 1.0); return V


def build(model, REG, want, er, tongue, smooth_it=(3, 2)):
    """python build.py OUTDIR [cell] [region] [--fine x] [--smooth] [--scales a] [--groups]"""
    A = sys.argv; out, h, reg = A[1], float(A[2]), A[3]; opt = lambda n, d=0: float(A[A.index(n) + 1]) if n in A else d
    os.makedirs(out, exist_ok=True); t = time.time(); m = model(); V, F = m.mesh(*REG[reg], h); V, F, c = largest(V, F); V = smooth(V, F, smooth_it[0]); fine = opt('--fine')
    if fine: V, F = refine(V, F, lambda P: want(P, m, fine), projector(m), int(opt('--passes', 3))); V = smooth(V, F, smooth_it[1])
    if '--smooth' not in A:
        import sculpt; V = sculpt.sculpt(V, F, m, out, opt('--scales'))
    V = settle(smooth(V, F, 1)); np.savez(f'{out}/skin.npz', V=V.astype('f4'), F=F.astype('i4'))
    for n, (v, f) in dict(eye=eyeball(m.eye, er), tongue=tongue(), claw=claws(m)).items():
        if n == 'claw': v = v.copy(); v[:, 2] = np.maximum(v[:, 2] - .008, .001)
        np.savez(f'{out}/{n}.npz', V=v.astype('f4'), F=f.astype('i4'))
    if '--groups' in A: np.savez(f'{out}/groups.npz', G=m.groups_at(V).astype('f4'), names=np.array(m.gn))
    vol = np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) / 6
    print(reg, len(V), len(F), 'pieces', c, 'bounds', V.min(0).round(3), V.max(0).round(3), 'volume', round(float(vol), 2), 'm3', round(time.time() - t, 1), 's')


def leg_pose(P, w0, side, dx, J):
    """Slide one foot dx along the ground, still flat; a two-bone solve moves the joints above it. J: top, mid, low (x, z), out = which way the middle joint points."""
    H, K, A = (np.array(J[k], float) for k in ('top', 'mid', 'low')); A2 = A + [dx, .02 * abs(dx)]
    a, b = np.linalg.norm(K - H), np.linalg.norm(A - K); c = min(np.linalg.norm(A2 - H), a + b - .002); u = (A2 - H) / np.linalg.norm(A2 - H); g = (a * a - b * b + c * c) / (2 * c)
    K2 = H + u * g + J['out'] * np.array([-u[1], u[0]]) * np.sqrt(max(a * a - g * g, 0)); ang = lambda p, q: (np.arctan2(q[1], q[0]) - np.arctan2(p[1], p[0]) + np.pi) % (2 * np.pi) - np.pi
    th, sh = ang(K - H, K2 - H), ang(A - K, A2 - K2); q = P[:, [0, 2]]; z = q[:, 1]; f = J.get('soft', 1.)
    M = lambda t, c0, c1: np.stack([np.cos(t) * (q[:, 0] - c0[0]) - np.sin(t) * (q[:, 1] - c0[1]) + c1[0], np.sin(t) * (q[:, 0] - c0[0]) + np.cos(t) * (q[:, 1] - c0[1]) + c1[1]], 1)
    top = S(H[1] + .45 * f, H[1] - .35 * f, z); kn, an = S(.16 * f, -.16 * f, z - K[1]), S(.12 * f, -.14 * f, z - A[1])
    r = M(th * top, H, H); r = r * (1 - kn)[:, None] + M(sh, K, K2) * kn[:, None]; r = r * (1 - an)[:, None] + (q + [dx, 0]) * an[:, None]
    m = (w0 * (P[:, 1] * side > 0) * S(.0, .14 * f, P[:, 1] * side))[:, None]; out = P.copy(); out[:, [0, 2]] = q * (1 - m) + r * m; return out


def neck_pose(P, P0, NECK, hd, yaw, pitch, roll):
    """Bend the neck along its length; everything on the head turns with its end as one piece."""
    e = np.r_[NECK[-1], 0]; pr = np.array([e[0], 0, e[1]]) + np.array([[.5, 0, .2], [1.0, 0, .2], [.5, .3, .2], [.5, 0, .7]]); q = bend(pr, NECK, yaw, pitch, roll)
    M = np.linalg.solve((pr[1:] - pr[0]), (q[1:] - q[0])); return bend(P, NECK, yaw, pitch, roll) * (1 - hd)[:, None] + ((P0 - pr[0]) @ M + q[0]) * hd[:, None]


def pose_files(pose, weights, split):
    """python pose.py INDIR OUTDIR [name=value ...]"""
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); kw = {k: float(v) for k, v in (a.split('=') for a in sys.argv[3:])}; g = np.load(f'{src}/groups.npz'); G = dict(zip(g['names'], g['G'].T))
    for n in ('skin', 'eye', 'tongue', 'claw'):
        d = dict(np.load(f'{src}/{n}.npz')); V = d['V'].astype(float); o = np.ones(len(V))
        w = weights(V, G) if n == 'skin' else ((V[:, 0] < split) * o, (V[:, 0] > split) * o, 0 * o) if n == 'claw' else (0 * o, 0 * o, o)
        d['V'] = pose(V, w, **kw).astype('f4'); np.savez(f'{dst}/{n}.npz', **d)
