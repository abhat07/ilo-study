"""The raised neck against the drawing, and at the ends of its range: python raised.py GREY_DIR OUTLINE.npy OUT"""
import sys, os, subprocess
g, sil, out = sys.argv[1:]; run = lambda *a: subprocess.run([sys.executable, *a], check=True)
run('pose.py', g, f'{out}/r1', 'yaw=0', 'roll=0', 'tail=0', 'step=0'); run('../shared/overlay.py', f'{out}/r1/skin.npz', sil, f'{out}/raised.png')
for n, a in (('r2', ['yaw=30', 'pitch=-10', 'lift=1']), ('r3', ['yaw=-30', 'pitch=8', 'lift=0'])): run('pose.py', g, f'{out}/{n}', *a)
for q in [subprocess.Popen([sys.executable, '../shared/peek.py', f'{out}/{n}.jpg', f'{out}/{n}', '--set', 'neck', '--px', '200']) for n in ('r1', 'r2', 'r3')]: q.wait()
