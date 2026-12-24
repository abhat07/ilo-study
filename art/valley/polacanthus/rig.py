"""Add a skeleton and skin weights to the finished game file, and bring it down to life size.   python rig.py IN.glb OUT.glb"""
import sys, tempfile, numpy as np
from rig4 import Rig
from rigging import load, top4, write
from shrink import shrink
from skin import smoothstep as S
from body import ALL, K, KIND, LIFE, SIDE, around, on_piece, shield
from head import ER, GAPE, H_, PITCH, SKULLISH
from build import model
from pose import HIND, FORE

k_ = lambda *p: tuple(v * K for v in p)
kk = lambda *P: [k_(*p) for p in P]
LEG = ('hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes', 'blade', 'armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers', 'flank')


def extra(r, V, w, ix, D, G):
    """The hip shield was one solid sheet of bone joined to the hips, so all of it turns with them and nothing else. Every spike and plate is one stiff piece too, carried by the skin round its foot and never by a leg."""
    L = V / K; L = np.c_[L[:, 0], np.abs(L[:, 1]), L[:, 2]]; x, y, z = L.T; name = list(ix); limb = [ix[n] for n in name if n[:-1] in LEG]
    # flank: skin between thigh and elbow is short here, so its bend is spread wide
    f = S(.20, .42, x) * S(1.05, .85, x) * S(.36, .46, z) * S(1.0, .86, z) * S(.10, .25, y); W = np.maximum(D(w, .13), 0); W /= W.sum(1)[:, None]; w = w + (W - w) * f[:, None]
    # the armoured skin of the shoulders rides on the chest: the blade and arm slide underneath it and only take over below the lowest row of plates
    row = np.array([p[:2] for p in SIDE])[::-1]; s = around(x, y, z); a = S(.17, .035, s - np.interp(x, row[:, 0], row[:, 1])) * S(.45, .75, x) * S(2.1, 1.7, x) * S(.45, .56, z); a = np.clip(D(a, .05), 0, 1); T = w.copy(); T[:, limb] = 0; T = np.maximum(D(T, .06), 0) + 1e-9 * (np.arange(w.shape[1]) == ix['spine3']); T /= T.sum(1)[:, None]; w = w + (T - w) * a[:, None]
    # shield, with the give just outside its edge
    d = np.where((z > .62) & (x > -.6) & (x < .9), shield(L), -.3); k = S(-.11, -.035, d); w = w * (1 - k)[:, None]; w[:, ix['pelvis']] += k
    who, up, rr = on_piece(L); side = V[:, 1] > 0; near = G['spike'] < .03
    for i in range(len(ALL)):
        wide = 1.4 if KIND[i] == 3 else 1.9      # the tail plates stand close together: leave some skin between them to bend
        for s_ in (side, ~side):
            q = near & (who == i) & s_ & (rr < wide); foot = q & (up < .25)
            if foot.sum() < 3: foot = q
            if not q.any(): continue
            m = w[foot].mean(0); m[limb] = 0; m = np.where(m < np.sort(m)[-4], 0, m); m /= m.sum(); a = (S(wide, .6 * wide, rr) * S(-.25, .05, up) * q)[:, None]; w = w * (1 - a) + m * a
    return w


R = Rig(model=model, H=H_, GAPE=GAPE, HIND=HIND, FORE=FORE, ER=ER, HEAD=SKULLISH, HIP=k_(0, .88), SPX=kk((.62, .90), (.92, .87), (1.20, .80)), NKX=kk((1.50, .74), (1.68, .70), (1.86, .67), (2.02, .645)), SKULL=k_(2.15, .625), NOSE=k_(2.42, .50),
        TLX=kk((-.36, .84), (-.62, .79), (-.88, .74), (-1.16, .69), (-1.44, .655), (-1.72, .62), (-2.0, .585), (-2.28, .56)), END=k_(-2.55, .535), HY=k_(.30, .40, .375, .373), FY=k_(.42, .50, .385, .384), HB=k_(.115, .040), FB=k_(1.285, .036), BLADE=k_(1.18, .36, 1.0),
        RIBS=k_(.78, .82), BELLY=k_(.70, .52), FLANK=k_(.70, .52, .62), THROAT=(k_(2.02, .56), 'neck3', *k_(1.60, 1.80, 2.08, 2.20, .64, .56)), BZ=k_(.68, .46), KH=.45, KJ=.32, BEAK=.275, DARK=tuple(H_.sk2w([.10, .06, .13])[0]), extra=extra)

if __name__ == '__main__':
    P, _, F, M = load(sys.argv[1]); W, drop = R.weights(P, F, M); O, Q = top4(W); cut = drop.any(); caps = R.caps(P, F, W, M, drop) if cut else None
    with tempfile.TemporaryDirectory() as t: shrink(sys.argv[1], t + '/s.glb', LIFE); write(t + '/s.glb', sys.argv[2], [(n, p, tuple(v * LIFE for v in q)) for n, p, q in R.J], O, Q, M, 'Polacanthus', ER * LIFE, PITCH, drop if cut else None, (caps[0] * LIFE, *caps[1:]) if cut else None)
    b = P * LIFE; c = np.c_[P[:, 0], np.abs(P[:, 1]), P[:, 2]] / K; on = (M == 0) & (c[:, 2] > .7) & (c[:, 0] > -.4) & (c[:, 0] < .7); on[on] = shield(c[on]) > .01
    print('shield points', int(on.sum()), 'least hip weight', W[on, R.ix['pelvis']].min().round(4), f'| life size: beak to tail {np.ptp(b[:, 0]):.2f} m, back {b[np.abs(b[:, 1]) < .1, 2].max():.2f} m, spike tips {b[:, 2].max():.2f} m, across {np.ptp(b[:, 1]):.2f} m')
