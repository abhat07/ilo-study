"""Render a set of named views and tile them. python shot.py sheet.png mesh.npz[:mat] ... --set head|body --px 700"""
import sys, json, subprocess, argparse, os, tempfile
from PIL import Image
BL = '/Applications/Blender.app/Contents/MacOS/Blender'
if __name__ == '__main__':
    from views import SETS
    a = argparse.ArgumentParser(); a.add_argument('out'); a.add_argument('mesh', nargs='+'); a.add_argument('--set', default='body'); a.add_argument('--px', type=int, default=300)
    a.add_argument('--only', default=''); a.add_argument('--samples', type=int, default=20); a.add_argument('--color', action='store_true'); a.add_argument('--keep', default=''); a.add_argument('--studio', action='store_true')
    a = a.parse_args(); a.mesh = [m for m in a.mesh if not m.split(':')[0].endswith('.npz') or os.path.exists(m.split(':')[0])]; t = tempfile.mkdtemp(); vs = []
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
