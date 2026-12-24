"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad
from skin import smoothstep as S
from head import *
from build import model
from body import vanes
from feather import blades
from charts import tidy


def parts(D, H):
    """The usual small pieces, plus the long feathers. The shared picture doubles in size: the usual pieces in one quarter, eight painted feathers along the bottom."""
    from PIL import Image
    import paint
    quad.parts(D, H, model(), ER, tongue); p = np.load(f'{D}/parts.npz'); Q = vanes(); V, F, U, K = blades(Q, 4); k = np.array([paint.tile(q) for q in Q])[K]; a = np.c_[(k + .5 + .46 * U[:, 1]) / 8, .5 * (.02 + .96 * U[:, 0])]
    np.savez(f'{D}/parts.npz', V=np.vstack([p['V'], V]).astype('f4'), F=np.vstack([p['F'], F + len(p['V'])]).astype('i4'), U=np.vstack([p['U'] * .5 + [0, .5], a]).astype('f4')); print('feathers', len(Q), 'triangles', len(F))
    Z = 1024; new = {n: np.zeros((Z, Z, 3)) for n in ('col', 'orm')}
    for n, q in new.items(): q[:512, :512] = np.asarray(Image.open(f'{D}/parts_{n}.png'))
    tt, cc = np.meshgrid(1 - (np.arange(512) + .5) / 512, (np.arange(128) + .5) / 128 * 2 - 1, indexing='ij'); t, c = np.clip((tt.ravel() - .02) / .96, 0, 1), np.clip(cc.ravel() / .92, -1, 1)
    for k in range(8): new['col'][512:, k * 128:(k + 1) * 128] = np.clip(paint.feather(t, c, k).reshape(512, 128, 3), 0, 1) ** (1 / 2.2) * 255
    new['orm'][512:] = [255, 184, 0]
    for n, q in new.items(): Image.fromarray(q.astype('u1')).save(f'{D}/parts_{n}.png')


def unfold(D): quad.unfold(D)


def labels(D):
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); sg = P[:, 1] >= 0
    L = np.zeros(len(F), int); L[x > 2.05] = 13; L[x < -1.30] = 14
    quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('toe')), 1.66, x < .95, [.05, .3, .6, .9, 1.66], [.252, .250, .250, .250, .268], 1, 4, sz=.05, fat=.025)
    arm = np.minimum(G['arm'], low('fin')); am = (arm < .035) & (x > .98) & (z < 1.98) & (G['body'] > .06); L[am] = np.where(y[am] > np.interp(z[am], [.75, 1.14, 1.65, 1.98], [.470, .475, .490, .400]), 5, 6)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .025) & (u < 560) & near(A); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 400), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.045, .085), head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 2.2), (9, 2.0), (11, .7), (12, .7)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b):
    from pose import pose, weights
    P = np.load(a).astype(float); m = model(); w = weights(P, dict(zip(m.gn, m.groups_at(P).T))); lo = S(1.35, .95, P[:, 2]) * (P[:, 0] < .72); np.save(b, pose(P, (np.maximum(lo, w[0]), w[1], w[2])).astype('f4'))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
