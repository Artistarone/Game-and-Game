import sys; sys.path.insert(0,'/home/user/film')
from compose import *
H=pickle.load(open('/home/user/film/models/human.pkl','rb')); high,unit=H['high'],H['unit']
W_,H_=3200,1800; s=paper(W_,H_)
k=.90; vh,vw=int(1400*k),int(1000*k); top=330
ys=[project((0,high-unit*i,0),(0,1.15,8.4),(0,.96,0),14.6,vh,vw)[1]+top for i in range(10)]
lines=Image.new('RGB',(W_,H_),'white'); d=ImageDraw.Draw(lines)
x0,x1=190,2330
for i,y in enumerate(ys):
    pencil(d,(x0-60,y),(x1,y),4 if i in (0,9) else 3,SOFT if i in (0,9) else (176,152,126),dash=None if i in (0,9) else (3,2))
d.line([(x0,ys[0]),(x0,ys[9])],fill=INK,width=5)
for i in range(10): d.line([(x0-26,ys[i]),(x0+26,ys[i])],fill=INK,width=5)
for i in range(9):
    t=str(i+1); f=font(44,'SemiBold'); d.text((x0-74,(ys[i]+ys[i+1])/2),t,fill=INK,font=f,anchor='mm')
# where a figure stands the lines stop, as if drawn round it
views=[('v_front',498),('v_hero',1098),('v_back',1672),('v_side',2130)]
pics={}
for n,x in views:
    im=Image.open(SH+n+'.png').convert('RGB').resize((vw,vh),Image.LANCZOS); pics[n]=im
    a=np.asarray(im).astype(int); m=(a.min(2)<190)&(a.max(2)-a.min(2)>-1); m[int(vh*.955):]=False
    from scipy import ndimage as nd
    mm=nd.binary_dilation(nd.binary_fill_holes(nd.binary_opening(m,iterations=2)),iterations=9)
    L=np.asarray(lines).copy(); X=x-vw//2; sub=L[top:top+vh,max(0,X):X+vw]; mk=mm[:, max(0,-X):][:, :sub.shape[1]]; sub[mk]=255; lines=Image.fromarray(L)
lay(s,lines,0,0)
for n,x in views: lay(s,pics[n],x-vw//2,top)
out=Image.fromarray(np.clip(s,0,255).astype('u1')); d=ImageDraw.Draw(out)
for n,x,t in ((0,498,'앞'),(1,1098,'기본 자세'),(2,1672,'뒤'),(3,2130,'옆')): d.text((x,1680),t,fill=INK,font=font(46),anchor='mm')
d.text((130,120),'주인공 스타일 시안',fill=INK,font=font(84,'Bold'),anchor='lm'); d.text((915,128),'9등신, 카툰풍',fill=SOFT,font=font(54),anchor='lm')
s=np.asarray(out).astype(float).copy()
def box(name,x,y,w,h,crop,label):
    im=Image.open(SH+name+'.png').convert('RGB').crop(crop).resize((w,h),Image.LANCZOS); lay(s,im,x,y)
    fr=Image.new('RGB',(W_,H_),'white'); q=ImageDraw.Draw(fr)
    for g in (0,9):
        for a,b in (((x-g,y-g),(x+w+g,y-g)),((x+w+g,y-g),(x+w+g,y+h+g)),((x+w+g,y+h+g),(x-g,y+h+g)),((x-g,y+h+g),(x-g,y-g))): pencil(q,a,b,4 if g else 3,INK if g else SOFT)
    lay(s,fr,0,0); return (x+w/2,y+h+52,label)
L=[box('v_face',2440,130,640,690,(130,470,1870,470+int(1740*690/640)),'얼굴'),box('v_run',2440,955,640,670,(0,430,2000,430+int(2000*670/640)),'달리기')]
out=Image.fromarray(np.clip(s,0,255).astype('u1')); d=ImageDraw.Draw(out)
for x,y,t in L: d.text((x,y),t,fill=INK,font=font(46),anchor='mm')
out.save(sys.argv[1] if len(sys.argv)>1 else '/tmp/person.png'); print(out.size,[round(y) for y in ys])
