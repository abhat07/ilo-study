import sys
from PIL import Image
D,o,kind=sys.argv[1:]; W=Image.new('RGB',(2048,1024))
for k,n in enumerate(('body','head')): W.paste(Image.open(f'{D}/{n}_{kind}.png').convert('RGB').resize((1024,1024)),(k*1024,0))
W.save(o)
