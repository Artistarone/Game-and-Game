import sys; sys.path.insert(0,'/home/user/film')
from compose import *
W_,H_=3200,1800; s=paper(W_,H_,7); PX=456.; GROUND=1570
def put(name,cam,look,fov,left,fade=None,below=0):
    im=Image.open(SH+name+'.png').convert('RGB'); w,h=im.size; m=2*math.dist(cam,look)*math.tan(math.radians(fov/2)); k=PX*m/h; vh,vw=int(h*k),int(w*k); im=im.resize((vw,vh),Image.LANCZOS)
    gy=project((0,0,0),cam,look,fov,vh,vw)[1]; y=int(GROUND-gy)
    if fade:
        a=np.asarray(im).astype(float); x=np.arange(vw)+left; t=np.clip((x-fade[0])/(fade[1]-fade[0]),0,1)[None,:,None]; t=np.where((np.arange(vh)+y<below)[:,None,None],1.,t); im=Image.fromarray((255-(255-a)*t).astype('u1'))
    if 0:
        a=np.asarray(im).astype(float); x=np.arange(vw)+left; t=np.clip((x-fade[0])/(fade[1]-fade[0]),0,1)[None,:,None]; im=Image.fromarray((255-(255-a)*t).astype('u1'))
    lay(s,im,left,y); return vw,vh
put('m_ride',(7.0,1.9,8.2),(.02,1.36,.10),16.2,-190,(30,170))
put('m_side',(10.6,1.5,.12),(0,1.16,.10),15.4,812,(2312,2130),1445)
def box(name,x,y,w,h,label,top=.5):
    global s
    im=Image.open(SH+name+'.png').convert('RGB'); W,H=im.size; r=w/h; cw,ch=(W,int(W/r)) if W/r<=H else (int(H*r),H); x0,y0=(W-cw)//2,int((H-ch)*top); im=im.crop((x0,y0,x0+cw,y0+ch)).resize((w,h),Image.LANCZOS); lay(s,im,x,y)
    fr=Image.new('RGB',(W_,H_),'white'); q=ImageDraw.Draw(fr)
    for g in (0,9):
        for a,b in (((x-g,y-g),(x+w+g,y-g)),((x+w+g,y-g),(x+w+g,y+h+g)),((x+w+g,y+h+g),(x-g,y+h+g)),((x-g,y+h+g),(x-g,y-g))): pencil(q,a,b,4 if g else 3,INK if g else SOFT)
    lay(s,fr,0,0); return (x+w/2,y+h+52,label)
L=[box('m_face',2440,130,640,690,'얼굴'),box('m_back',2440,955,640,670,'뒤')]
out=Image.fromarray(np.clip(s,0,255).astype('u1')); d=ImageDraw.Draw(out)
for x,y,t in L+[(540,1690,'탄 모습'),(1620,1690,'옆')]: d.text((x,y),t,fill=INK,font=font(46),anchor='mm')
d.text((130,120),'말 스타일 시안',fill=INK,font=font(84,'Bold'),anchor='lm'); d.text((700,128),'주인공과 같은 카툰풍',fill=SOFT,font=font(54),anchor='lm')
out.save(sys.argv[1]); print(out.size)
