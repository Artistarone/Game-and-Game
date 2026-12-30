# reads single files out of a large zip on a server, without fetching the rest
import io, sys, ssl, os, zipfile, urllib.request
class Far(io.RawIOBase):
    def __init__(s, url):
        r = urllib.request.urlopen(urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'curl/8'})); s.url = r.geturl(); s.n = int(r.headers['Content-Length']); s.p = 0
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.p
    def seek(s, o, w=0): s.p = o if w == 0 else (s.p + o if w == 1 else s.n + o); return s.p
    def read(s, n=-1):
        n = s.n - s.p if n < 0 else min(n, s.n - s.p)
        if n <= 0: return b''
        r = urllib.request.urlopen(urllib.request.Request(s.url, headers={'Range': f'bytes={s.p}-{s.p + n - 1}', 'User-Agent': 'curl/8'})); d = r.read(); s.p += len(d); return d
    def readinto(s, b): d = s.read(len(b)); b[:len(d)] = d; return len(d)
f = Far(sys.argv[1]); print('size', f.n); z = zipfile.ZipFile(io.BufferedReader(f, 1 << 20))
if len(sys.argv) < 3: [print(i.filename, i.file_size, i.compress_size) for i in z.infolist()]
else:
    for n in sys.argv[3:]:
        with z.open(n) as a, open(os.path.join(sys.argv[2], os.path.basename(n)), 'wb') as b:
            while d := a.read(1 << 22): b.write(d)
        print('ok', n)
