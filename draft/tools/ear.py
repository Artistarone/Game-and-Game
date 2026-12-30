import sys,wave,numpy as np
from scipy.signal import stft
from PIL import Image,ImageDraw
w=wave.open(sys.argv[1]); y=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,w.getnchannels()).astype(float)/32768; m=y.mean(1); sr=w.getframerate()
f,t,Z=stft(m,sr,nperseg=8192,noverlap=8192-960); P=np.abs(Z)**2
e=[31,45,63,90,125,180,250,355,500,710,1000,1400,2000,2800,4000,5600,8000,11000,16000]
print('band dB', {e[i]: round(10*np.log10(P[(f>=e[i])&(f<e[i+1])].sum(0).mean()+1e-12)) for i in range(len(e)-1)})
g=np.geomspace(40,9000,420); L=np.stack([np.interp(g,f,P[:,i]) for i in range(P.shape[1])],1); D=10*np.log10(L*g[:,None]+1e-9); D=np.clip((D-D.max()+62)/62,0,1); im=Image.fromarray((D[::-1]*255).astype('uint8')).resize((1500,520)); d=ImageDraw.Draw(im)
for hz in (50,100,200,400,800,1600,3200,6400): yy=520-520*np.log(hz/40)/np.log(9000/40); d.text((2,yy-6),str(hz),fill=255); d.line((28,yy,1500,yy),fill=70)
for s in range(int(len(m)/sr)+1): d.text((s*1500*sr/len(m),506),str(s),fill=255)
im.save(sys.argv[2])
