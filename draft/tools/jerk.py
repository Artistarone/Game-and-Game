import sys, numpy as np
N=["WAKE","FOOT","AIR","GRAB","BUCK","RIDE","TUMBLE","RISE"]; a=np.loadtxt(sys.argv[1],delimiter=','); t=a[:,0]; dt=np.median(np.diff(t)); st=a[:,1].astype(int)
for n,c in (('camera',slice(3,6)),('hips',slice(6,9)),('head',slice(9,12))):
    p=a[:,c]; v=np.diff(p,axis=0)/dt; ac=np.linalg.norm(np.diff(v,axis=0),axis=1)/dt; o=np.argsort(-ac); seen=[]; out=[]
    for i in o:
        if all(abs(i-j)>12 for j in seen): seen.append(i); out.append(f'{t[i+1]:.2f}s {N[st[i+1]]} {ac[i]:.0f}')
        if len(out)>=9: break
    print(n,'m/s2 median',np.median(ac).round(1),'99%',np.percentile(ac,99).round(0),'| worst:', '; '.join(out))
y=np.unwrap(a[:,12]); w=np.abs(np.diff(y))/dt; print('camera turn deg/s 99%',np.degrees(np.percentile(w,99)).round(0),'max',np.degrees(w.max()).round(0),'at',t[w.argmax()])
