import sys
from PIL import Image
out,cols,*fs=sys.argv[1:]; cols=int(cols)
a=[Image.open(f).convert('RGB') for f in fs]; w,h=a[0].size; r=(len(a)+cols-1)//cols
s=min(1,2000/(w*cols),2400/(h*r)); w2,h2=int(w*s),int(h*s)
im=Image.new('RGB',(w2*cols,h2*r)); [im.paste(x.resize((w2,h2),Image.LANCZOS),((i%cols)*w2,(i//cols)*h2)) for i,x in enumerate(a)]
im.save(out)
