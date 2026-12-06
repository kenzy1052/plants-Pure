import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import h1, h2, h3, h4
from lib import *
OUT=os.environ.get('HERO_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'))+'/'; os.makedirs(OUT,exist_ok=True)
SIZES={'340':(720,1440),'640':(1080,1500),'720':(1600,1200),'1024':(1280,853),'1280':(1600,941),'1530':(2000,1081)}
res={1:{},2:{},3:{},4:{}}
# ---- H1
res[1]['1530']=h1.wide(2000,1081,crop_left=150); res[1]['1280']=h1.wide(1600,941,crop_left=150); res[1]['1024']=h1.wide(1280,853,crop_left=150)
res[1]['340']=h1.stack2(720,1440,s_bg=1.15,x0=290,T=70,row=[('pouch',305,1030,0.76),('bowl',200,1235,0.80),('jar',610,1195,0.85),('garlic',545,1360,0.70)])
res[1]['640']=h1.stack2(1080,1500,s_bg=1.6,x0=280,T=60,row=[('pouch',470,1330,1.05),('bowl',250,1440,1.0),('jar',925,1385,1.1),('garlic',770,1450,0.85)])
res[1]['720']=h1.stack2(1600,1200,s_bg=1.62,x0=0,T=0,row=[('bowl',300,1110,0.95),('pouch',900,1090,0.95),('jar',1330,1095,1.0),('garlic',1490,1105,0.85)])
# ---- H2
res[2]['1530']=h2.wide(2000,1081,1.05,22); res[2]['1280']=h2.wide(1600,941,0.84,19); res[2]['1024']=h2.wide(1280,853,0.71,12)
res[2]['720']=h2.stacked(1600,1200,s_t=0.88,text_cx=780,text_y=85,s_L=1.1,L_x=22,L_top=236,bowl_s=1.1,bowl_xy=(900,601),leaves=(1230,0,1.0))
res[2]['640']=h2.stacked(1080,1500,s_t=0.86,text_cx=540,text_y=250,s_L=0.88,L_x=15,L_top=585,bowl_s=0.78,bowl_xy=(585,937),leaves=(700,0,0.9),rosemary=False)
res[2]['340']=h2.stacked(720,1440,s_t=0.60,text_cx=360,text_y=240,s_L=0.82,L_x=-6,L_top=470,bowl_s=0.70,bowl_xy=(295,805),leaves=(450,0,0.7),rosemary=False)
# ---- H3
res[3]['1530']=h3.wide(2000,1081,1.19,0,0.89); res[3]['1280']=h3.wide(1600,941,0.95,0,0.72); res[3]['1024']=h3.wide(1280,853,0.76,0,0.57)
res[3]['720']=h3.compose(1600,1200,s_t=1.0,tcx=800,ty=70,L=(0.95,0,371,'rt'),R=(0.95,1600-942*0.95,371,'lt'),r_box=h3.BR)
res[3]['640']=h3.compose(1080,1500,s_t=1.15,tcx=540,ty=150,L=(0.95,0,671,'rt'),R=(0.95,1080-672*0.95,671,'lt'))
res[3]['340']=h3.compose(720,1440,s_t=0.68,tcx=360,ty=640,L=(0.72,0,0,'rb'),R=(0.72,720-672*0.72,1440-873*0.72,'lt'))
# ---- H4
res[4]['1530']=h4.wide(2000,1081,s_p=1.05,s_t=1.0,text_x=235); res[4]['1280']=h4.wide(1600,941,s_p=0.84,s_t=0.83,text_x=190); res[4]['1024']=h4.wide(1280,853,s_p=0.75,s_t=0.60,text_x=125)
res[4]['720']=h4.wide(1600,1200,s_p=1.05,s_t=0.66,text_x=105,top_share=0.42)
res[4]['640']=h4.compose(1080,1500,text=(130,190,1.2),items=[(h4.RS,1080-282,0,1.0,'lb',40),(h4.PP,70,640,0.95,'ltr',60),(h4.BOWL,0,1500-283*0.8,0.8,'tr',40)])
res[4]['340']=h4.compose(720,1440,text=(55,240,0.86),items=[(h4.RS,720-282*0.8,0,0.8,'lb',40),(h4.PP,0,570,0.765,'t',60),(h4.BOWL,0,1440-283*0.85,0.85,'tr',40)])
for n,d in res.items():
    for w,im in d.items():
        assert im.size==SIZES[w],(n,w,im.size)
        im.convert('RGB').save(OUT+f'hero-{n}-{w}.webp','WEBP',quality=80,method=6)
# contact sheet per slide
for n,d in res.items():
    ims=[d[w].convert('RGB') for w in ['340','640','720','1024','1280','1530']]
    H=420; ims=[i.resize((int(i.width*H/i.height),H)) for i in ims]
    sheet=Image.new('RGB',(sum(i.width for i in ims)+10*len(ims),H),'white'); x=0
    for i in ims: sheet.paste(i,(x,0)); x+=i.width+10
    sheet.save(SCR+f'sheet_h{n}.png')
print('done')
