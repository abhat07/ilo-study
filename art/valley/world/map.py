"""Draw the valley from above, from the same numbers the page uses.   map.sh FOLDER"""
import json,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont
D=sys.argv[1]; m=json.load(open(D+'/map.json')); K=m['K']; a=np.fromfile(D+'/map.bin',np.float32).reshape(m['h'],m['w'],6); y,d,sand,rock,leave,deep=[a[...,i] for i in range(6)]
def mix(c,e,t): return c*(1-t[...,None])+np.array(e,float)*t[...,None]
c=np.zeros(a.shape[:2]+(3,))+[176,170,140]; c=mix(c,[226,208,164],np.clip(sand,0,1)); c=mix(c,[150,132,112],np.clip(rock,0,1)*.8)
gz,gx=np.gradient(y); c*=np.clip(1+(-gx*.5-gz*.35)*.25,.55,1.35)[...,None]
wet=(d<0); c[wet]=mix(np.zeros_like(c)+[128,178,190],[24,62,96],np.clip(deep/14,0,1)**.6)[wet]
Z=2; im=Image.fromarray(np.clip(c,0,255).astype('uint8')).resize((m['w']*Z,m['h']*Z),Image.BICUBIC); g=ImageDraw.Draw(im,'RGBA'); S=Z/K
at=lambda x,z:((x-m['X0'])*S,(z-m['Z0'])*S)
F=lambda n:ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',n)
col=dict(conifer=(38,72,46,235),treefern=(70,120,60,220),cycad=(96,130,50,230),fern=(104,142,74,120),horsetail=(80,150,90,170),snag=(70,60,50,255),log=(70,60,50,255)); r=dict(conifer=2.4,treefern=1.6,cycad=1.4,fern=.6,horsetail=.6,snag=2,log=2)
for k in ('fern','horsetail','cycad','treefern','conifer','snag','log'):
    for q in m['plants']:
        if q[0]==k: X,Y=at(q[1],q[2]); R=r[k]; g.ellipse((X-R,Y-R,X+R,Y+R),fill=col[k])
L=m['limits']; g.line([at(p['x'],p['z0']) for p in L]+[at(p['x'],p['z1']) for p in L[::-1]]+[at(L[0]['x'],L[0]['z0'])],fill=(255,255,255,230),width=3)
for t in m['routes']: g.line([at(*p) for p in t['pts']],fill=(214,84,50,255) if t['y']==0 else (250,214,90,255),width=2)
import math
for p in m['places']:
    x,z=p['at']; h=p['head']; f,b=p['size']['front'],p['size']['back']; g.line([at(x-math.cos(h)*b,z+math.sin(h)*b),at(x+math.cos(h)*f,z-math.sin(h)*f)],fill=(120,20,20,255),width=4)
seen=set()
for p in m['places']:
    if p['kind'] in seen: continue
    seen.add(p['kind']); X,Y=at(*p['at']); u,v=dict(diplodocus=(-20,8),stegosaurus=(-105,-18),tanystropheus=(-40,8)).get(p['kind'],(8,-18)); g.text((X+u,Y+v),p['kind'].capitalize(),font=F(15),fill=(60,8,8,255),stroke_width=3,stroke_fill=(255,255,255,210))
for n,(x,z,R) in m['marks'].items():
    X,Y=at(x,z); R*=S; g.ellipse((X-R,Y-R,X+R,Y+R),outline=(90,40,140,255),width=3); g.text((X-R,Y-R-20),n.capitalize(),font=F(16),fill=(80,30,130,255),stroke_width=3,stroke_fill=(255,255,255,220))
for s in m['stops']: X,Y=at(s['x'],s['z']); g.text((X,at(0,150)[1]),s['name'],font=F(34),fill=(20,20,20,255),anchor='mm',stroke_width=5,stroke_fill=(255,255,255,235)); g.ellipse((X-6,Y-6,X+6,Y+6),fill=(255,255,255,255),outline=(0,0,0,255),width=2)
W,H=im.size; g.rectangle((20,H-92,1040,H-14),fill=(255,255,255,225)); g.text((34,H-84),'White line: where the camera can point (it always looks up the page).   Red: walking routes.   Yellow: swimming and flying.   Purple: landmarks.',font=F(15),fill=(20,20,20,255)); g.line((34,H-40,34+100*S,H-40),fill=(0,0,0,255),width=4); g.text((44+100*S,H-50),'100 metres',font=F(17),fill=(20,20,20,255))
im.save(D+'/map.png'); im.convert('RGB').resize((W*1500//W,H*1500//W)).save(D+'/map-small.jpg',quality=88); print(im.size)
