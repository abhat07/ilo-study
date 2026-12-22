"""Render a set of named views and tile them. python shot.py sheet.png mesh.npz[:mat] ... --set head|body --px 700"""
import sys, json, subprocess, argparse, os, tempfile
from PIL import Image
BL = '/Applications/Blender.app/Contents/MacOS/Blender'
from head import sk2w
H = sk2w([.49, 0, -.06])[0].tolist(); FWD = (.956, 0, -.292)
import numpy as np
_f = np.array(FWD); _u = np.array([.292, 0, .956]); _y = np.array([0, 1., 0])
D = lambda f, y, u: (_f * f + _y * y + _u * u).tolist()
HB = sk2w([.80, 0, .0])[0].tolist()
HF = sk2w([.17, 0, -.05])[0].tolist()
SETS = {
 'head': [('side', H, D(0, 1, 0), 1.25, (3, 2)), ('q', H, D(1, .9, .35), 1.1, (3, 2)), ('front', H, D(1, 0, .0), .56, (2, 2)), ('top', H, D(-.001, 0, 1), 1.15, (2, 2)), ('low', H, D(.9, 1, -.45), 1.0, (3, 2)), ('rear', H, D(-.9, 1, .5), 1.0, (2, 2))],
 'headx': [('eye', HB, D(.25, 1, .15), .42, (3, 2)), ('snout', HF, D(.5, 1, .1), .46, (3, 2)), ('front', HF, D(1, .35, .1), .42, (2, 2))],
 'body': [('side', [-.6, 0, 1.33], (0, 1, 0), 9.0, (6, 2)), ('q', [.6, 0, 1.3], (1, .8, .28), 6.2, (3, 2)), ('rq', [-1.0, 0, 1.3], (-1, .75, .3), 5.6, (3, 2)), ('front', [1, 0, 1.35], (1, 0, .05), 2.9, (2, 2)), ('rear', [-1, 0, 1.2], (-1, 0, .10), 2.6, (2, 2)), ('rear3', [-.2, 0, 1.3], (-1, .35, .15), 3.4, (2, 2)), ('top', [-.6, 0, 1.3], (0, 0.0001, 1), 9.0, (6, 1.2))],
 'hips': [('rear', [-.3, 0, 1.25], (-1, 0, .1), 2.4, (2, 2)), ('rq', [-.3, 0, 1.25], (-1, .7, .2), 2.8, (2, 2)), ('side', [-.1, 0, 1.2], (0, 1, 0), 2.9, (2, 2)), ('front', [.3, 0, 1.2], (1, .5, .1), 2.8, (2, 2))],
 'torso': [('front', [1.7, 0, 1.75], (1, .25, -.05), 1.9, (2, 2)), ('side', [1.6, 0, 1.75], (0, 1, 0), 2.0, (2, 2)), ('q', [1.2, 0, 1.6], (.6, 1, .3), 2.4, (2, 2)), ('sole', [.15, .27, .1], (.3, .4, -1), .9, (2, 2)), ('foot', [.15, .3, .3], (.6, 1, .25), 1.0, (2, 2)), ('hand', [1.5, .3, 1.0], (.5, 1, .1), 1.1, (2, 2)), ('footr', [.05, .3, .3], (-1, .5, .3), 1.0, (2, 2))],
 'match': [('m2', [.75, 0, 1.4], (1, -.52, -.02), 1, (3, 3), dict(persp=60, dist=8.6, key=1)), ('m4', [-.55, 0, 1.25], (.12, 1, .02), 1, (4, 2), dict(persp=70, dist=19)), ('rear', [-.6, 0, 1.2], (-1, .06, .12), 1, (2, 3), dict(persp=85, dist=13)), ('front', [1, 0, 1.4], (1, .02, .05), 1, (2, 3), dict(persp=85, dist=11)), ('headc', [2.98, .32, 2.12], (.55, 1, .10), 1, (3, 3), dict(persp=85, dist=3.4))],
 'port': [('a', [3.02, .30, 2.13], (.25, 1, .02), 1, (3, 2), dict(persp=85, dist=3.2)), ('b', [3.02, .36, 2.13], (1, .75, .12), 1, (3, 2), dict(persp=85, dist=3.2)), ('c', [3.02, .36, 2.13], (1, .35, -.12), 1, (3, 2), dict(persp=85, dist=3.2)), ('d', [2.78, .28, 2.26], (.55, 1, .15), 1, (3, 2), dict(persp=85, dist=1.5))],
 'around': [('r', [-.3, 0, 1.3], (-1, .0, .08), 1, (2, 2), dict(persp=85, dist=7)), ('rq', [-.4, 0, 1.3], (-1, .8, .12), 1, (3, 2), dict(persp=85, dist=9)), ('under', [.4, 0, 1.2], (.5, 1, -.45), 2.9, (2, 2)), ('chest', [1.6, 0, 1.6], (1, .5, .0), 1, (2, 2), dict(persp=85, dist=5)), ('top', [.2, 0, 1.5], (-.25, .15, 1), 5.4, (3, 2))],
 '1a_n': [('side', [-.62, 0, 1.33], (0, 1, .0), 1, (6, 2.1), dict(persp=120, dist=30, light=.62)), ('front', [1.0, 0, 1.36], (1, 0, .04), 1, (2, 2.4), dict(persp=120, dist=11.5, light=.8)), ('rear', [-.8, 0, 1.36], (-1, 0, .06), 1, (2, 2.4), dict(persp=120, dist=11.5, light=.6)), ('top', [-.62, 0, 1.3], (0, .0001, 1), 9.2, (6, 1.0))],
 '1a_p': [('q', [.05, .1, 1.18], (.62, 1, .16), 1, (6, 3.0), dict(persp=75, dist=17.5)), ('rq', [-.75, .0, 1.25], (-1, -.62, .16), 1, (3, 2.4), dict(persp=85, dist=14.5, light=.62, key=1)), ('hips', [-.35, 0, 1.2], (-1, .0, .06), 1, (2, 2.4), dict(persp=85, dist=5.6, light=.42)), ('hipq', [-.35, 0, 1.2], (-1, -.8, .10), 1, (3, 2.4), dict(persp=85, dist=6.2, light=.5, key=1)), ('head', [3.00, .33, 2.16], (.55, 1, .06), 1, (3, 2.4), dict(persp=85, dist=3.4))],
 'hipx': [('r', [-.4, 0, 1.25], (-1, .0, .08), 2.5, (2, 2)), ('rq', [-.4, 0, 1.25], (-1, .75, .12), 2.9, (2, 2)), ('rq2', [-.3, 0, 1.25], (-1, -.4, .05), 2.7, (2, 2))],
 'port2': [('a', [3.02, 0, 2.13], (.10, 1, .02), 1, (3, 2), dict(persp=85, dist=3.3)), ('b', [3.02, 0, 2.13], (1, .75, .12), 1, (3, 2), dict(persp=85, dist=3.2)), ('t', [3.0, 0, 2.2], (.25, .3, 1), 1, (3, 2), dict(persp=85, dist=3.4)), ('f', [3.02, 0, 2.13], (1, .12, -.02), 1, (3, 2), dict(persp=85, dist=2.6))],
 'trex': [('t', [-.35, .1, 1.18], (.55, 1, .13), 1, (4, 2.1), dict(persp=75, dist=19)), ('fl', [.7, .3, 1.6], (.35, 1, .1), 1, (2, 2), dict(persp=85, dist=4)), ('ta', [-2.6, .0, 1.65], (.2, 1, .1), 1, (2, 2), dict(persp=85, dist=6)), ('ft', [.2, .27, .45], (.8, 1, .25), 1, (2, 2), dict(persp=85, dist=3.4)), ('hn', [1.5, .25, .95], (.6, 1, .05), 1, (2, 2), dict(persp=85, dist=3))],
 'hero': [('hero', [.05, .1, 1.18], (.62, 1, .16), 1, (6, 3.2), dict(persp=75, dist=17.5)), ('hero2', [2.65, .45, 2.12], (.95, 1, .05), 1, (3, 2.4), dict(persp=85, dist=4.6)), ('herorear', [-.5, 0, 1.15], (-1, .62, .22), 1, (3, 2.4), dict(persp=85, dist=14))],
 'skin': [('flank', [.9, 0, 1.6], (.2, 1, .2), 1.0, (2, 2)), ('back', [.2, 0, 2.1], (.2, .8, 1), 1.2, (2, 2)), ('neck', [2.3, 0, 2.2], (.3, 1, .1), 1.0, (2, 2)), ('foot', [.2, .3, .25], (.8, 1, .4), .8, (2, 2)), ('hand', [1.5, .3, .85], (.6, 1, .1), .75, (2, 2)), ('thigh', [.15, 0, 1.3], (.1, 1, .1), 1.1, (2, 2))],
 'foot': [('side', [.1, .3, .35], (0, 1, .1), 1.2, (2, 2)), ('q', [.1, .3, .3], (1, .7, .5), 1.1, (2, 2)), ('front', [.1, .3, .3], (1, 0, .2), 1.0, (2, 2))],
 'hand': [('side', [1.35, .3, 1.0], (0, 1, .0), 1.2, (2, 2)), ('q', [1.35, .2, 1.0], (1, .8, .1), 1.2, (2, 2)), ('front', [1.35, 0, 1.1], (1, 0, 0), 1.3, (2, 2))],
}
if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('mesh', nargs='+'); a.add_argument('--set', default='body'); a.add_argument('--px', type=int, default=300)
    a.add_argument('--only', default=''); a.add_argument('--samples', type=int, default=20); a.add_argument('--color', action='store_true'); a.add_argument('--keep', default=''); a.add_argument('--studio', action='store_true')
    a = a.parse_args(); t = tempfile.mkdtemp(); vs = []
    for n, at, d, sc, (w, h), *ex in SETS[a.set]:
        if a.only and n not in a.only.split(','): continue
        vs.append(dict(out=f'{t}/{n}.png', at=at, dir=d, scale=sc, res=[int(w * a.px), int(h * a.px)], **(ex[0] if ex else {})))
    ms = [dict(npz=os.path.abspath(m.split(':')[0]), mat=(m.split(':') + ['clay'])[1]) for m in a.mesh]
    json.dump(dict(meshes=ms, views=vs, samples=a.samples, color=a.color, studio=a.studio), open(t + '/j.json', 'w'))
    here = os.path.dirname(os.path.abspath(__file__)); glb = a.mesh[0].endswith('.glb') or a.mesh[0].endswith('.glb+pose')
    r = subprocess.run([BL, '-b', '-P', os.path.join(here, 'glbshot.py'), '--', os.path.abspath(a.mesh[0].replace('+pose', '')), t + '/j.json', '1' if a.mesh[0].endswith('+pose') else '0', t] if glb
                       else [BL, '-b', '-P', os.path.join(here, 'render.py'), '--', t + '/j.json'], capture_output=True, text=True)
    print(*[l for l in r.stdout.split('\n') if l.startswith('>>')])
    if 'Error' in r.stdout + r.stderr: print((r.stdout + r.stderr)[-1500:])
    ims = [Image.open(v['out']).convert('RGB') for v in vs]
    W = a.px * 6; rows, x, cur = [], 0, []
    for i in ims:
        if x + i.width > W and cur: rows.append(cur); cur, x = [], 0
        cur.append(i); x += i.width
    rows.append(cur)
    sh = Image.new('RGB', (max(sum(i.width for i in r) for r in rows), sum(max(i.height for i in r) for r in rows)), (90, 90, 92)); y = 0
    for r in rows:
        x = 0
        for i in r: sh.paste(i, (x, y)); x += i.width
        y += max(i.height for i in r)
    sh.save(a.out)
    if a.keep:
        for v in vs: Image.open(v['out']).convert('RGB').save(a.keep + os.path.basename(v['out']))
