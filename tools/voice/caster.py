"""The game master of BRAWLKAI 3D: an arena announcer. The voice model Kokoro-82M (Apache-2.0) reads a line, and this file directs it:
the energy of a live commentator: fast, loud, the pitch jumps on the words that count, a big chest (an octave below him), drive, the hall, and the crowd.
Used by make-voice.py. It needs two files in ./model-cache (git-ignored), see make-voice.py."""
import os, numpy as np, onnxruntime as ort, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly, fftconvolve, resample
from kokoro_onnx import Kokoro
SR=24000
HERE=os.path.dirname(os.path.abspath(__file__)); M=os.path.join(HERE,'model-cache')
def _doors():
    """Two copies of the model: `look` shows the length of every sound, the pitch and the energy; `act` takes a new pitch and energy."""
    import onnx
    from onnx import helper as H, TensorProto as T
    for name,override in(('look',False),('act',True)):
        if os.path.exists(f'{M}/{name}.onnx'): continue
        m=onnx.load(f'{M}/kokoro-v1.0.onnx'); g=m.graph
        def ins(out,nodes,new):
            for n in g.node:
                for k,i in enumerate(n.input):
                    if i==out and n not in nodes: n.input[k]=new
            at=max(i for i,n in enumerate(g.node) if out in n.output)+1
            for j,n in enumerate(nodes): g.node.insert(at+j,n)
        d='/encoder/Clip_output_0'; f,e='/encoder/Squeeze_output_0','/encoder/Squeeze_1_output_0'; info=H.make_tensor_value_info
        g.initializer.append(H.make_tensor('one_f',T.FLOAT,[],[1.0]))
        ins(d,[H.make_node('Mul',[d,'dur_mul'],['dm']),H.make_node('Round',['dm'],['dr']),H.make_node('Max',['dr','one_f'],['dur_out'])],'dur_out')
        g.input.append(info('dur_mul',T.FLOAT,None)); g.output.append(info('dur_out',T.FLOAT,None))
        if override:
            ins(f,[H.make_node('Identity',['f0_in'],['f0_use'])],'f0_use'); ins(e,[H.make_node('Identity',['n_in'],['n_use'])],'n_use')
            g.input.append(info('f0_in',T.FLOAT,None)); g.input.append(info('n_in',T.FLOAT,None))
        else: g.output.append(info(f,T.FLOAT,None)); g.output.append(info(e,T.FLOAT,None))
        onnx.save(m,f'{M}/{name}.onnx')
_doors()
_k=Kokoro(f'{M}/kokoro-v1.0.onnx',f'{M}/voices-v1.0.bin')
_v=np.load(f'{M}/voices-v1.0.bin')
_so=ort.SessionOptions(); _so.intra_op_num_threads=2
LOOK=ort.InferenceSession(f'{M}/look.onnx',_so); ACT=ort.InferenceSession(f'{M}/act.onnx',_so)
# how long the stressed vowel is, 1 = as the model says it
LONG={'':0.84,'hit':0.96,'up':0.98,'down':1.05,'name':1.12}
MIX={'am_adam':.55,'am_fenrir':.45}
VOW=set('aɑɐɒæəɚɛɜɝiɪoɔuʊʌeAIOWYᵊ')
DEEP=1.06   # spoken a little higher and faster, and then played slower: a bigger chest
WEAK={'the':'ðə','is':'ɪz','of':'ʌv','for':'fɔːɹ','a':'ɐ','to':'tə','in':'ɪn','by':'baɪ','on':'ɔn','are':'ɑːɹ','and':'ænd'}
def st(x): return 2**(x/12)

def speak(words, base=124, long=1.0, reach=1.0):
    """words: [(text, mark)]. mark: '' quick · 'up' the word that counts · 'hit' short and hard · 'down' the last word, it falls · 'name' a name, with the most weight"""
    text=' '.join(w for w,_ in words)
    ph=_k.tokenizer.phonemize(text,'en-us')
    groups=ph.split(' ')
    marks=[m for _,m in words]
    if len(groups)!=len(marks):   # two small words became one group
        groups=[WEAK.get(w.lower()) or _k.tokenizer.phonemize(w,'en-us').replace(' ','') for w,_ in words]; ph=' '.join(groups)
    tok=[]; own=[]
    for gi,g in enumerate(groups):
        for c in g+(' ' if gi<len(groups)-1 else ''):
            t=_k.tokenizer.tokenize(c)
            if t: tok+=t; own.append((gi,c))
    n=len(tok); ids=np.array([[0,*tok,0]],np.int64)
    style=sum(w*_v[v][min(n,509)] for v,w in MIX.items()).astype(np.float32)
    # No word is stretched: that sounds like a joke. The life comes from the pitch, the force and the pace. Only the stressed
    # vowel of a word that counts is a little longer than in normal speech, and the end of a name is cut short.
    mul=np.ones(n+2,np.float32)*0.86*long
    stress=False
    for i,(gi,c) in enumerate(own):
        m=marks[gi]
        if c in 'ˈˌ': stress=(c=='ˈ'); continue
        if c in VOW:
            mul[i+1]=(LONG[m] if stress else 0.84 if m else 0.8)*long
            stress=False
        elif c==' ': mul[i+1]=0.75
    one=np.array([1.0],np.float32)
    f0n,nn='/encoder/Squeeze_output_0','/encoder/Squeeze_1_output_0'
    names=[o.name for o in LOOK.get_outputs()]
    r=dict(zip(names,LOOK.run(None,{'tokens':ids,'style':style,'speed':one,'dur_mul':mul[None]})))
    dur=r['dur_out'].ravel().astype(int); f=r[f0n].ravel().copy(); e=r[nn].ravel().copy()
    # frames of each word
    at=np.concatenate([[0],np.cumsum(dur)])*2
    voiced=f>45; med=np.median(f[voiced])
    x=12*np.log2(np.maximum(f,30)/med)              # semitones around his middle
    k=np.hanning(9); k/=k.sum()
    x=np.clip(np.convolve(np.pad(x,4,'edge'),k,'valid')*1.75*reach,-9,10)   # his own melody, much bigger: this is the excitement
    aim=np.zeros_like(x); push=np.zeros_like(x)
    T=len(x)
    for gi,m in enumerate(marks):
        idx=[i for i,(g,c) in enumerate(own) if g==gi]
        a,b=at[idx[0]+1],at[idx[-1]+2]; L=max(1,b-a); u=np.arange(b-a)/L
        # a man who shouts into a microphone at the side of the cage: every word that counts jumps up
        if m=='up':   c=reach*4.5*np.minimum(1,u/0.15); p=.85
        elif m=='down': c=reach*(4.5*np.minimum(1,u/0.12)-7*np.maximum(0,(u-.35)/.65)); p=.85
        elif m=='name': c=reach*(7*np.minimum(1,u/0.12)-6*np.maximum(0,(u-.4)/.6)); p=1.05
        elif m=='hit': c=reach*(7.5*np.minimum(1,u/0.1)-3.0*u); p=1.05
        else: c=np.zeros(L); p=.35
        x[a:b]*=.7 if m else 1
        aim[a:b]=c; push[a:b]=p
    k=np.hanning(9); k/=k.sum()
    aim=np.convolve(np.pad(aim,4,'edge'),k,'valid'); push=np.convolve(np.pad(push,4,'edge'),k,'valid')
    new=base*DEEP*st(x+aim)
    new=np.clip(new,70,400)
    new=np.where(voiced,new,f)
    a=ACT.run(['audio'],{'tokens':ids,'style':style,'speed':one,'dur_mul':mul[None],'f0_in':new[None].astype(np.float32),'n_in':(e+push)[None].astype(np.float32)})[0].ravel()
    # play it slower: deeper throat
    a=resample(a,int(len(a)*DEEP))
    return a.astype(np.float64), dict(sec=len(a)/SR,f0=new[voiced]/DEEP,ph=ph)

def _bp(x,lo,hi,o=2): return sosfiltfilt(butter(o,[lo,hi],'band',fs=SR,output='sos'),x)
def _shelf(x,f,g,low=True):
    s=sosfiltfilt(butter(1,f,'low' if low else 'high',fs=SR,output='sos'),x); return x+s*(10**(g/20)-1)
def _peak(x,f,g,q=1.0):
    return x+_bp(x,f/2**(.5/q),f*2**(.5/q),1)*(10**(g/20)-1)
_r=np.random.default_rng(7)
def _hall(sec=.95,pre=.028):
    n=int(sec*SR); t=np.arange(n)/SR
    ir=_r.standard_normal(n)*10**(-3*t/sec); ir=sosfilt(butter(2,[180,3800],'band',fs=SR,output='sos'),ir)
    ir=np.concatenate([np.zeros(int(pre*SR)),ir]); return ir/np.sqrt((ir**2).sum())
HALL=_hall()

def arena(a, wet=.09):
    """The body and the hall: an octave under him, warm drive, presence, two echoes from the stands."""
    import subprocess
    a=a/np.abs(a).max()*.8
    i=np.where(np.abs(a)>.01)[0]; a=a[max(0,i[0]-240):i[-1]+720]
    sf.write('/tmp/_d.wav',a,SR)
    subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/_d.wav','-af','rubberband=pitch=0.5:transients=smooth:formant=shifted','/tmp/_s.wav'],check=True)
    sub,_=sf.read('/tmp/_s.wav'); sub=np.resize(np.pad(sub,(0,max(0,len(a)-len(sub)))),len(a))
    sub=sosfiltfilt(butter(3,[42,240],'band',fs=SR,output='sos'),sub)
    x=a+sub*.9
    x=sosfiltfilt(butter(2,48,'high',fs=SR,output='sos'),x)
    x=_shelf(x,170,4.5); x=_peak(x,360,-3.5); x=_peak(x,2700,6.5); x=_shelf(x,5200,3.5,False)
    # compressor
    env=np.sqrt(sosfilt(butter(1,14,'low',fs=SR,output='sos'),x**2).clip(1e-9)); th=.10
    x=x*np.where(env>th,(env/th)**(-.68),1); x/=np.abs(x).max()
    x=np.tanh(2.3*x+.12*x**2)/np.tanh(2.3)            # a voice that pushes
    x=np.concatenate([x,np.zeros(int(.95*SR))])
    w=fftconvolve(x,HALL)[:len(x)]
    for d,g in((.115,.08),(.235,.045)):
        n=int(d*SR); e=np.zeros_like(x); e[n:]=sosfilt(butter(1,[250,2600],'band',fs=SR,output='sos'),x)[:-n]; x=x+g*e
    y=x+wet*2.2*w
    n=int(.3*SR); y[-n:]*=np.linspace(1,0,n)**1.5
    return y/np.abs(y).max()*.93

def trim(a):
    i=np.where(np.abs(a)>.02*np.abs(a).max())[0]; return a[max(0,i[0]-120):i[-1]+400]
def say(segs,b,l,r):
    A=[];F=[]
    for n,w in enumerate(segs):
        a,i=speak(w,b,l,r); a=trim(a); a=a/np.sqrt((a**2).mean())*.12
        if n: A.append(np.zeros(int(.14*SR)))
        A.append(a); F.append(i['f0'])
    return np.concatenate(A),dict(f0=np.concatenate(F))

def crowd():
    """The arena: many small shouts of all voices of the model, at once, far away, in the hall."""
    r=np.random.default_rng(3); n=int(3.6*SR); y=np.zeros(n+SR*3)
    names=[k for k in _v.files if k[0] in 'ab']; bank=[]
    for i,t in enumerate(['yeah!','whoa!','oh!','yes!','hey!','yeah!','wow!','ooh!']*4):
        a,_=_k.create(t,voice=names[(i*5)%len(names)],speed=0.55,lang='en-us'); a=np.asarray(a,float); a/=np.abs(a).max()+1e-9
        k=np.where(np.abs(a)>.04)[0]; bank.append(a[k[0]:k[-1]])
    for i in range(260):
        a=bank[r.integers(len(bank))]; a=resample(a,int(len(a)*r.uniform(.78,1.35)))
        at=int(SR*(abs(r.normal(0,.22)) if i<170 else r.uniform(.4,1.7))); e=min(len(a),len(y)-at)
        y[at:at+e]+=a[:e]*r.uniform(.3,1)
    y=fftconvolve(y,_hall(1.6,.01))[:n+SR]*3+y[:n+SR]*.5
    y=sosfiltfilt(butter(2,[170,5200],'band',fs=SR,output='sos'),y)
    t=np.arange(len(y))/SR; y*=np.minimum(1,t/.12)*np.exp(-np.maximum(0,t-1.1)/.75)
    y=np.tanh(y/np.abs(y).max()*1.8); y=y[:n]; y[-SR//2:]*=np.linspace(1,0,SR//2)
    return y/np.abs(y).max()*.9
