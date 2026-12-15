"""Build all nine articulated pets with Blender. Run with blender -b -t 4 -P blender/fighters.py"""
import bpy
from math import sqrt,sin,cos,exp,pi
from mathutils import Vector, Euler
from pathlib import Path
import random
from functools import lru_cache

base=Path(__file__).resolve().parent.parent
names=['winstony','emmy','bender','kabosu','grumpy','oatmeal','moo','pesto','micky']
cream='ffefda'
white='fff9f1'
v=Vector
def sat(x):return max(0,min(1,x))
@lru_cache(None)
def rgb(s):
    return v(tuple((x/255.)**2.2 for x in bytes.fromhex(s)))
def color(c):return rgb(c) if type(c)==str else c
def mix(a,b,f):return color(a).lerp(color(b),sat(f))
def bp(a):return (a[0],-a[2],a[1])
def joint(name,origin,parent=None):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=bp(v(origin) - (orig[parent] if parent else v((0,0,0))))
    orig[obj]=v(origin)
    return obj
def add(o,verts,faces,clrs,mat='fur'):
    V,F,C=geo.setdefault((o,mat),([],[],[]))
    n=len(V)
    V.extend([bp(v(p)-orig[o]) for p in verts])
    F.extend([tuple(n+i for i in f) for f in faces])
    C.extend(clrs)
def finish():
    for (o,mat),(verts,faces,clrs) in geo.items():
        mesh=bpy.data.meshes.new(o.name+'-'+mat)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color',[x for c in clrs for x in (*c,1.)])
        mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
        if mat=='face':
            uv=mesh.uv_layers.new(name='UVMap')
            uv.data.foreach_set('uv',[comp for loop in mesh.loops for comp in uvcoords[o][loop.vertex_index]])
        mesh.materials.append(mats[mat])
        ob=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(ob)
        ob.parent=o
# Rings run from bottom to top. In our drawing coordinates +Z points out of the face.
def surface(o,fn,col,mat='fur',u=24,w=14):
    V=[];F=[];C=[]
    for j in range(w+1):
        b=j/w
        for i in range(u):
            a=i*2*pi/u
            p=fn(a,b)
            V.append(p)
            c=col(a,b,p) if callable(col) else color(col)
            C.append(c*(random.uniform(.94,1.03) if mat=='fur' else 1.))
            if j:
                l=(j-1)*u+i;r=(j-1)*u+(i+1)%u
                F.append((l,r,r+u,l+u))
    add(o,V,F,C,mat)
def ball(o,p,s,c,mat='fur',rot=(0,0,0),n=20,warp=None):
    m=Euler(rot,'XYZ').to_matrix()
    def fn(a,b):
        t=(b-.5)*pi
        x,y,z=sin(a)*cos(t),sin(t),cos(a)*cos(t)
        if warp:x,y,z=warp(x,y,z)
        return m@v((s[0]*x,s[1]*y,s[2]*z))+v(p)
    surface(o,fn,c,mat,n,max(8,int(n*.62)))
def tube(o,pts,r,c,mat='fur',n=10):
    pts=list(map(v,pts))
    def fn(a,b):
        i=round(b*(len(pts)-1))
        d=(pts[min(len(pts)-1,i+1)]-pts[max(i-1,0)]).normalized()
        q=d.cross(v((0,0,1)) if abs(d.z)<.91 else v((0,1,0))).normalized()
        w=d.cross(q)
        return pts[i]+(q*cos(a)+w*sin(a))*(r[i] if type(r)==list else r)
    surface(o,fn,c,mat,n,len(pts)-1)
def material(name,rough,metal):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=rough
    bsdf.inputs['Metallic'].default_value=metal
    vc=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name='Color'
    mat.node_tree.links.new(vc.outputs['Color'],bsdf.inputs['Base Color'])
    mat.use_backface_culling=False
    return mat

# Landmark coordinates are local to each quarter of a roster sheet in a 627 unit square.
# The crown, cheeks, muzzle and chin each have a separate section of the profile.
heads=[
 (321,90,464,[0,95,139,158,161,153,134,108,85,58,0],(338,383),(259,228,407,228),.00208),
 (315,113,458,[0,90,128,157,171,164,147,131,110,76,0],(318,354),(205,300,426,300),.00204),
 (312,135,568,[0,140,184,214,231,243,245,223,189,134,0],(317,368),(220,282,407,286),.00179),
 (315,112,556,[0,123,177,207,226,243,242,227,184,123,0],(411,374),(273,277,438,267),.00180),
 (324,85,525,[0,130,174,206,229,244,240,221,188,130,0],(330,363),(221,290,427,291),.00186),
 (319,124,526,[0,119,167,191,208,216,205,175,142,93,0],(333,354),(243,279,416,273),.0018),
 (315,35,570,[0,147,192,209,223,252,264,245,211,137,0],(320,302),(165,199,479,199),.00193),
 (329,65,536,[0,136,193,225,234,241,232,218,187,131,0],(333,260),(219,207,440,210),.00178),
 (325,124,548,[0,114,158,198,215,215,209,195,169,120,0],(341,402),(243,314,414,294),.00194)]
# Between the base, widest point, and tips, the pinnae twist and taper.
ears=[
 [(160,282,90,147,34,50),(475,272,539,154,604,54)],
 [(117,284,117,134,41,37),(502,282,507,134,594,34)],
 [(159,225,148,123,83,50),(468,220,486,121,542,45)],
 [(199,209,169,115,145,26),(452,201,461,105,485,22)],
 [(158,220,144,117,73,30),(477,205,482,106,558,24)],
 [(164,222,138,123,93,19),(485,218,481,116,550,20)],
 [(117,189,83,113,55,69),(498,192,546,115,579,65)],
 [],[(179,231,141,139,61,78),(438,218,487,102,509,15)]]
def build(k):
    global mats,orig,geo,uvcoords
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(701+k);orig={};geo={};uvcoords={}
    mats={n:material(n,r,m) for n,r,m in [('fur',.84,0),('face',.85,0),('skin',.48,0),('silk',.55,0)]}
    em=k==1; peng=k==7; hip=k==6; dog=k==3
    f=['e7d5c3','e6cbaa','e4dace','c6844a','c8ac90','e7e1d7','6b5151','513526','f2e7de'][k]
    skin='skin' if hip else 'fur'
    cx,top,bottom,widths,(mx,my),eyes,unit=heads[k]
    cy=(top+bottom)/2
    Y=[1.36,1.322,1.31,1.282,1.214,1.32,1.134,1.436,1.361][k]
    Z=[.442,.177,.433,.44,.431,.464,.472,.103,.523][k]
    R=max(widths)*unit
    root=joint('base',(0,0,0))
    chest=joint('chest',(0,.69,0),root)
    head=joint('head',(0,Y-.17,Z),chest)
    def mapface(o,p):
        u=p.x/unit+cx;v2=cy-(p.y-Y)/unit
        uvcoords.setdefault(o,[]).append((u/627,1-v2/627))
        return color('ffffff')
    def ring(a,b):
        j=(1-b)*10;ii=min(9,int(j));frac=j-ii
        w=widths[ii]*(1-frac)+widths[ii+1]*frac
        if ii==0:w=widths[1]*sqrt(frac)
        if ii==9:w=widths[9]*sqrt(1-frac)
        u=sin(a)*w+cx
        h=bottom-(bottom-top)*b
        front=max(0.,cos(a))
        # skull, nasal bridge, paired muzzle pads, nose, brow ridges and chin
        depth=w*unit*cos(a)*(.81 if k!=0 else .96)
        def mound(x,y,w,h2):return exp(-((u-x)/w)**2-((h-y)/h2)**2)
        width=[75,81,107,108,101,94,185,31,102][k]
        muzzle=mound(mx,my,width,115 if k==0 else 90)
        relief=[.123,.115,.09,.155,.058,.094,.248,.205,.122][k]*muzzle
        relief+=mound(mx,my,width*.57,49)*(.174 if peng else .038)
        if k<6 or k==8:
            for d in [-1,1]:
                relief+=.044*mound(mx+d*48,my+21,47,44)
            for x,y in [eyes[:2],eyes[2:]]:
                relief+=.033*mound(x,y-42,71,32)+.021*mound(x,y,46,30)
            relief+=.039*mound(mx,my+87,71,42)
        if hip:relief+=.086*mound(mx,my+111,167,64)
        if k==0:relief+=.106*mound(mx,my-5,179,119)+.072*mound(mx,my+55,113,53)
        return v(((u-cx)*unit,Y+(cy-h)*unit,Z+depth+relief*min(1.,front*3)))
    surface(head,ring,lambda a,b,p:mapface(head,p),'face',96,64)
    if not peng:
        for d,label,idx in [(-1,'L',0),(1,'R',1)]:
            bx,by,ax,ay,tx,ty=ears[k][idx]
            origin=((bx-cx)*unit,Y+(cy-by)*unit,Z-.043)
            ear=joint('ear'+label,origin,head)
            def pinna(a,b):
                b=b**.87
                def q(a,c,e):return (1-b)**2*a+2*(1-b)*b*c+b*b*e
                r=[81,90,88,81,80,82,61,70,74][k]*(1.0-b**(1.7 if not hip else 3))**.74
                x=sin(a)*r
                u=q(bx,ax,tx)+x
                h=q(by,ay,ty)+d*x*[.58,.31,.34,.176,.4,.37,.27,0,.325][k]
                z=Z-.034+.12*(1-b)-.032*b+unit*r*(.38*cos(a)-.31*max(0,cos(a))**6)
                return v(((u-cx)*unit,Y+(cy-h)*unit,z))
            surface(ear,pinna,lambda a,b,p:mapface(ear,p),'face',34,26)
    # Pivots are used by the real-time expression rig.
    for i,l in [(0,'L'),(2,'R')]:
        joint('eye'+l,((eyes[i]-cx)*unit,Y+(cy-eyes[i+1])*unit,Z+R*.79),head)
    joint('jaw',((mx-cx)*unit,Y+(cy-my-20)*unit,Z+R*.72),head)
    if k in [0,2,4,5,3,8]:
        for sign in [-1,1]:
            for j in range(7):
                a=(mx-cx)*unit+sign*(.079+random.random()*.042)
                h=Y+(cy-my)*unit-.012*j
                z=Z+R+[.084,0,-.002,.03,-.022,.015,0,0,.032][k]
                tube(head,[(a,h,z),(a+sign*.13,h+.03-j*.002,z+.021),(a+sign*.267,h+.052-.017*j,z+.014),(a+sign*(.39+random.random()*.108),h+.063-.032*j,z-.068)],[.0018,.0016,.0011,.0001],'dfd4b8','silk',5)
    # The rib cage, neck and belly share a continuous tapered loft along the spine.
    def spine(o,pts,c,mat=skin,n=30):
        def fn(a,b):
            i=round(b*(len(pts)-1))
            x,y,z,wide,deep=pts[i]
            p=pts[max(0,i-1)];q=pts[min(i+1,len(pts)-1)]
            tangent=v((q[0]-p[0],q[1]-p[1],q[2]-p[2])).normalized()
            orth=tangent.cross(v((1,0,0))).normalized()
            return v((x,y,z))+v((1,0,0))*cos(a)*wide+orth*sin(a)*deep
        surface(o,fn,c,mat,n,len(pts)-1)
    B=[.223,.232,.333,.313,.319,.265,.448,.521,.355][k]
    def coat(a,b,p):
        x,h,z=p
        if k==8:
            saddle=sat((.197-z+.06*cos(12*h))*23)*sat((h-.518+.057*sin(z*10))*11)
            return mix(f,mix('775f4c','382d2b',sin(z*26+h*4)*.68+.36),saddle)
        if em:return mix(f,'f7e8d7',z*3+.29)
        if dog:return mix(f,'f2e3c7',(.684-h+.43*z)*6)
        if k==4:return mix(f,'66493d',(-z-.12)*1.23)
        if k==5:return mix(f,'5d4435',(h-.86+sin(z*21)*.032)*16)
        if hip:return mix(f,'a56764',(.67-h)*2.1)
        if peng:return mix(f,'35201a',(h-.75)*1.22)
        return mix(f,white,(z-.02)*1.6)
    if em or peng:
        ball(chest,(0,.779,-.028),(B,.493 if em else .716,B*1.012),coat,skin,n=44,warp=lambda x,y,z:(x*(1-.147*y),y,z*(1-.12*y)))
        if em:ball(chest,(0,1.005,.079),(.18,.309,.185),'faebd9',skin,rot=(.36,0,0))
    else:
        H=.714 if not hip else .646
        spine(chest,[(0,H-.19,-.749,.012,.015),(0,H-.099,-.693,B*.592,B*.66),(0,H-.062,-.578,B*.923,B*.95),(0,H-.039,-.411,B,B*1.056),(0,H-.029,-.202,B*.938,B*1.046),(0,H-.014,-.013,B*.993,B*1.122),(0,H+.006,.154,B*1.035,B*1.204),(0,H+.045,.273,B*1.017,B*1.19),(0,H+.132,.376,B*.94,B*1.03),(0,H+.23,.381,B*.787,B*.767),(0,H+.362,.367,B*.742,B*.686),(0,Y,.432,B*.561,B*.628),(0,Y+.018,.37,.024,.023)],coat,n=40)
    for d,l in [(-1,'L'),(1,'R')]:
        for front in [True,False]:
            x=B*(.674 if front else .743)*d
            z=.305 if front else -.446
            if em or peng:z=.029 if front else -.05
            y=.824 if front else .642
            limb=joint(('arm' if front else 'foot')+l,(x,y,z),chest if front else root)
            if front and em:
                # Emmy has short rounded front nubs. No forelegs or paws.
                ball(limb,(d*.164,.836,.147),(.063,.091,.068),'f6e4cd',rot=(-.2,0,.28*d))
                continue
            if front and peng:
                ball(limb,(d*.496,.729,-.02),(.119,.43,.162),'43271b',rot=(-.13,0,.149*d),n=32)
                continue
            toe=cream if dog else '322426' if peng else '694244' if hip else f
            w=[.066,.064,.098,.094,.095,.082,.133,.097,.098][k]
            if front:
                spine(limb,[(x,.956,z,.012,.012),(x,.882,z,w*1.2,w*1.4),(x,.712,z,w*1.38,w*1.57),(x,.532,z-.061,w*1.1,w*1.21),(x,.316,z-.012,w*.842,w*.862),(x,.183,z+.027,w*.78,w*.823),(x,.089,z+.036,w*.88,w*.8),(x,.068,z+.052,.018,.016)],coat)
                z+=.063
            else:
                spine(limb,[(x,.807,z,.024,.032),(x,.689,z,w*1.515,w*1.571),(x,.515,z+.059,w*1.57,w*1.776),(x,.39,z+.071,w*1.31,w*1.39),(x,.248,z-.087,w*.88,w*.91),(x,.176,z-.079,w*.705,w*.718),(x,.074,z-.015,w*.891,w*.767),(x,.056,z,.026,.028)],coat)
            if peng:z=.034
            ball(limb,(x,w*.817,z+.029),(w*1.231,w*.817,w*(2 if peng else 1.61)),toe,skin)
            for j in range(-1,2):
                ball(limb,(x+j*w*.654,w*.694,z+w*1.202-abs(j)*.017),(.544*w,.618*w,.871*w),toe,skin,n=14)
    if k==8:
        surface(chest,lambda a,b:(.303*sin(a),1.038+.059*b-.058*cos(a),.395+.331*cos(a)), '2c495e','silk',48,4)
        ball(chest,(.095,1.012,.721),(.047,.043,.017),'cba372','skin',n=16)
    if k<6 or k==8:
        origin=(0,.612,-.611) if not em else (0,.44,-.131)
        tail=joint('tail',origin,chest)
        pts=[(0,0,0),(-.008,.017,-.151),(-.037,.068,-.307),(-.095,.173,-.45),(-.156,.347,-.465),(-.189,.614,-.382 if dog else -.422),(-.22,.696,-.197 if dog else -.493),(-.216,.594 if dog else .756,-.04 if dog else -.585)]
        if em:pts=[(a,b*.52,c*.84) for a,b,c in pts]
        tube(tail,[v(origin)+v(x) for x in pts],[r*(1.85 if dog else .52 if em else .86 if k==0 else 1.12) for r in [.061,.076,.078,.074,.077,.074,.055,.012]],lambda a,b,p:mix(f,'33201c',sin(26*b)*1.2) if k in (5,8) else mix(f,white if dog else '311d17' if k==4 or k==2 else f,(b-.57)*6),n=22)
    finish()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.export_scene.gltf(filepath=str(base/'models'/(names[k]+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_vertex_color='ACTIVE')
    # Store the full image inside the editable local .blend. The browser build
    # shares the texture with the roster, so GLBs export before this step.
    mat=mats['face']
    nodes=mat.node_tree.nodes
    image=nodes.new('ShaderNodeTexImage')
    image.location=(-440,300)
    image.image=bpy.data.images.load(str(base/'art'/('micky.webp' if k==8 else 'roster%d.webp'%(k//4))))
    image.image.pack()
    mat.node_tree.links.new(image.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
    if k<8:
        for ob in bpy.context.scene.objects:
            if ob.type=='MESH' and ob.active_material==mat:
                for item in ob.data.uv_layers.active.data:
                    item.uv.x=item.uv.x*.5+(k%2)*.5
                    item.uv.y=item.uv.y*.5+(.5 if k%4<2 else 0)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.shading.type='SOLID'
            area.spaces.active.shading.color_type='TEXTURE'
            view=area.spaces.active.region_3d
            view.view_location=(0,0,.91)
            view.view_distance=3.4
            view.view_rotation=Euler((1.437,0,.31),'XYZ').to_quaternion()
    bpy.ops.wm.save_as_mainfile(filepath=str(base/'blender'/(names[k]+'.blend')),compress=True)
for i in range(len(names)):build(i)
