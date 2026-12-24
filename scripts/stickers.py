"""
Builds apps/web/public/stickers from Fluent Emoji (Microsoft, MIT licence), adding the die-cut paper
edge and ink outline. Only needed to add a sticker:

  npm pack @iconify-json/fluent-emoji-flat && tar xzf *.tgz
  python3 scripts/stickers.py package 🎸 🧃

26be.svg (cricket ball) and 1f4a8.svg (chalk puff) are drawn for Recess and are left alone.
"""
import json,re,os,sys
base=sys.argv[1].rstrip('/')+'/'
ic=json.load(open(base+'icons.json')); ch=json.load(open(base+'chars.json'))
al=ic.get('aliases',{})
def key(e): return '-'.join(f'{ord(c):x}' for c in e if ord(c)!=0xfe0f)
norm={}
for k,n in ch.items(): norm['-'.join(p for p in k.split('-') if p!='fe0f')]=n
out=os.path.join(os.path.dirname(__file__),'../apps/web/public/stickers/')
OWN={'26be','1f4a8'}
use=sys.argv[2:]
tot=0;miss=[]
for e in sorted(set(use)):
    k=key(e); n=norm.get(k)
    if k in OWN: continue
    if not n: miss.append(e); continue
    i=ic['icons'].get(n) or ic['icons'].get(al.get(n,{}).get('parent'))
    if not i: miss.append(e); continue
    b=i['body']
    # Die-cut sticker: the picture, a cream paper edge, then an ink outline.
    b2=re.sub(r'\bid="',r'id="',b)
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 38 38"><defs><g id="p">{b2}</g><filter id="k" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.1" result="a"/><feFlood flood-color="#17204a"/><feComposite in2="a" operator="in"/></filter><filter id="c" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="a"/><feFlood flood-color="#fff6e0"/><feComposite in2="a" operator="in"/></filter></defs><use href="#p" filter="url(#k)"/><use href="#p" filter="url(#c)"/><use href="#p"/></svg>'
    open(out+k+'.svg','w').write(svg); tot+=len(svg)
print(len(os.listdir(out)),'files',tot//1024,'KB; missing',miss)
