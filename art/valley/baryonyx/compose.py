"""Label and tile saved views: python compose.py OUT.png TITLE WIDTH row1img:label,row1img:label row2..."""
import sys
from PIL import Image, ImageDraw
out, title, W = sys.argv[1], sys.argv[2], int(sys.argv[3])
rows = []
for r in sys.argv[4:]:
    ims = [(Image.open(p.split('::')[0]).convert('RGB'), p.split('::')[1]) for p in r.split(',,')]
    k = (W - 8 * (len(ims) - 1)) / sum(i.width / i.height for i, _ in ims)
    rows.append([(i.resize((round(i.width / i.height * k), round(k)), 3), l) for i, l in ims])
H = 70 + sum(r[0][0].height + 8 for r in rows)
S = Image.new('RGB', (W, H), (242, 240, 235)); d = ImageDraw.Draw(S); d.text((18, 14), title, fill=(50, 48, 45), font_size=34); y = 70
for r in rows:
    x = 0
    for i, l in r:
        S.paste(i, (x, y)); d.text((x + 14, y + 10), l, fill=(30, 30, 30) if sum(i.getpixel((20, 20))) > 330 else (240, 240, 240), font_size=26); x += i.width + 8
    y += r[0][0].height + 8
S.save(out)
