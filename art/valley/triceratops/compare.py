"""Side-by-side sheet against the figurine and the approved Baryonyx: python compare.py SHEETDIR FIGURINE OUT "facts line" (review picture only, never shipped)."""
import sys
from PIL import Image, ImageDraw
R, fig, out, facts = sys.argv[1:]; o = lambda n: Image.open(n).convert('RGB'); fit = lambda i, w: i.resize((w, round(i.height * w / i.width)), 3)
W = Image.new('RGB', (2000, 2500), (242, 240, 235)); d = ImageDraw.Draw(W); T = lambda x, y, s, z=26: d.text((x, y), s, fill=(50, 48, 45), font_size=z)
T(18, 14, 'Triceratops 3A beside the finish target and the Baryonyx', 34); T(18, 58, facts)
W.paste(o(fig).crop((0, 200, 942, 690)).resize((996, 518), 3), (0, 100)); D = o(f'{R}/3A-detail.png'); w = D.width // 2
W.paste(D.crop((w, 0, 2 * w, round(w * 2 / 3))).resize((996, 664), 3).crop((0, 70, 996, 588)), (1004, 100))
T(18, 632, 'Same studio (not to the same scale); Baryonyx is its approved stage 1 picture'); B = o(f'{R}/bary.png'); b = B; q = o(f'{R}/3A-q.png')
W.paste(fit(q, 996), (0, 670)); W.paste(fit(b, 996), (1004, 670))
T(18, 1235, 'Seen from above, roughly as in the valley'); W.paste(fit(o(f'{R}/3A-high.png'), 2000).crop((0, 0, 2000, 660)), (0, 1275))
T(18, 1955, 'Valley size, 150 pixels long, then enlarged'); s = fit(q, 150); s2 = fit(b, 150)
W.paste(s, (20, 2000)); W.paste(s.resize((s.width * 5, s.height * 5), 0), (190, 2000)); W.paste(s2, (1010, 2000)); W.paste(s2.resize((s2.width * 5, s2.height * 5), 0), (1180, 2000))
W.save(out)
