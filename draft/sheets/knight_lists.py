"""lists of pictures for the sheet of the knight: b_ the four views, g_ the gear, his helmet and his face"""
import json, os, sys, numpy as np
K=1/210.; F='/home/user/film/lists'; os.makedirs(F,exist_ok=True)
M='/home/user/film/models/'
def near(name,glb,at,az,el,hgt,size,sun,pose='pose',k=3,ink=(3.9,1.8),over=1):
    """a close picture round a place in metres"""
    dist=8.; a,e=np.radians(az),np.radians(el); d=np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)])*dist; C=np.array(at)+d
    json.dump(dict(size=size,over=over,out='/home/user/film/shots',shots=[dict(name=name,cam=[float(x) for x in C],look=[float(x) for x in at],fov=float(np.degrees(2*np.arctan(hgt/2/dist))),sun=sun,ink=list(ink),edge=.28,floor=False,things=[dict(glb=glb,anim=pose,t=0)])]),open(f'{F}/{name}.json','w'))
B=2 if len(sys.argv)<2 else int(sys.argv[1]); PX=3200/1344.
def big(name,glb,az,sun,w,h,mid,cx=0.):
    size=(round(w*PX),round(h*PX)); a=np.radians(az); dist=14.; L=np.array([cx*np.cos(a)*K,mid*K,-cx*np.sin(a)*K]); C=L+np.array([np.sin(a),0,np.cos(a)])*dist
    json.dump(dict(size=size,over=B,out='/home/user/film/shots',shots=[dict(name=name,cam=[float(x) for x in C],look=[float(x) for x in L],fov=float(np.degrees(2*np.arctan(size[1]/PX*K/2/dist))),sun=sun,ink=[3.6,1.6],edge=.28,floor=False,things=[dict(glb=glb,anim='pose',t=0)])]),open(f'{F}/{name}.json','w'))
big('b_front',M+'knight_front.glb',0,[-35,42],400,480,222); big('b_side',M+'knight_side.glb',88,[58,42],300,480,222); big('b_back',M+'knight_back.glb',180,[145,42],330,480,222); big('b_hero',M+'knight_hero.glb',-22,[-57,42],360,480,222,10)
near('g_helmet',M+'kg_helmet.glb',(0,1.835,.02),30,8,.74,(480,480),[-8,42],ink=(3.1,1.4),over=B)
near('g_shield',M+'kg_shield.glb',(0,-.005,0),0,0,.62,(300,330),[-35,42],ink=(2.6,1.2),over=B)
near('g_belt',M+'kg_belt.glb',(.03,1.03,.05),14,22,.56,(440,320),[-25,48],ink=(2.6,1.2),over=B)
near('g_arm',M+'kg_arm.glb',(.50,1.02,.02),62,0,.80,(360,420),[27,42],ink=(2.6,1.2),over=B)
near('g_sword',M+'kg_sword.glb',(-.462+.33,.80,.0),0,0,.40,(1040,280),[-35,42],pose='pose',ink=(2.6,1.2),over=B)
near('g_man',M+'man.glb',(0,1.655,.05),0,0,.42,(480,520),[-16,34],pose='pose',ink=(3.4,1.3),over=B)
