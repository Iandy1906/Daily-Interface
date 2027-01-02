# The 3D body of the "Workouts" card → plitka/img/body.bin. Run: blender -b -P scripts/body-blender.py -- plitka/img/body.bin
# Modelled from scratch: muscles are patches laid over a torso and limbs, the plain figure is melted into one skin in Blender.
# First made in two steps in a hosted Blender; this is the same code joined together, not yet run as one file.
# File, little-endian: 4 × u32 (points, corners, points and corners of the muscles), points of 10 bytes: i16 x, y, z (÷16000 = metres; front -y, up z),
# u8 soft shadow, muscle (0: none), across, along; then u16 corners. Only one side of the muscles is stored, muscles.js mirrors it.
import math
# ---------- small vector kit ----------
def add(a,b): return (a[0]+b[0],a[1]+b[1],a[2]+b[2])
def sub(a,b): return (a[0]-b[0],a[1]-b[1],a[2]-b[2])
def mul(a,k): return (a[0]*k,a[1]*k,a[2]*k)
def dot(a,b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def norm(a):
    l=math.sqrt(dot(a,a)) or 1e-9
    return mul(a,1/l)
def mix(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))
def spline(P,t):
    n=len(P)-1; t=max(0,min(1,t))*n; i=min(int(t),n-1); f=t-i
    p0=P[max(i-1,0)];p1=P[i];p2=P[i+1];p3=P[min(i+2,n)]
    return tuple(.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3) for a,b,c,d in zip(p0,p1,p2,p3))
def table(rows,k):
    if k<=rows[0][0]: 
        a,b=rows[0],rows[1]
    elif k>=rows[-1][0]: a,b=rows[-2],rows[-1]
    else:
        for a,b in zip(rows,rows[1:]):
            if a[0]<=k<=b[0]: break
    i=rows.index(a); t=max(0,min(1,(k-a[0])/(b[0]-a[0])))
    p0=rows[max(i-1,0)];p3=rows[min(i+2,len(rows)-1)]
    f=t; return tuple(.5*(2*q+(r-p)*f+(2*p-5*q+4*r-s)*f*f+(3*q-p-3*r+s)*f**3) for p,q,r,s in zip(p0,a,b,p3))[1:]
# ---------- the body under the muscles. x: the body's left side is mirrored; front is -y; z is up; metres ----------
TORSO=[ # z, center y, half width, half depth
 (.84,.020,.095,.075),(.90,.022,.138,.088),(.96,.018,.146,.090),(1.02,.008,.138,.084),(1.08,-.002,.126,.080),(1.15,-.006,.130,.086),(1.23,-.008,.142,.098),(1.31,-.002,.152,.106),(1.38,.008,.156,.096),(1.43,.014,.150,.074),(1.465,.016,.112,.058),(1.495,.016,.066,.054),(1.53,.012,.052,.054),(1.60,.004,.050,.056)]
LIMB={ # from, to, rings: t, half width, half depth
 'thigh':((.098,.010,.930),(.092,-.004,.500),[(-.15,.060,.070),(0,.066,.072),(.3,.058,.060),(.7,.044,.047),(.92,.041,.046),(1,.042,.046),(1.1,.040,.044)]),
 'shank':((.092,-.004,.500),(.082,.022,.085),[(-.1,.040,.044),(0,.041,.044),(.15,.038,.040),(.45,.030,.034),(.8,.024,.028),(1,.029,.034),(1.1,.026,.030)]),
 'arm':((.190,.016,1.428),(.272,.026,1.150),[(-.19,.008,.010),(-.14,.030,.032),(0,.040,.040),(.25,.031,.032),(.7,.026,.026),(1,.033,.025),(1.1,.031,.024)]),
 'fore':((.272,.026,1.150),(.330,-.016,.905),[(-.12,.031,.025),(0,.033,.026),(.3,.028,.025),(.7,.022,.019),(1,.024,.016),(1.1,.024,.015)])}
def torso(a,z,lift=0):
    cy,rx,ry=table(TORSO,z); r=math.radians(a); s,c=math.sin(r),math.cos(r); e=.86
    return (rx*math.copysign(abs(s)**e,s),cy-ry*math.copysign(abs(c)**e,c),z)
def limb(name,a,t):
    A,B,R=LIMB[name]; d=norm(sub(B,A)); f=norm(sub((0,-1,0),mul(d,dot((0,-1,0),d)))); l=cross(f,d)
    if l[0]<0: l=mul(l,-1)
    rx,ry=table(R,t); r=math.radians(a); c=add(A,mul(sub(B,A),t))
    return add(c,add(mul(l,rx*math.sin(r)),mul(f,ry*math.cos(r))))
# ---------- muscles ----------
# rows run along the fibres. A row goes across the muscle, from one edge to the other: 
# (edge, edge) where an edge is (angle, height) on a part, or ('w', x, y, z) in space. 0° is the front, 90° the outside, 180° the back
GROUPS=['chest','shoulders','rear delts','biceps','triceps','forearms','traps','upper back','lats','lower back','abs','obliques','glutes','quads','hamstrings','adductors','calves','shins','neck']
M=[]
def m(group,part,rows,thick,nu=10,nv=18,ends=(.55,.55),lift=0,round_=2.6,peak=.5): M.append(dict(g=GROUPS.index(group),part=part,rows=rows,h=thick,nu=nu,nv=nv,ends=ends,lift=lift,p=round_,peak=peak))
def place(part,e):
    if e[0]=='w': return e[1:]
    return torso(*e) if part=='torso' else limb(part,*e)
def point(part,a,b,s):
    if a[0]=='w' or b[0]=='w':
        return mix(place(part,a),place(part,b),s)
    return place(part,mix(a,b,s))
def patch(k):
    nu,nv=k['nu'],k['nv']; rows=[[point(k['part'],a,b,i/nu) for i in range(nu+1)] for a,b in k['rows']]
    G=[[spline([r[i] for r in rows],j/nv) for i in range(nu+1)] for j in range(nv+1)]
    mid=mul(add(G[nv//2][0],G[nv//2][nu]),.5)
    ax=(0,.01,mid[2]) if k['part']=='torso' else None
    if not ax:
        A,B,_=LIMB[k['part']]; d=sub(B,A); ax=add(A,mul(d,dot(sub(mid,A),d)/dot(d,d)))
    N=[]
    for j in range(nv+1):
        row=[]
        for i in range(nu+1):
            du=sub(G[j][min(i+1,nu)],G[j][max(i-1,0)]); dv=sub(G[min(j+1,nv)][i],G[max(j-1,0)][i]); row.append(norm(cross(du,dv)))
        N.append(row)
    out=sub(G[nv//2][nu//2],ax); flip=-1 if dot(N[nv//2][nu//2],out)<0 else 1
    V=[];UV=[];F=[]; e0,e1=k['ends']; w=nu+3
    for j in range(nv+1):
        v=j/nv; pk=k['peak']; q=v*.5/pk if v<pk else .5+(v-pk)*.5/(1-pk)
        prof=(max(0,math.sin(math.pi*q))**(e0 if q<.5 else e1)); 
        for i in range(-1,nu+2):
            ii=max(0,min(nu,i)); s=ii/nu
            edge=(max(0,1-abs(2*s-1)**k['p']))**.5
            t=k['lift']+k['h']*prof*edge if 0<=i<=nu else k['lift']-.012
            if j in(0,nv): t=k['lift']-.008
            V.append(add(G[j][ii],mul(N[j][ii],flip*t))); UV.append((s,v))
    for j in range(nv):
        for i in range(w-1):
            a=j*w+i; q=(a,a+1,a+w+1,a+w); F.append(q if flip>0 else q[::-1])
    return V,UV,F
# legs
m('quads','thigh',[((-4,-.06),(14,-.06)),((-13,.2),(25,.2)),((-20,.5),(24,.5)),((-15,.78),(15,.78)),((-8,.97),(8,.97))],.031,ends=(.5,.6),peak=.45)
m('quads','thigh',[((48,.02),(88,.02)),((28,.25),(118,.25)),((26,.55),(124,.55)),((20,.82),(104,.82)),((22,.98),(58,.98))],.030,nu=12,ends=(.5,.45),peak=.5)
m('quads','thigh',[((-30,.30),(-40,.30)),((-22,.52),(-66,.52)),((-18,.74),(-84,.74)),((-18,.90),(-88,.90)),((-26,1.02),(-52,1.02))],.033,nu=12,ends=(.7,.42),peak=.66)
m('quads','thigh',[((26,-.14),(44,-.14)),((-4,.08),(14,.10)),((-34,.28),(-20,.33)),((-66,.52),(-52,.56)),((-94,.80),(-80,.80)),((-98,1.03),(-84,1.03))],.010,nu=6,nv=26,lift=.019,ends=(.35,.35))
m('adductors','thigh',[((18,-.10),(-96,-.06)),((-16,.08),(-128,.10)),((-44,.28),(-138,.30)),((-68,.48),(-128,.48)),((-84,.70),(-108,.70))],.033,nu=12,ends=(.35,.7),peak=.35)
m('hamstrings','thigh',[((168,.06),(190,.06)),((140,.30),(182,.30)),((126,.58),(179,.58)),((120,.82),(160,.82)),((106,1.04),(128,1.04))],.034,ends=(.5,.55))
m('hamstrings','thigh',[((176,.06),(204,.06)),((184,.30),(226,.30)),((181,.58),(236,.58)),((200,.82),(242,.82)),((238,1.05),(258,1.05))],.034,ends=(.5,.55))
m('glutes','thigh',[((62,-.24),(104,-.24)),((60,-.08),(108,-.06)),((74,.12),(100,.14)),((82,.30),(94,.30))],.022,nu=8,lift=.006,ends=(.45,.5),peak=.4)
m('shins','shank',[((14,.04),(44,.04)),((10,.20),(54,.20)),((10,.42),(46,.42)),((8,.66),(28,.66)),((-4,.90),(8,.90))],.019,nu=8,ends=(.5,.6),peak=.34)
m('shins','shank',[((62,.02),(86,.02)),((56,.22),(100,.22)),((58,.46),(100,.46)),((76,.70),(100,.70)),((96,.94),(108,.94))],.017,nu=8,ends=(.5,.6),peak=.38)
m('calves','shank',[((94,.25),(146,.25)),((96,.45),(178,.45)),((112,.64),(179,.64)),((150,.80),(179,.80)),((168,.96),(180,.96))],.019,nu=10,ends=(.5,.6),peak=.4)
m('calves','shank',[((214,.25),(266,.25)),((181,.45),(266,.45)),((181,.64),(250,.64)),((181,.80),(212,.80)),((180,.96),(192,.96))],.019,nu=10,ends=(.5,.6),peak=.4)
m('calves','shank',[((134,-.08),(164,-.08)),((118,.10),(178,.10)),((112,.26),(178,.26)),((124,.40),(177,.40)),((150,.50),(172,.50))],.036,nu=12,ends=(.45,.42),peak=.52)
m('calves','shank',[((196,-.08),(226,-.08)),((182,.10),(244,.10)),((182,.28),(252,.28)),((183,.44),(240,.44)),((188,.56),(212,.56))],.038,nu=12,ends=(.45,.42),peak=.52)
# arms
m('shoulders','arm',[((-50,-.13),(38,-.17)),((-56,0),(34,-.02)),((-30,.18),(40,.18)),((26,.36),(60,.36)),((62,.54),(74,.54))],.030,nu=12,ends=(.38,.6),peak=.36)
m('shoulders','arm',[((42,-.17),(118,-.17)),((36,-.02),(126,-.02)),((42,.18),(120,.18)),((60,.38),(102,.38)),((74,.56),(88,.56))],.033,nu=12,ends=(.38,.55),peak=.4)
m('rear delts','arm',[((122,-.16),(214,-.12)),((128,-.02),(222,0)),((122,.18),(196,.18)),((104,.36),(140,.36)),((88,.54),(102,.54))],.029,nu=12,ends=(.38,.6),peak=.36)
m('biceps','arm',[((-44,.16),(-8,.16)),((-46,.36),(28,.36)),((-44,.58),(34,.58)),((-36,.78),(28,.78)),((-14,1.03),(6,1.03))],.035,nu=12,ends=(.6,.55),peak=.52)
m('biceps','arm',[((48,.48),(66,.48)),((38,.66),(84,.66)),((32,.84),(78,.84)),((24,1.02),(48,1.02))],.018,nu=8,ends=(.5,.5))
m('triceps','arm',[((106,.26),(146,.26)),((94,.42),(162,.42)),((96,.58),(164,.58)),((128,.76),(168,.76)),((160,.96),(176,.96))],.030,nu=12,ends=(.5,.7),peak=.42)
m('triceps','arm',[((188,.12),(220,.12)),((166,.34),(246,.34)),((168,.56),(252,.56)),((172,.76),(236,.76)),((178,.96),(196,.96))],.032,nu=12,ends=(.5,.65),peak=.48)
m('forearms','fore',[((56,-.22),(84,-.22)),((26,0),(74,-.02)),((10,.22),(56,.22)),((16,.46),(44,.46)),((32,.80),(44,.80))],.021,nu=8,ends=(.5,.7),peak=.4)
m('forearms','fore',[((-78,-.04),(-40,0)),((-72,.16),(8,.16)),((-66,.34),(14,.34)),((-50,.58),(14,.58)),((-20,.90),(8,.90))],.021,nu=12,ends=(.45,.7),peak=.38)
m('forearms','fore',[((78,-.06),(112,-.06)),((62,.16),(146,.16)),((54,.34),(150,.34)),((62,.58),(146,.58)),((84,.90),(120,.90))],.021,nu=12,ends=(.45,.7),peak=.38)
m('forearms','fore',[((184,-.02),(232,-.02)),((152,.18),(280,.18)),((154,.38),(286,.38)),((160,.60),(270,.60)),((190,.90),(230,.90))],.019,nu=12,ends=(.45,.7),peak=.38)
# chest and belly
ins=lambda z,dy=0:('w',.222,-.022+dy,z)
m('chest','torso',[((2,1.425),(1.5,1.345)),((20,1.440),(22,1.335)),((40,1.440),(44,1.335)),(('w',.172,-.072,1.425),('w',.176,-.082,1.345)),(ins(1.385),ins(1.352))],.022,nu=12,nv=20,ends=(.34,.5),peak=.45)
m('chest','torso',[((1.5,1.349),(2,1.226)),((22,1.339),(20,1.202)),((44,1.339),(42,1.206)),(('w',.172,-.082,1.344),('w',.158,-.090,1.262)),(ins(1.358,-.004),ins(1.318,-.004))],.026,nu=14,nv=20,ends=(.34,.5),peak=.47)
for a,b,w0,w1 in((1.206,1.157,29,30),(1.153,1.103,30,30),(1.099,1.045,30,29)): m('abs','torso',[((1.2,a),(w0,a+.004)),((1.2,(a+b)/2),((w0+w1)/2+1,(a+b)/2)),((1.2,b),(w1,b))],.017,nu=8,nv=10,ends=(.28,.28),round_=4)
m('abs','torso',[((1.2,1.041),(29,1.041)),((1.2,1.00),(28,1.00)),((1.2,.94),(22,.94)),((1.2,.862),(8,.862))],.015,nu=8,nv=14,ends=(.28,.5),round_=3.4,peak=.35)
for i in range(4): z=1.290-i*.030; m('obliques','torso',[((92-i*2,z+.040),(94-i*2,z+.018)),((70-i*3,z+.020),(72-i*3,z-.006)),((48-i*4,z-.008),(50-i*4,z-.024))],.014,nu=6,nv=10,ends=(.4,.5),lift=.002)
m('obliques','torso',[((40,1.205),(118,1.185)),((32,1.14),(124,1.12)),((32,1.07),(124,1.06)),((30,1.005),(112,1.020)),((26,.935),(70,.985))],.016,nu=14,nv=16,ends=(.4,.35),round_=4)
# back
m('traps','torso',[((178,1.60),(178,1.475)),((158,1.560),(150,1.468)),((126,1.500),(128,1.452)),(('w',.150,.012,1.484),('w',.150,.052,1.454)),(('w',.186,.010,1.468),('w',.186,.040,1.452))],.021,nu=10,nv=18,ends=(.3,.5),peak=.45)
m('traps','torso',[((178.5,1.472),(178.5,1.375)),((158,1.462),(158,1.392)),((138,1.452),(140,1.412)),(('w',.160,.064,1.448),('w',.156,.074,1.428))],.018,nu=10,nv=14,ends=(.3,.5),lift=.004)
m('traps','torso',[((178.5,1.372),(178.5,1.160)),((166,1.386),(168,1.255)),((152,1.400),(154,1.340)),((140,1.410),(142,1.386))],.015,nu=12,nv=14,ends=(.28,.5),lift=.006)
m('upper back','torso',[((154,1.392),(150,1.330)),((136,1.408),(132,1.338)),((116,1.412),(114,1.350)),(('w',.186,.060,1.412),('w',.186,.060,1.376))],.022,nu=10,nv=14,ends=(.35,.5))
m('upper back','torso',[((148,1.326),(144,1.288)),((130,1.334),(126,1.290)),((112,1.346),(108,1.302)),(('w',.190,.050,1.372),('w',.190,.046,1.344))],.021,nu=8,nv=14,ends=(.4,.5),lift=.003)
m('lats','torso',[((176,1.260),(174,1.030)),((156,1.285),(150,1.055)),((132,1.296),(122,1.100)),((108,1.310),(98,1.190)),(('w',.172,.030,1.345),('w',.166,.006,1.285)),(('w',.204,.022,1.362),('w',.204,.014,1.338))],.021,nu=14,nv=22,ends=(.3,.5),peak=.6,round_=3.4)
m('lower back','torso',[((177.5,1.150),(168,1.160)),((177.5,1.08),(154,1.08)),((177.5,1.02),(152,1.02)),((177.5,.965),(168,.965))],.017,nu=8,nv=14,ends=(.5,.5),lift=.004)
m('glutes','torso',[((176,1.000),(177,.868)),((158,1.022),(160,.835)),((136,1.012),(142,.838)),((112,.975),(122,.862)),((98,.925),(106,.875))],.034,nu=14,nv=16,ends=(.34,.6),peak=.42,round_=2.2)
m('glutes','torso',[((160,1.052),(112,1.060)),((150,1.018),(88,1.035)),((134,.985),(76,.990)),((112,.930),(80,.925))],.020,nu=12,nv=12,ends=(.4,.5),peak=.45)
m('neck','torso',[(('w',.056,.020,1.600),('w',.060,.000,1.600)),(('w',.050,-.014,1.545),('w',.046,-.030,1.545)),(('w',.028,-.044,1.490),('w',.020,-.048,1.490)),(('w',.014,-.056,1.445),('w',.006,-.056,1.445))],.011,nu=6,nv=14,ends=(.4,.5),lift=.004)
# ---------- what is under and between them: a plain smooth figure. Blender melts the pieces together ----------
def rings(R,n=28,cap=True):
    V=[];F=[]
    for r in R: V+=r
    for j in range(len(R)-1):
        for i in range(n): a=j*n+i;b=j*n+(i+1)%n; F.append((a,b,b+n,a+n))
    if cap:
        for base,o in((0,1),((len(R)-1)*n,-1)):
            c=len(V); V.append(mul(tuple(map(sum,zip(*V[base:base+n]))),1/n))
            for i in range(n): t=(base+i,c,base+(i+1)%n); F.append(t[::-1] if o<0 else t)
    return V,F
def ring(c,u,v,n=28): return [add(c,add(mul(u,math.cos(2*math.pi*i/n)),mul(v,math.sin(2*math.pi*i/n)))) for i in range(n)]
def tube(P,n=14):
    R=[]
    for i,(x,y,z,r) in enumerate(P):
        a=P[max(i-1,0)][:3];b=P[min(i+1,len(P)-1)][:3];d=norm(sub(b,a));u=norm(cross(d,(0,1,.13)));w=cross(d,u); R.append(ring((x,y,z),mul(u,r),mul(w,r),n))
    return rings(R,n)
def ball(c,r,n=18,k=12):
    return rings([[ (c[0]+r[0]*math.sin(math.pi*j/k)*math.cos(2*math.pi*i/n),c[1]+r[1]*math.sin(math.pi*j/k)*math.sin(2*math.pi*i/n),c[2]+r[2]*math.cos(math.pi*j/k)) for i in range(n)] for j in range(1,k)],n)
HEAD=[(1.553,-.050,.020,.018),(1.562,-.046,.034,.036),(1.585,-.034,.050,.060),(1.615,-.018,.062,.080),(1.650,-.006,.069,.092),(1.690,.000,.073,.098),(1.730,.004,.072,.096),(1.765,.006,.058,.078),(1.786,.006,.036,.050),(1.795,.006,.012,.016)]
def tri(F): return [(f[0],f[i],f[i+1]) for f in F for i in range(1,len(f)-1)]
def base():
    P=[]; n=36
    P.append((rings([[torso(360*i/n,z) for i in range(n)] for z in [.835+.0225*j for j in range(35)]],n),False))
    P.append((rings([ring((0,cy,z),(rx,0,0),(0,ry,0)) for z,cy,rx,ry in HEAD]),False))
    P.append((ball((0,-.100,1.650),(.011,.016,.022)),False)); P.append((ball((.073,.006,1.662),(.008,.018,.030)),True))
    for name in LIMB:
        R=LIMB[name][2]; lo,hi=R[0][0],R[-1][0]; P.append((rings([[limb(name,360*i/28,lo+(hi-lo)*j/16) for i in range(28)] for j in range(17)]),True))
    P.append((ball((.092,-.046,.508),(.026,.016,.030)),True)) # kneecap
    P.append((ball((0,.012,.850),(.075,.062,.048)),False))
    P.append((ball((.190,.016,1.420),(.046,.046,.046)),True))
    # hand
    P.append((ball((.343,-.030,.862),(.018,.040,.050)),True))
    for i,(y,l) in enumerate(((-.062,.066),(-.041,.076),(-.020,.070),(.000,.054))): P.append((tube([(.344,y*.9,.842,.0100),(.352,y,.842-l*.5,.0092),(.349,y+.002,.842-l*.9,.0082),(.342,y+.004,.842-l*1.25,.0060)]),True))
    P.append((tube([(.334,-.052,.888,.013),(.326,-.082,.862,.0115),(.322,-.094,.836,.0098),(.322,-.097,.818,.0065)]),True))
    # foot
    P.append((rings([ring((x,y,z),(rx,0,0),(0,0,rz)) for x,y,z,rx,rz in((.082,.078,.036,.016,.020),(.082,.066,.040,.028,.036),(.082,.036,.050,.031,.048),(.083,.000,.052,.032,.048),(.086,-.040,.043,.036,.038),(.090,-.085,.030,.042,.026),(.093,-.120,.020,.043,.017),(.094,-.142,.014,.038,.012),(.094,-.152,.012,.026,.007))]),True))
    return [((V,F if sum(dot(V[f[0]],cross(V[f[1]],V[f[2]])) for f in tri(F))>0 else [f[::-1] for f in F]),b) for (V,F),b in P]

# ---------- Blender ----------
def make(path):
    import bpy, struct
    from mathutils.bvhtree import BVHTree
    S=bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    def obj(name,V,F):
        me=bpy.data.meshes.new(name); me.from_pydata(V,[],F); me.update(); me.shade_smooth()
        o=bpy.data.objects.new(name,me); S.collection.objects.link(o); return o
    V=[];F=[]
    for (v,f),both in base():
        for mir in ((0,1) if both else (0,)):
            o=len(V); V+=[(-x,y,z) if mir else (x,y,z) for x,y,z in v]; F+=[tuple(o+i for i in (q[::-1] if mir else q)) for q in f]
    fig=obj('BODY_figure',V,F); bpy.context.view_layer.objects.active=fig
    r=fig.modifiers.new('melt','REMESH'); r.mode='VOXEL'; r.voxel_size=.006
    s=fig.modifiers.new('soft','SMOOTH'); s.factor=.5; s.iterations=5
    d=fig.modifiers.new('light','DECIMATE'); d.ratio=.16
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(fig.evaluated_get(dg)); fig.modifiers.clear(); fig.data=me; me.shade_smooth()
    parts=[]
    for i,k in enumerate(M):
        v,uv,f=patch(k)
        for sg in (1,-1):
            o=obj('MUSCLE_%02d_%s'%(i,'L' if sg>0 else 'R'),[(x*sg,y,z) for x,y,z in v],[q if sg>0 else q[::-1] for q in f])
            if sg>0: parts.append((o.data,k['g']+1,uv))
    # soft shadow: how much open space each point sees
    GA=math.pi*(3-5**.5); R=40; DIR=[]
    for i in range(R):
        z=math.sqrt(1-(i+.5)/R); r=math.sqrt(1-z*z); DIR.append((r*math.cos(GA*i),r*math.sin(GA*i),z))
    V=[];F=[]
    for o in bpy.data.objects:
        b=len(V); V+=[v.co.copy() for v in o.data.vertices]; F+=[tuple(b+i for i in p.vertices) for p in o.data.polygons]
    tree=BVHTree.FromPolygons(V,F)
    def shade(v):
        n=v.normal; a=n.orthogonal().normalized(); b=n.cross(a); p=v.co+n*.0025; s=0
        for x,y,z in DIR:
            h=tree.ray_cast(p,a*x+b*y+n*z,.16)[3]; s+=1 if h is None else (h/.16)**.7*.8
        return round(255*s/R)
    vb=bytearray(); ib=bytearray(); n=0
    def put(me,g,uv):
        nonlocal n
        me.calc_loop_triangles()
        for v,t in zip(me.vertices,uv): vb.extend(struct.pack('<3h4B',*(round(c*16000) for c in v.co),shade(v),g,round(t[0]*255),round(t[1]*255)))
        for t in me.loop_triangles: ib.extend(struct.pack('<3H',*(n+i for i in t.vertices)))
        n+=len(me.vertices)
    for p in parts: put(*p)
    half=(n,len(ib)//2); me=bpy.data.objects['BODY_figure'].data; put(me,0,[(0,0)]*len(me.vertices))
    open(path,'wb').write(struct.pack('<4I',n,len(ib)//2,*half)+bytes(vb)+bytes(ib))
if __name__=='__main__':
    import sys
    make(sys.argv[sys.argv.index('--')+1])
