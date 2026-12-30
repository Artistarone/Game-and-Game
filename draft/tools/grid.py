import sys,glob
from PIL import Image
f=sorted(glob.glob(sys.argv[1]+'/f*.png')); c=int(sys.argv[3]) if len(sys.argv)>3 else 2; W=int(sys.argv[4]) if len(sys.argv)>4 else 960
im=[Image.open(x).convert('RGB') for x in f]; w,h=im[0].size; H=h*W//w; r=(len(im)+c-1)//c; o=Image.new('RGB',(W*c,H*r))
for i,a in enumerate(im): o.paste(a.resize((W,H),Image.LANCZOS),(W*(i%c),H*(i//c)))
o.save(sys.argv[2]); print(len(f),o.size)
