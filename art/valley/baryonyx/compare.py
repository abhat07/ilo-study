"""Side-by-side sheet against the user's references: python compare.py REVIEWDIR MATCHDIR DOCSDIR "facts line" (review pictures only, never shipped)."""
import sys
from PIL import Image, ImageDraw
R, M, D, facts = sys.argv[1:]; o = lambda n: Image.open(n).convert('RGB'); B = f'{D}/valley-refs/baryonyx/'
W = Image.new('RGB', (2000, 3010), (242, 240, 235)); d = ImageDraw.Draw(W); T = lambda x, y, s, z=26: d.text((x, y), s, fill=(50, 48, 45), font_size=z)
T(18, 14, 'First paint pass, shape not yet approved', 34); T(18, 58, facts)
W.paste(o(f'{D}/valley-refs/finish/trex-figurine.png').crop((0, 200, 942, 690)).resize((996, 518), 3), (0, 100)); W.paste(o(f'{R}/1B-detail-t.png').resize((996, 523), 3), (1004, 100))
for i, n in enumerate(('fl', 'ta', 'ft', 'hn')): W.paste(o(f'{R}/1B-detail-{n}.png').resize((494, 494), 3), (i * 502, 631))
T(18, 1140, 'Same camera as your picture 2, then picture 4')
W.paste(o(B + '2-figure-front-three-quarter.png').resize((700, 700), 3), (150, 1180)); W.paste(o(f'{M}/m2.png').resize((700, 700), 3), (1080, 1180))
W.paste(o(B + '4-wetland-painting-side.png').resize((996, 498), 3), (0, 1890)); W.paste(o(f'{M}/m4.png').resize((996, 498), 3), (1004, 1890))
q = o(f'{R}/1B-q.png'); w = q.resize((150, round(150 * q.height / q.width)), 1)
T(18, 2405, 'Valley size, 150 pixels long, then enlarged'); W.paste(w, (20, 2450)); W.paste(w.resize((600, w.height * 4), 0), (200, 2450))
T(840, 2405, 'References used'); x = 840
for i, f in enumerate(('1-collecta-figure-side', '2-figure-front-three-quarter', '3-nest-sculpture-front', '4-wetland-painting-side', '5-turquoise-face-three-quarter', '6-proportion-drawings-side', '7-fishing-painting', '8-jurassic-world-drawing-side')):
    i_ = o(B + f + '.png'); i_.thumbnail((280, 190)); W.paste(i_, (840 + (i % 4) * 288, 2450 + (i // 4) * 205))
T(840, 2870, 'Also: Hartman skeletal (outline), Suchomimus skull and mount photos, Henderson 2018 (top view widths)', 22)
W.save(f'{R}/1B-compare.png')
