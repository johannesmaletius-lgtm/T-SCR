"""Generate original vector-like jersey printing and helmet graphics (no third-party marks).
The exact same raster patterns are mapped to the 3D model in WebGL and Blender previews.
Run from the repo root: python tools/skins/make_patterns.py
"""
from pathlib import Path
import math, json, random
from PIL import Image, ImageDraw, ImageColor

ROOT=Path(__file__).resolve().parents[2]
DIR=ROOT/'design/assets/skins'
DIR.mkdir(parents=True,exist_ok=True)
DATA=json.loads((ROOT/'src/cosmetics/catalog.json').read_text())
N=640
def mix(a,b,t):
    a=ImageColor.getrgb(a) if isinstance(a,str) else a
    b=ImageColor.getrgb(b) if isinstance(b,str) else b
    return tuple(round(v+(w-v)*t) for v,w in zip(a,b))
def polygon(d, pts, fill):
    d.polygon([(round(x*N),round(y*N)) for x,y in pts],fill=fill)
def line(d, pts, fill,w):
    d.line([(round(x*N),round(y*N)) for x,y in pts],fill=fill,width=max(1,round(w*N)),joint='curve')
def rect(d,x0,y0,x1,y1,c):d.rectangle((round(x0*N),round(y0*N),round(x1*N),round(y1*N)),fill=c)
def arc(d, box, start, end, c, w):
    d.arc(tuple(round(v*N) for v in box),start,end,fill=c,width=max(1,round(w*N)))
def emblem(d,m,a,c,base):
    # Large centered chest graphic, readable on the real skater at rink-distance.
    x,y=.5,.24
    if m=='mountains':
        polygon(d,[(.245,.34),(.43,.11),(.49,.22),(.58,.095),(.76,.34)],c)
        polygon(d,[(.43,.11),(.49,.22),(.58,.095),(.635,.20),(.58,.165),(.53,.235),(.48,.213),(.43,.17),(.37,.23)],a)
        line(d,[(.245,.34),(.43,.11),(.49,.22),(.58,.095),(.76,.34)],a,.009)
        rect(d,.31,.353,.69,.36,a)
    elif m=='shards':
        polygon(d,[(.50,.09),(.64,.19),(.57,.34),(.50,.37),(.36,.25),(.40,.16)],c)
        polygon(d,[(.50,.09),(.64,.19),(.50,.22),(.40,.16)],a)
        polygon(d,[(.50,.22),(.64,.19),(.57,.34),(.50,.37)],mix(a,c,.4))
        line(d,[(.50,.09),(.50,.37)],base,.009)
    elif m=='fox':
        polygon(d,[(.32,.11),(.465,.19),(.50,.13),(.535,.19),(.68,.11),(.64,.285),(.50,.36),(.36,.285)],a)
        polygon(d,[(.32,.11),(.465,.19),(.41,.255),(.36,.285)],c)
        polygon(d,[(.68,.11),(.535,.19),(.59,.255),(.64,.285)],c)
        polygon(d,[(.405,.25),(.49,.285),(.50,.35),(.51,.285),(.595,.25),(.50,.325)],base)
    elif m=='aurora':
        for k in range(3):
            pts=[(.25+i/100*.5,.25+k*.026+math.sin(i/100*math.pi*2+k*.42)*.067) for i in range(101)]
            line(d,pts,[a,c,mix(a,c,.5)][k],.018)
        arc(d,(.38,.105,.62,.345),200,325,c,.009)
    elif m=='claws':
        for dx in [-.10,0,.10]:
            polygon(d,[(.42+dx,.11),(.47+dx,.11),(.58+dx,.30),(.55+dx,.375),(.50+dx,.28)],a)
            line(d,[(.42+dx,.11),(.47+dx,.11),(.58+dx,.30)],c,.006)
    elif m=='retro':
        # Original angular athletic monogram, no club or brand logo.
        for k,col in [(0,a),(.018,c)]:
            line(d,[(.31+k,.29),(.42+k,.14),(.50+k,.26),(.58+k,.14),(.69+k,.29)],col,.024)
        rect(d,.37,.325,.63,.346,c)
    elif m=='ember':
        for dx,dy,col in [(-.09,.025,c),(.06,-.035,a)]:
            polygon(d,[(.43+dx,.095+dy),(.51+dx,.095+dy),(.47+dx,.205+dy),(.60+dx,.205+dy),(.44+dx,.38+dy),(.49+dx,.265+dy),(.37+dx,.265+dy)],col)
    elif m=='deco':
        for k in [0,.03,.06]:
            line(d,[(.30+k,.33),(.30+k,.23),(.5,.10+k),(.70-k,.23),(.70-k,.33)],a,.008)
        polygon(d,[(.50,.20),(.55,.265),(.50,.33),(.45,.265)],c)
    elif m=='waves':
        for r in [.12,.18,.24]:
            arc(d,(.5-r,.22-r,.5+r,.22+r),14,166,c,.012)
        for k in range(3):
            line(d,[(.27,.295+k*.022),(.38,.275+k*.022),(.50,.30+k*.022),(.62,.27+k*.022),(.73,.295+k*.022)],a,.013)
    elif m=='comet':
        for yoff,col in [(0,a),(.06,c)]:
            polygon(d,[(.22,.34+yoff),(.59,.13+yoff),(.66,.16+yoff),(.35,.38+yoff)],col)
        polygon(d,[(.64,.075),(.67,.14),(.75,.15),(.69,.195),(.71,.275),(.64,.22),(.57,.25),(.59,.18),(.54,.135),(.62,.14)],c)
def make(s):
    base,a,c=s['base'],s['accent'],s['contrast'];m=s['motif']
    im=Image.new('RGB',(N,N));d=ImageDraw.Draw(im)
    for y in range(N):
        t=y/N; color=mix(base,'#162436',.23*t if m not in ['shards','retro'] else .03*t)
        d.line((0,y,N,y),fill=color)
    # Large side and shoulder panels. High contrast ice-blue shoulder tab anchors the home team.
    edge=mix(base,c,.5)
    polygon(d,[(0,0),(.17,0),(.31,.185),(.22,.40),(0,.60)],edge)
    polygon(d,[(1,0),(.83,0),(.69,.185),(.78,.40),(1,.60)],edge)
    line(d,[(.17,0),(.31,.185),(.22,.40),(0,.60)],a,.012)
    line(d,[(.83,0),(.69,.185),(.78,.40),(1,.60)],a,.012)
    if m=='mountains':
        for offset,col in [(0,c),(.035,a),(.085,edge)]:
            polygon(d,[(0,.43+offset),(.19,.30+offset),(.34,.43+offset),(.57,.29+offset),(.77,.43+offset),(1,.30+offset),(1,.62+offset),(0,.62+offset)],col)
    elif m=='shards':
        for pts in [[(0,.1),(.26,.39),(.08,.57),(0,.48)],[(.75,0),(.66,.12),(.92,.45),(1,.28)],[(.15,.42),(.47,.54),(.33,.66)],[(.67,.43),(1,.55),(.78,.65)]]:
            polygon(d,pts,a)
        line(d,[(0,.48),(.27,.40),(.45,.58),(.70,.40),(1,.56)],c,.012)
    elif m=='fox':
        for offset,col in [(0,a),(.07,c),(.09,base)]:
            line(d,[(0,.37+offset),(.50,.60+offset),(1,.37+offset)],col,.025)
    elif m=='aurora':
        for k,col in enumerate([a,c,mix(a,c,.35)]):
            pts=[(x/160, .43+k*.055+.075*math.sin(x/160*math.pi*2+k*.6)) for x in range(161)]
            line(d,pts,col,.035 if k==0 else .015)
    elif m=='claws':
        for off in [0,.09,.18]:
            polygon(d,[(.03,.47+off),(.09,.43+off),(.30,.70+off),(.23,.66+off)],c)
            polygon(d,[(.97,.47+off),(.91,.43+off),(.70,.70+off),(.77,.66+off)],a)
    elif m=='retro':
        for y0,y1,col in [(.41,.47,a),(.485,.51,c),(.54,.61,a),(.64,.66,c)]:
            rect(d,0,y0,1,y1,col)
        rect(d,0,.02,1,.045,c)
    elif m=='ember':
        for k,col in enumerate([a,c,edge]):
            polygon(d,[(0,.70-k*.07),(.14,.43-k*.035),(.24,.56-k*.035),(.46,.41-k*.035),(.37,.64-k*.035),(.66,.53-k*.035),(.57,.71-k*.035),(1,.42-k*.035),(1,.75),(0,.75)],col)
    elif m=='deco':
        for k in range(4):
            line(d,[(0,.36+k*.035),(.17,.36+k*.035),(.17,.48+k*.035),(.33,.48+k*.035),(.33,.60+k*.035),(.67,.60+k*.035),(.67,.48+k*.035),(.83,.48+k*.035),(.83,.36+k*.035),(1,.36+k*.035)],a,.008)
    elif m=='waves':
        for k in range(5):
            r=.22+k*.095
            arc(d,(.5-r,.43-r,.5+r,.43+r),6,174,a if k%2 else c,.014)
    elif m=='comet':
        for k,col in [(0,a),(.06,c),(.10,a)]:
            polygon(d,[(0,.61+k),(.64,.40+k),(1,.31+k),(1,.37+k),(.65,.46+k),(0,.70+k)],col)
    # Sock print is contextually separate; the bottom 31% of projected UV covers lower leg.
    rect(d,0,.71,1,.99,base)
    for y0,y1,col in [(.742,.782,c),(.792,.847,a),(.86,.879,c),(.93,.958,a)]:
        rect(d,0,y0,1,y1,col)
    rect(d,0,.012,1,.033,'#2464a7')
    emblem(d,m,a,c,base)
    # Very fine knit texture, never a noisy gradient at distance.
    pixels=im.load()
    for y0 in range(0,N,4):
        for x0 in range(0,N,4):
            px=pixels[x0,y0];pixels[x0,y0]=mix(px,'#ffffff',.035)
    im.save(DIR/f'{s["id"]}-jersey.webp',quality=92,method=6)
    # Different helmet prints, not ten recolored centre stripes. All guards remain opaque.
    E=Image.new('RGB',(N,N),s['helmet']);hd=ImageDraw.Draw(E)
    if m=='mountains':
        polygon(hd,[(0,.8),(.23,.18),(.4,.60),(.58,.10),(.82,.59),(1,.23),(1,1),(0,1)],edge)
        line(hd,[(0,.8),(.23,.18),(.4,.60),(.58,.10),(.82,.59),(1,.23)],a,.035)
        polygon(hd,[(.52,0),(.57,0),(.64,.82),(.52,1)],c)
    elif m=='shards':
        for pts in [[(0,.1),(.48,.4),(.05,.70)],[(.65,0),(.44,.55),(1,.28)],[(.38,.8),(1,.41),(1,1)]]:
            polygon(hd,pts,a)
        line(hd,[(.12,0),(.48,.4),(.44,.55),(.8,1)],c,.024)
    elif m=='fox':
        polygon(hd,[(.02,0),(.34,0),(.5,.52),(.66,0),(.98,0),(.67,.89),(.5,.97),(.33,.89)],a)
        polygon(hd,[(.40,0),(.60,0),(.50,.45)],c)
    elif m=='aurora':
        for k,col in enumerate((a,c,edge)):
            line(hd,[(i/160,.22+k*.28+math.sin(i/160*math.pi*2+k*.5)*.11) for i in range(161)],col,.085)
    elif m=='claws':
        for k in range(3):
            polygon(hd,[(.06+k*.25,0),(.13+k*.25,0),(.36+k*.25,.83),(.25+k*.25,.99)],a)
        rect(hd,0,.92,1,1,c)
    elif m=='retro':
        rect(hd,0,.18,1,.26,c);rect(hd,0,.27,1,.44,a);rect(hd,0,.48,1,.54,c)
        rect(hd,.45,0,.55,1,a)
    elif m=='ember':
        for k,col in enumerate((a,c)):
            polygon(hd,[(0,.90-k*.14),(.19,.27-k*.12),(.25,.55-k*.12),(.43,.07),(.49,.62-k*.10),(.68,.21),(.73,.59),(1,.14),(1,1),(0,1)],col)
    elif m=='deco':
        for k in range(4):
            line(hd,[(.08+k*.08,.05),(.08+k*.08,.42),(.5,.9-k*.11),(.92-k*.08,.42),(.92-k*.08,.05)],a,.018)
        rect(hd,.47,0,.53,.2,c)
    elif m=='waves':
        for k in range(5):
            r=.22+k*.17
            arc(hd,(.5-r,.75-r,.5+r,.75+r),180,360,a if k%2 else c,.035)
        rect(hd,0,.88,1,.92,a)
    elif m=='comet':
        for i,col in enumerate((a,c,a)):
            polygon(hd,[(0,.41+i*.14),(.8,0),(1,0),(1,.05+i*.13),(0,.55+i*.14)],col)
    E.save(DIR/f'{s["id"]}-helmet.webp',quality=91,method=6)
for s in DATA:make(s)
print('Wrote',len(DATA)*2,'distinct texture files')
