"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR | pose IN.npy OUT.npy"""
import sys, numpy as np
import quad
from head import *
from body import vane, wing
from build import model
from charts import tidy


def parts(D, H):
    """The usual small pieces, plus both wings. The shared picture grows to 2048: the usual pieces top left, the front sheet top right, the wing's upper and under side across the bottom. Left and right share them."""
    from PIL import Image
    import paint
    quad.parts(D, H, model(), ER, tongue); p = np.load(f'{D}/parts.npz'); V, F, U, _ = wing(); v_, f_, u_ = vane(); c, t, f = U.T; m = .012; fr = c < -1.5; at = lambda q: m + (1 - 2 * m) * np.clip(q, 0, 1)
    uv = np.c_[np.where(fr, .5 + .5 * at(-2 - c), at((c + 1) / 7)), np.where(fr, .5, 0) + .25 * (f > 0) + .25 * at(t)]
    uvv = np.c_[.5 * at(-9 - u_[:, 0]), .5 + .25 * at((u_[:, 1] + 1) / 2)]      # the tail's sail: both sides share one picture, below the small pieces
    n, o = len(V), len(p['V']); np.savez(f'{D}/parts.npz', V=np.vstack([p['V'], V, V * [1, -1, 1], v_]).astype('f4'), F=np.vstack([p['F'], F + o, F[:, ::-1] + o + n, f_ + o + 2 * n]).astype('i4'), U=np.vstack([p['U'] * .25 + [0, .75], uv, uv, uvv]).astype('f4')); print('wing triangles', len(F) * 2)
    Z = 2048; new = {k: np.zeros((Z, Z, 3)) for k in ('col', 'orm')}; new['orm'][:] = [255, 158, 0]
    for k, q in new.items(): q[:512, :512] = np.asarray(Image.open(f'{D}/parts_{k}.png'))
    un = lambda q: np.clip((q - m) / (1 - 2 * m), 0, 1)
    for r0, c0, w, face, front in ((1024, 0, 2048, 1, 0), (1536, 0, 2048, -1, 0), (0, 1024, 1024, 1, 1), (512, 1024, 1024, -1, 1)):
        tt, cc = np.meshgrid(un(1 - (np.arange(512) + .5) / 512), un((np.arange(w) + .5) / w), indexing='ij'); g = np.c_[(-2 - cc.ravel()) if front else cc.ravel() * 7 - 1, tt.ravel(), np.full(tt.size, face)]
        new['col'][r0:r0 + 512, c0:c0 + w] = np.clip(paint.sheet(g, None)[:, :3].reshape(512, w, 3), 0, 1) ** (1 / 2.2) * 255
    tt, ss = np.meshgrid(un(1 - (np.arange(512) + .5) / 512), un((np.arange(1024) + .5) / 1024), indexing='ij'); new['col'][512:1024, :1024] = np.clip(paint.sheet(np.c_[-9 - ss.ravel(), tt.ravel() * 2 - 1, np.ones(tt.size)], None)[:, :3].reshape(512, 1024, 3), 0, 1) ** (1 / 2.2) * 255
    for k, q in new.items(): Image.fromarray(q.astype('u1')).save(f'{D}/parts_{k}.png')


def unfold(D): quad.unfold(D)


def labels(D):
    """Trunk, neck, upper and under side of each arm and leg, tail in two lengths, face, beak, jaw."""
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); sg = P[:, 1] >= 0; low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    L = np.select([x > .32, x < -1.25, x < -.52], [13, 14, 6], 0); a = (np.minimum(G['arm'], low('fin')) < .012) & (y > .14); L[a] = np.where(NA[a, 2] > 0, 2, 3); a = (np.minimum.reduce([G['leg'], G['web'], low('toe')]) < .010) & (y > .09) & (x < -.3) & (G['tail'] > .012); L[a] = np.where(NA[a, 2] > 0, 4, 5)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .012) & (x > .55) & (u < 575); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 425), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.006, .018), head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 2.0), (9, 1.8), (11, .7), (12, .7)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


def pose_pts(a, b): np.save(b, np.load(a))


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold, 'pose': pose_pts}[sys.argv[1]](*sys.argv[2:])
