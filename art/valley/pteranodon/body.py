"""Pteranodon longiceps, an adult male, life size, gliding level with its wings spread. A pterosaur: a flying reptile, not a dinosaur and not a bird. World: x forward (0 = just behind the shoulders), y left, z up, metres; the body is 1 m up, clear of the pipeline's floor.
Bone lengths keep the shares of the 1902 skeletal (docs/valley-refs/pteranodon), scaled to a 5.6 m span, the average for grown males (Bennett 1992)."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

n_ = lambda *v: np.array(v, float) / np.linalg.norm(v)
SP = np.array([(.36, 1.095, .985, .045), (.30, 1.125, .930, .078), (.21, 1.145, .872, .110), (.09, 1.145, .850, .120), (-.05, 1.130, .872, .108), (-.18, 1.110, .908, .090), (-.30, 1.088, .935, .072), (-.40, 1.066, .962, .048), (-.48, 1.046, .988, .026), (-.55, 1.030, 1.006, .009)])
SEC = {-.36: [(.40, .96), (.76, .82), (1.0, .56), (.86, .26), (.42, .05)], .05: [(.44, .965), (.80, .84), (1.0, .60), (.84, .27), (.34, .045)], .55: [(.42, .96), (.76, .82), (1.0, .54), (.80, .22), (.38, .04)]}
# wing bones: shoulder, elbow, wrist, knuckle, then the four long bones of the wing finger
SHO = np.array([.185, .105, 1.075]); _b = [(.295, (-.26, .965, .05)), (.38, (.42, .905, .03)), (.53, (.20, .98, .0)), (.57, (-.10, .995, .01)), (.475, (-.25, .968, .02)), (.34, (-.40, .916, .04)), (.21, (-.54, .84, .06))]
ARM = [SHO]
for L, d in _b: ARM.append(ARM[-1] + L * n_(*d))
ARM = np.array(ARM); ELB, WRI, KNU = ARM[1:4]
HIP, KNEE, ANK, TOE = np.array([-.30, .055, 1.005]), np.array([-.445, .225, 1.020]), np.array([-.790, .315, 1.000]), np.array([-.985, .345, .985])
RAD = [.013, .012, .012, .0175, .0130, .0090, .0058, .0022]      # radius of the bone at each point of ARM, inside the sheet
BACK = np.array([ELB + [-.62, .06, .0], WRI + [-.60, .02, .0], KNU + [-.545, .0, 0], ARM[4] + [-.375, .0, .0], ARM[5] + [-.225, .015, 0], ARM[6] + [-.095, .015, 0]])      # the sheet's back edge, level with each joint; it ends on the shin, just above the ankle
NECKF, PTER = np.array([.325, .055, 1.075]), WRI + [.055, -.21, .006]      # the small front sheet runs from the neck to the pteroid, a rod of bone at the wrist


def _poly(P, k): i = int(min(max(np.floor(k), 0), len(P) - 2)); f = k - i; return P[i] * (1 - f) + P[i + 1] * f


COLS = np.r_[np.linspace(-1, 0, 11)[:-1], np.linspace(0, 1, 9)[:-1], np.linspace(1, 2, 10)[:-1], np.linspace(2, 3, 10)[:-1], np.linspace(3, 4, 9)[:-1], np.linspace(4, 5, 7)[:-1], np.linspace(5, 6, 6)]      # -1 flank and leg, 0 elbow, 1 wrist, 2 knuckle, 3.. finger joints, 6 the tip
ROWS = np.array([0, .10, .3, .6, .9, 1.])


def _side():
    """Edge along the flank and down the leg, hidden just inside both."""
    P = np.array([SHO + [-.045, -.03, -.02], [.02, .085, 1.045], [-.14, .070, 1.030], HIP + [.03, .01, .005], KNEE + [.004, -.004, 0], ANK + [.05, -.012, .002]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return P, s / s[-1]


def wing(fine=1):
    """One wing as a closed thin leaf, bone and skin together (left side). Returns points, faces, (place along, place across, which face) and, for each point, its joint shares by name."""
    cols = np.interp(np.arange(0, len(COLS) - 1 + 1e-9, 1 / fine), np.arange(len(COLS)), COLS); nt = 13 * fine; t0 = np.linspace(0, 1, nt); E, es = _side(); V, U, W = [], [], []
    names = ['arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3', 'wing4']; soft = [.16, .12, .06, .06, .08, .12]
    for face in (1, -1):
        for c in cols:
            if c <= 0: lead = SHO * -c + ELB * (1 + c)
            else: lead = _poly(ARM[1:], c)
            trail = _poly(np.vstack([BACK, ARM[7:]]), max(c, 0)); chord = np.linalg.norm(trail - lead) + 1e-6; r = np.interp(c, [-1, 0, 1, 2, 2.06, 3, 4, 5, 6], [.008, *RAD[1:3], .012, *RAD[3:]]) if c < 6 else .0012; cam = .05 * np.interp(c, [-1, 0, 2, 5, 6], [.3, 1, 1, .7, 0])
            ld = {names[0]: 1.}; k = 1 + c if c <= 0 else c
            for i, sf in enumerate(soft):      # share of each bone along the front edge
                f = float(S(i - sf, i + sf, c)); 
                if f > 0: ld = {a: b * (1 - f) for a, b in ld.items()}; ld[names[i + 1]] = f
            pair = lambda i: {('back1b' if i == 0 else 'back2b' if i == 1 else 'back3b' if i == 2 else f'back{i + 1}'): float(np.clip(1 - (c - i), 0, 1)), (f'back{i + 2}' if i < 5 else 'wing4'): float(np.clip(c - i, 0, 1))}      # back edge beside bone i (0 forearm)
            near = min(max(int(round(c)), 0), 2); bk = {'back1': 1.} if c < 0 else pair(min(int(c), 5))
            if abs(c - near) < soft[near]:      # across a joint, from one bone's pair to the next
                f = float(S(near - soft[near], near + soft[near], c)); A_, B_ = ({'back1': 1.} if near == 0 else pair(near - 1)), pair(near); bk = {k: A_.get(k, 0) * (1 - f) + B_.get(k, 0) * f for k in {**A_, **B_}}
            for t in t0:
                q = t ** 1.5 if c > 0 else t; tt = q
                P = lead * (1 - tt) + trail * tt; s = tt * chord - r; hh = r * np.sqrt(max(0, 1 - (s / r) ** 2)) if s < r * .8 else 0; hh = max(hh, .0016 * (1 - tt) + .0009); hh = 0 if t in (0, 1) else hh; w = {n: v * (1 - tt) for n, v in ld.items()}
                for n, v in bk.items(): w[n] = w.get(n, 0) + v * tt
                if c < 0:      # the inner panel is stretched between the arm, the flank and the leg
                    e = np.array([np.interp(tt, es, E[:, j]) for j in range(3)]); g = -c; g = g ** 1.3; top = SHO + (E[0] - SHO); P0 = lead + (e - (E[0] * (1 - tt) + E[-1] * tt)) * g + ((E[0] - SHO) * (1 - tt)) * g; tr = trail * (1 - g) + E[-1] * g + [.11 * np.sin(np.pi * -c), 0, 0]; P = P0 + (tr - lead) * tt
                    th, sh = float(S(es[3] - .05, es[3] + .10, tt)), float(S(es[4] - .06, es[4] + .06, tt)); sd = {'pelvis': 1 - th, 'thigh': th * (1 - sh), 'shin': th * sh}; w = {n: v * (1 - g) for n, v in w.items()}
                    for n, v in sd.items(): w[n] = w.get(n, 0) + v * g
                P = P + [0, 0, cam * chord * np.sin(np.pi * min(1, tt ** .7)) * (1 if c > 0 else 1 + c * .8) * (chord > .02)]; V.append(P + [0, 0, face * hh]); U.append((c, tt, face)); W.append(w)
    n = len(cols); i = np.arange((n - 1) * nt).reshape(n - 1, nt)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + nt, i + nt + 1], 1); F = np.vstack([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]]); m = n * nt; F = np.vstack([F, F[:, ::-1] + m])
    # a second small leaf in front of the elbow
    o = 2 * m; ns, na = 12 * fine + 1, 6 * fine + 1
    for face in (1, -1):
        for a in np.linspace(0, 1, ns):
            bone = SHO * (1 - a * 2) + ELB * a * 2 if a < .5 else ELB * (2 - 2 * a) + WRI * (2 * a - 1); fr = NECKF * (1 - a / .72) + PTER * a / .72 if a < .72 else PTER * (1 - (a - .72) / .28) + WRI * (a - .72) / .28; fr = fr - [.050 * np.sin(np.pi * min(1, a / .72)), 0, 0]
            el = float(S(.32, .68, a)); f1 = float(S(.05, .60, a))
            for b in np.linspace(0, 1, na):
                P = fr * (1 - b) + bone * b; hh = (.0045 * (1 - b) ** 3 + .0014) * (0 if b in (0, 1) else 1); V.append(P + [0, 0, face * hh + .012 * np.sin(np.pi * b) * np.sin(np.pi * a)]); U.append((-2 - a, b, face)); w = {'arm': (1 - el) * b, 'fore': el * b + f1 * (1 - b), 'pelvis': (1 - f1) * (1 - b)}; W.append(w)
    i = np.arange((ns - 1) * na).reshape(ns - 1, na)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + na, i + na + 1], 1); f2 = np.vstack([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]]); f2 = np.vstack([f2, f2[:, ::-1] + ns * na]) + o
    V, F = np.array(V), np.vstack([F, f2]); nn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); top = nn[:len(Q)].sum(0)[2]
    up = np.array([U[k][2] for k in F[:, 1]]); flip = nn[:, 2] * up < 0; F[flip] = F[flip][:, ::-1]; return V, F, np.array(U), W


# joint name, what it hangs from, where: shared by the skeleton and the wing
NECK = [(.300, 1.050), (.430, 1.085), (.560, 1.145), (.680, 1.215)]; HD = (.790, 1.275)


def bones(eye=(.86, .05, 1.32), jaw=(.83, 0, 1.23)):
    J = [('pelvis', None, (HIP[0], 0, HIP[2]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(NECK): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', jaw)
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'head') else par + s, (q[0], q[1] * sg, q[2])); a('eye', 'head', eye); a('lid', 'head', eye)
        par = 'pelvis'
        for i, n in enumerate(('arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3', 'wing4')): a(n, par, ARM[i]); par = n
        a('claws', 'hand', KNU)
        for n, b, i in (('arm', 'back1', 0), ('fore', 'back1b', 0), ('fore', 'back2', 1), ('hand', 'back2b', 1), ('hand', 'back3', 2), ('wing1', 'back3b', 2), ('wing1', 'back4', 3), ('wing2', 'back5', 4), ('wing3', 'back6', 5)): a(b, n, BACK[i])
        a('thigh', 'pelvis', HIP); a('shin', 'thigh', KNEE); a('foot', 'shin', ANK)
    return J


if __name__ == '__main__':
    P = np.vstack([ARM, ARM[-1:]]); print('half span', ARM[-1, 1].round(3), 'chords', np.linalg.norm(BACK - ARM[1:7], axis=1).round(2)); V, F, U, W = wing(); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum() / 4; print('wing area, both', round(a * 2, 2), 'm2; aspect', round((2 * ARM[-1, 1]) ** 2 / (a * 2 + .1), 1), 'triangles, both', len(F) * 2)
