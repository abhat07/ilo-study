"""Helper steps for the game version, run by game.sh.
python game_parts.py parts DIR HIGHDIR | labels DIR | unfold DIR"""
import sys, numpy as np
import quad
from head import *
from body import thin
from build import model
from charts import tidy


def parts(D, H):
    """The usual small pieces, plus the thin parts of both wings. The shared picture grows to 2048: the usual pieces top left, the front sheet top right, the furled finger across the middle, the inner sheet along the bottom. Left and right share them."""
    from PIL import Image
    import paint
    quad.parts(D, H, model(), ER, tongue); p = np.load(f'{D}/parts.npz'); V, F, U = thin(); k, a, b, f = U.T; m = .012; at = lambda q: m + (1 - 2 * m) * np.clip(q, 0, 1); lo = f < 0
    uv = np.select([(k == 0)[:, None], (k == 1)[:, None]], [np.c_[at(a), .25 + .25 * at(1 - np.abs(2 * b - 1))], np.c_[.5 * lo + .5 * at(a), .25 * at(b)]], np.c_[.5 + .5 * at(b), .75 - .25 * lo + .25 * at(a)])      # the finger's picture is folded round its front edge, so it has no seam
    n, o = len(V), len(p['V']); np.savez(f'{D}/parts.npz', V=np.vstack([p['V'], V, V * [1, -1, 1]]).astype('f4'), F=np.vstack([p['F'], F + o, F[:, ::-1] + o + n]).astype('i4'), U=np.vstack([p['U'] * .25 + [0, .75], uv, uv]).astype('f4')); print('thin triangles', len(F) * 2)
    Z = 2048; new = {q: np.zeros((Z, Z, 3)) for q in ('col', 'orm')}; new['orm'][:] = [255, 158, 0]
    for q, i in new.items(): i[:512, :512] = np.asarray(Image.open(f'{D}/parts_{q}.png'))
    un = lambda q: np.clip((q - m) / (1 - 2 * m), 0, 1)
    for r0, c0, w, kk, ff in ((0, 1024, 1024, 2, 1), (512, 1024, 1024, 2, -1), (1024, 0, 2048, 0, 0), (1536, 0, 1024, 1, 1), (1536, 1024, 1024, 1, -1)):
        q, c = (i.ravel() for i in np.meshgrid(un(1 - (np.arange(512) + .5) / 512), un((np.arange(w) + .5) / w), indexing='ij')); a, b = (q, c) if kk == 2 else (c, q / 2 if kk == 0 else q)
        new['col'][r0:r0 + 512, c0:c0 + w] = np.clip(paint.sheet(np.c_[np.full(len(q), kk), a, b, np.full(len(q), ff)])[:, :3].reshape(512, w, 3), 0, 1) ** (1 / 2.2) * 255
    for q, i in new.items(): Image.fromarray(i.astype('u1')).save(f'{D}/parts_{q}.png')


def unfold(D): quad.unfold(D)


def labels(D):
    """Trunk, neck, outer and inner side of each limb, soles, crest and face, jaw, mouth."""
    V, F, P, n, A, NA = quad.faces(D); m = model(); G = dict(zip(m.gn, m.groups_at(P).T)); x, y, z = A.T; u, v = skull_uv(A); sg = P[:, 1] >= 0; low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    L = np.where(x > 1.10, 13, 0); quad.leg_labels(L, A, NA, np.minimum(G['hind'], low('htoe')), 1.55, x < .55, [.1, 1.26, 1.98], [.21, .21, .13], 1, 4, .05, .02); quad.leg_labels(L, A, NA, np.minimum(G['fore'], low('fin')), 1.92, x >= .55, [.1, 1.12, 1.75, 2.22], [.41, .415, .38, .20], 5, 15, .05, .02)
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = (fc < .014) & (x > 2.4) & (u < 2010); ln = mouth_lining(A, NA) > .5; jaw = G['jaw'] < G['skull']; L[hd] = np.where(jaw[hd] & (u[hd] < 1730), 9, 8); L[ln & hd] = np.where(jaw[ln & hd], 11, 12)
    lab, cc, nc = tidy(V, F, L * 2 + sg); np.savez(f'{D}/labels.npz', lab=lab, chart=cc, reach=(.010, .030), head=np.isin(lab // 2, (8, 9, 11, 12)), shelf=[(8, 1.5), (9, 1.2), (11, .5), (12, .5), (13, .75)])
    print('charts', nc, [(int(l) // 2, int(l) % 2, int((lab == l).sum())) for l in np.unique(lab)])


if __name__ == '__main__': {'parts': parts, 'labels': labels, 'unfold': unfold}[sys.argv[1]](*sys.argv[2:])
