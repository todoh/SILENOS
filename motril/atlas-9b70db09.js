window.webFacades=new Set([]);
const T=THREE,$=s=>document.getElementById(s),V=T.Vector3
const H=new Int16Array(Uint8Array.from(atob(dem),c=>c.charCodeAt(0)).buffer);for(let i=1;i<H.length;i++)H[i]+=H[i-1];dem="";
const exA=.4803,exC=Math.cos(exA),exS=Math.sin(exA)
function exWorld(u,v){return [714.38+exC*u-exS*v,1494.47+exS*u+exC*v]}
function exUV(x,z){return [(x-714.38)*exC+(z-1494.47)*exS,(z-1494.47)*exC-(x-714.38)*exS]}
function height(x,z){
 let h=hill7(x,z,baseHeight(x,z))
 if(x>65&&x<320&&z>695&&z<1025)h=huerta.altura(x,z,h)
 if(Math.abs(x-748.64)<16&&Math.abs(z-1457.32)<16)h=32.32+(h-32.32)*T.MathUtils.smoothstep(Math.hypot(x-748.64,z-1457.32),8,16)
 if(x<575||x>755||z<1440||z>1680)return h
 const [u,v]=exUV(x,z)
 const w=Math.min((u+45)/7,(11.5-u)/2.3,(v+25)/9,(171-v)/36,1)
 if(w<=0)return h
 const grade=32.69+Math.min(1,Math.max(0,(v+10)/34))*.34+Math.min(u,0)*.009
 return h+(grade-h)*w
}
function exSolid(x,z){
 if(x<575||x>755||z<1440||z>1680)return false
 const [u,v]=exUV(x,z)
 return u>8.6&&u<11.95&&v> -5&&v<132||
 u> -11&&u< -6&&v>17.15&&v<21.5||
 u> -13&&u< -6.6&&v> -12&&v< -2.7||
 u> -14.2&&u< -9.7&&v> -14.92&&v< -14.21||
 Math.abs(u+6.6)<.36&&(v> -15&&v< -4||v>13&&v<24)||
 u> -31&&u< -22&&v>6&&v<7.7
}
function baseHeight(x,z){
 const u=T.MathUtils.clamp((x+12000)/5-.5,0,4798.999),v=T.MathUtils.clamp((z+10000)/5-.5,0,3998.999)
 const i=Math.floor(u)+4800*Math.floor(v),a=u%1,b=v%1
 return (1-b)*(H[i]*(1-a)+H[i+1]*a)+b*(H[i+4800]*(1-a)+H[i+4801]*a)
}
const scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,1,50000),r=new T.WebGLRenderer({antialias:true,alpha:true})
document.body.append(r.domElement)
function resize(){cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setPixelRatio(Math.min(1.5,devicePixelRatio));r.setSize(innerWidth,innerHeight)}
onresize=resize;resize()
const ctrl=new T.OrbitControls(cam,r.domElement)
ctrl.screenSpacePanning=false;ctrl.maxPolarAngle=1.48;ctrl.minDistance=10;ctrl.maxDistance=23000
scene.fog=new T.FogExp2(0xcfe2e6,.000038)
const loader=new T.TextureLoader(),textures={},tiles=[],topo={value:0}
function texture(id){
 if(!textures[id]){
 const t=textures[id]=loader.load(fotos[id],()=>{dirty=true})
 t.anisotropy=4
 }
 return textures[id]
}
const parkMask={value:null}
const roadOpacity={value:0}
const cut={value:new T.Vector2(-1e6,-1e6)},roadMask={value:new T.DataTexture(new Uint8Array(4),1,1)}
const vertexShader=`
attribute float parentY;uniform float blend; varying vec3 p,n;varying vec2 st;
void main(){p=position;p.y=mix(parentY,p.y,blend);n=normal;st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
`
const cycle={sunlight:{value:new V()},daylight:{value:1},night:{value:0},twilight:{value:0}}
const litoral=crearLitoral()
const fragmentShader=`
uniform sampler2D superficieUrbana; uniform float sectorUrbano; uniform sampler2D costaOeste,costaEste,closePhoto; uniform vec2 quadrant; uniform float photoMix; uniform vec3 sunlight;uniform float daylight,night,twilight;uniform sampler2D photo,roadMask,parkMask; uniform vec2 cut; uniform float roadOpacity;uniform float topo;
varying vec3 p,n;varying vec2 st;
void main(){
 vec2 parkUV=(p.xz-vec2(590.,1460.))/vec2(260.,440.);
 if(all(greaterThan(parkUV,vec2(0.)))&&all(lessThan(parkUV,vec2(1.)))&&texture2D(parkMask,parkUV).a>.48&&distance(cameraPosition.xz,vec2(720.,1650.))<5200.)discard;
 vec2 roadUV=(p.xz-cut)/160.;
 if(roadOpacity>.999&&all(greaterThan(roadUV,vec2(.0022)))&&all(lessThan(roadUV,vec2(.9978)))){
 vec2 px=vec2(1./480.,0.);
 if(texture2D(roadMask,roadUV).r>.36&&texture2D(roadMask,roadUV-px).r>.36&&texture2D(roadMask,roadUV-px.yx).r>.36&&texture2D(roadMask,roadUV-px.xx).r>.36)discard;
 }
 float d=distance(cameraPosition,p);
 vec3 c=texture2D(photo,(st+quadrant)*.25).rgb;
 if(photoMix>0.)c=mix(c,texture2D(closePhoto,st).rgb,photoMix);
 float l=dot(normalize(n),sunlight);
 c=(c-.4)*1.04+.37;
 if(d<95. && topo<.5){
 vec2 cell=floor(p.xz*60.);
 float grit=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
 c+=(grit-.5)*.135*(1.-smoothstep(8.,95.,d));
 }
 if(topo>.5){
 c=mix(vec3(.24,.48,.39),vec3(.82,.72,.48),smoothstep(0.,700.,p.y));
 c=mix(c,vec3(.96,.93,.87),smoothstep(600.,1600.,p.y));
 float a=abs(fract(p.y/50.+.5)-.5);
 c*=1.-.33*(1.-smoothstep(.005,.01+fwidth(p.y)/50.,a))*smoothstep(1.,8.,p.y);
 }
 c*=clamp(.79+.23*l+topo*.32*l,.42,1.04);
 if(p.y<.15 && p.z>750.){
 float k=smoothstep(2800.,8500.,p.z);
 vec3 water=mix(vec3(.045,.31,.38),vec3(.025,.135,.23),k);
 if(c.b>c.r && c.b<.65)water=mix(water,c,.32);
 c=water;
 }
 if(p.z>2400.&&p.x>=-4096.&&p.x<12288.&&topo<.5){
  vec2 uvCosta=(p.xz-(p.x<4096.?vec2(-4096.,2400.):vec2(4096.,4000.)))/vec2(8192.,4096.);
  if(uvCosta.y>=0.&&uvCosta.y<1.){
   float tipo=floor((p.x<4096.?texture2D(costaOeste,uvCosta).r:texture2D(costaEste,uvCosta).r)*255./16.+.5);
   float grano=fract(52.982*fract(dot(floor(p.xz*12.),vec2(.06711,.005837))))-.5;
   vec3 base=c;
   if(tipo==1.){
    float ola=sin(p.x*.62+sin(p.z*.94))*sin(p.z*1.7+p.x*.15);
    base=mix(vec3(.105,.43,.48),vec3(.055,.218,.31),smoothstep(3350.,5400.,p.z))+.023*ola;
   }
   if(tipo==2.)base=vec3(.78,.70,.57)+grano*.11;
   if(tipo>=3.&&tipo<=7.)base=mix(vec3(.21,.39,.17),vec3(.49,.65,.29),(tipo-3.)*.25)+.028*sin((p.x+p.z)*.49)+grano*.04;
   if(tipo==8.)base=vec3(.88,.81,.65);
   if(tipo==9.)base=vec3(.15,.385,.39);
   if(tipo==10.)base=vec3(.17,.72,.81);
   if(tipo==11.)base=vec3(.68,.65,.59)+grano*.055;
   if(tipo==12.||tipo==13.)base=vec3(.55,.53,.49);
   if(tipo==14.)base=vec3(.31,.325,.335)+grano*.045;
   if(tipo>0.)c=base*clamp(.84+.19*l,.56,1.05);
  }
 }
 if(sectorUrbano>.5&&topo<.5){
  vec4 suelo=texture2D(superficieUrbana,st);
  float grano=fract(52.982*fract(dot(floor(p.xz*32.),vec2(.06711,.005837))))-.5;
  float losa=step(.51,suelo.r);
  vec2 junta=fract(p.xz*vec2(1.7,2.4));
  float borde=1.-smoothstep(.015,.05,min(junta.x,junta.y));
  float detalle=1.-smoothstep(65.,280.,d);
  float moteado=sin(p.x*1.41+p.z)*sin(p.z*2.35-p.x*.75);
  vec3 pavimento=suelo.rgb*(1.+detalle*(grano*.13-losa*borde*.14)+.025*moteado);
  c=mix(c,pavimento*clamp(.79+.23*l,.42,1.04),suelo.a);
 }
 vec3 tint=mix(vec3(.135,.192,.33),vec3(1.),daylight);
 tint*=vec3(1.,1.-.16*twilight,1.-.29*twilight);
 gl_FragColor=vec4(mix(c,vec3(.72,.81,.9),1.-exp(-d*d*1.35e-9))*tint,1.);
}`
// Mallas anidadas. Los puntos nuevos parten de la superficie triangular anterior.
const grids=new Map()
function mesh(x,z,step,parent){
 const n=1000/step,w=n+1,g=new T.BufferGeometry()
 if(!grids.has(n)){
 const plane=new T.PlaneGeometry(1,1,n,n)
 grids.set(n,[plane.index,plane.attributes.uv])
 }
 const [index,uv]=grids.get(n)
 g.setIndex(index);g.setAttribute('uv',uv)
 const pos=new Float32Array(w*w*3),prev=new Float32Array(w*w)
 const old=parent?.attributes.position.array,stride=n/2+1
 for(let j=0,k=0;j<=n;j++)for(let i=0;i<=n;i++,k++){
 const X=x+i*step,Z=z+j*step,idx=3*((j>>1)*stride+(i>>1))+1
 let y
 if(old&&!(i%2||j%2))y=old[idx]
 else if(old&&(!i||!j||i===n||j===n))y=(old[idx]+old[idx+3*(i%2?1:stride)])*.5
 else y=height(X,Z)
 pos[k*3]=X;pos[k*3+1]=y;pos[k*3+2]=Z
 prev[k]=!old?y:i%2&&j%2?(old[idx+3]+old[idx+3*stride])*.5:
 (old[idx]+old[idx+3*(i%2+j%2*stride)])*.5
 }
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('parentY',new T.BufferAttribute(prev,1))
 g.computeVertexNormals();g.computeBoundingSphere()
 return g
}














for(let j=0;j<20;j++)for(let i=0;i<24;i++){
 const x=i*1000-12000,z=j*1000-10000,id='a'+(i>>2)+(j>>2)
 const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{superficieUrbana:{value:null},sectorUrbano:{value:0},...litoral,...cycle,roadOpacity,topo,parkMask,cut,roadMask,blend:{value:1},quadrant:{value:new T.Vector2(i%4,3-j%4)},closePhoto:{value:texture(id)},photoMix:{value:0},photo:{value:texture(id)}}})
 const item=new T.Mesh(undefined,mat)
 scene.add(item)
 tiles.push({i,j,x,z,id,item})
}
const bands={20:7100,10:3200,5:1450}
let streaming=false
function detail(){
 const p=cam.position
 let candidate,priority=Infinity
 streaming=false
 for(const t of tiles){
 const {x,z,i,j,item,id}=t,u=item.material.uniforms
 if(!t.levels){
 if(x>=-2000&&x<3000&&z>=-1000&&z<3000){
 const central=x>=-1000&&x<2000&&z>=0&&z<2000
 u.superficieUrbana.value=pavimentoUrbano(x,z,central?2048:1024)
 u.sectorUrbano.value=1
 }
 t.levels={40:mesh(x,z,40)};item.geometry=t.levels[40];t.step=40
 t.mid=new V(x+500,height(x+500,z+500),z+500)
 if(i>=10&&i<15&&j>=9&&j<14)u.closePhoto.value=texture('u'+(i-10)+(j-9))
 }
 const d=t.mid.distanceTo(p)
 u.photoMix.value=u.closePhoto.value!==u.photo.value&&u.closePhoto.value.image?1-T.MathUtils.smoothstep(d,1400,2700):0
 const want=d<1450?5:d<3200?10:d<7100?20:40
 let s=t.step
 if(s>want&&u.blend.value===1){
 if(t.levels[s/2]){s/=2;u.blend.value=0}
 else if(d<priority){candidate=t;priority=d}
 streaming=true
 }
 if(s<40){
 const fade=1-T.MathUtils.smoothstep(d,bands[s]*.73,bands[s])
 const a=u.blend.value
 u.blend.value=a+T.MathUtils.clamp(fade-a,-.18,.18)
 if(Math.abs(fade-u.blend.value)<.0001)u.blend.value=fade
 else streaming=true
 if(!u.blend.value&&s<want){s*=2;u.blend.value=1;streaming=true}
 }
 t.step=s;item.geometry=t.levels[s]
 for(const level of [5,10,20])if(level<s&&t.levels[level]&&d>bands[level]*1.35){
 t.levels[level].dispose();delete t.levels[level]
 }
 }
 if(candidate){
 const {levels,x,z,step}=candidate
 levels[step/2]=mesh(x,z,step/2,levels[step])
 }
}













const blocks=new Map(),groves=new Map()
function cells(grid,x,z,X,Z,obj){
 for(let i=Math.floor(x/20);i<=X/20;i++)for(let j=Math.floor(z/20);j<=Z/20;j++){
 const id=i*5000+j
 if(!grid.has(id))grid.set(id,[])
 grid.get(id).push(obj)
 }
}
for(const [,rings] of casas){
 let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity
 for(const [a,b] of rings[0]){x=Math.min(x,a);z=Math.min(z,b);X=Math.max(X,a);Z=Math.max(Z,b)}
 cells(blocks,x-.4,z-.4,X+.4,Z+.4,rings)
}
function blocked(x,z,trees=true){
 if(huerta.choca(x,z))return true
 if(x>763&&x<770&&z>1455&&z<1466&&Math.abs((x-766.8)*.943+(z-1458)*.334)<1.12&&Math.abs((x-766.8)*.334-(z-1458)*.943+2.5)<4.82)return true
 if((x-748.64)**2+(z-1457.32)**2<48||exSolid(x,z)||solid7(x,z))return true
 const id=Math.floor(x/20)*5000+Math.floor(z/20)
 for(const rings of blocks.get(id)||[]){
 if(huerta.sustituidos.has(rings))continue
 let inside=false
 for(const path of rings){
 let [a,b]=path[path.length-1]
 for(const [u,v] of path){
 if((b>z)!=(v>z)&&x<a+(z-b)*(u-a)/(v-b))inside=!inside
 const dx=u-a,dz=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
 if((x-a-t*dx)**2+(z-b-t*dz)**2<.12)return true
 a=u;b=v
 }
 }
 if(inside)return true
 }
 return trees&&(groves.get(id)||[]).some(([a,b])=>(x-a)**2+(z-b)**2<.27)
}
function spawn(p,limit=250){
 for(let radius=0;radius<=limit;radius+=.8){
 for(let i=0;i<Math.max(1,Math.ceil(radius*7));i++){
 const x=p.x+radius*Math.cos(i*6.283/Math.ceil(radius*7||1)),z=p.z+radius*Math.sin(i*6.283/Math.ceil(radius*7||1))
 if(!blocked(x,z)&&!obstacles.some(([a,b,r])=>Math.hypot(x-a,z-b)<r)&&height(x,z)>0){p.set(x,height(x,z)+1.7,z);return true}
 }
 }
 return false
}
function move(p,dx,dz){
 const count=Math.ceil(Math.hypot(dx,dz)/.18)
 for(let i=0;i<count;i++){
 const x=p.x+dx/count,z=p.z+dz/count
 if(!obstacles.some(([a,b,r])=>Math.hypot(x-a,p.z-b)<r)&&!simulation.collision(x,p.z)&&!blocked(x,p.z)&&height(x,p.z)>0)p.x=x
 if(!obstacles.some(([a,b,r])=>Math.hypot(p.x-a,z-b)<r)&&!simulation.collision(p.x,z)&&!blocked(p.x,z)&&height(p.x,z)>0)p.z=z
 }
}
const woods=new T.Group()
scene.add(woods)
const detailMaterials=new WeakMap()
function soften(mat,near=120,far=220){
 if(detailMaterials.has(mat))return detailMaterials.get(mat)
 const variant=mat.clone()
 variant.customProgramCacheKey=()=> 'distance-'+near+'-'+far
 variant.onBeforeCompile=s=>{
 s.vertexShader='varying float lodRange;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
 lodRange=length(mvPosition.xyz);`)
 s.fragmentShader='varying float lodRange;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
 float lodNoise=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
 if(lodNoise<smoothstep(${near}.0,${far}.0,lodRange))discard;`)
 }
 detailMaterials.set(mat,variant)
 return variant
}
const bark=new T.MeshLambertMaterial({color:0x634633}),leaf=new T.MeshLambertMaterial({})
const trunk=new T.CylinderGeometry(.075,.19,1,7),crown=new T.IcosahedronGeometry(1,1)
const dummy=new T.Object3D()
for(const tree of arboles){
 const [x,z]=tree
 if(!park7(x,z)&&!huerta.zona(x,z)&&!blocked(x,z,false)&&height(x,z)>0)cells(groves,x-.55,z-.55,x+.55,z+.55,tree)
}
let forestCenter=new V(1e6,0,0)
function forest(p){
 woods.visible=p.y-height(p.x,p.z)<700
 if(!woods.visible||forestCenter.distanceTo(p)<65)return
 forestCenter.copy(p)
 for(const m of woods.children)m.dispose()
 woods.clear()
 const trees=new Set()
 for(let i=Math.floor((p.x-380)/20);i<=(p.x+380)/20;i++)
 for(let j=Math.floor((p.z-380)/20);j<=(p.z+380)/20;j++){
 const list=groves.get(i*5000+j)
 if(list)for(const tree of list)trees.add(tree)
 }
 const nearby=Array.from(trees).filter(([x,z])=>(x-p.x)**2+(z-p.z)**2<380**2&&!(walking&&mappedTree(x,z)&&Math.hypot(x-p.x,z-p.z)<69))
 if(!nearby.length)return
 const stems=new T.InstancedMesh(trunk,soften(bark,450,690),nearby.length),tops=new T.InstancedMesh(crown,soften(leaf,450,690),nearby.length*4)
 nearby.forEach(([x,z,h],i)=>{
 const y=height(x,z),radius=h*.245,s=Math.sin(x*11+z)*.5+.5
 dummy.position.set(x,y+h*.32-.25,z);dummy.scale.set(1,h*.64+.5,1);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix)
 for(let j=0;j<4;j++){
 const a=j*2.094+s*5,k=j?radius*.56:0
 dummy.position.set(x+k*Math.cos(a),y+h*(j?.65:.79),z+k*Math.sin(a))
 dummy.scale.set(radius*.79,h*.21,radius*.76);dummy.updateMatrix()
 tops.setMatrixAt(i*4+j,dummy.matrix);tops.setColorAt(i*4+j,new T.Color().setHSL(.21+s*.07,.32+s*.15,.22+.09*s+(j?0:.06)))
 }
 })
 stems.castShadow=tops.castShadow=true;woods.add(stems,tops)
}

const city=new T.Group()
city.visible=true;scene.add(city)
const hemi=new T.HemisphereLight(0xfffaf0,0x8997a8,1.6);scene.add(hemi)
const sun=new T.DirectionalLight(0xfff1de,.64);sun.position.set(-5,9,4);scene.add(sun)
const townPhoto=loader.load('data:image/jpeg;base64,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',()=>dirty=true)
// Shared by the solid, street trim and window shader.
const perfiles=casas.map(([floors,rings],id)=>{
 const [x,z]=rings[0][0]
 const base=height(x,z)
 const muestra=typeof cubiertasIGN==='undefined'?null:cubiertasIGN[id]
 const estimada=Math.abs(levels[id])||3*floors
 const medida=muestra?muestra[0]-base:0
 const fiable=medida>=2.45*floors&&medida<=4.2*floors+1&&Math.abs(medida-estimada)<Math.max(3,estimada*.27)
 const protegida=x>570&&x<850&&z>1370&&z<1700||id===23981
 const ajustar=fiable&&levels[id]<=0&&!protegida
 const high=ajustar?medida:estimada
 let hash=0
 for(const char of parcelas[id]||String(id))hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0
 const patron=hash%4096
 const seed=patron/4096
 const detalle=window.detalleFachadas?.[parcelas[id]]
 const perfil=window.fotosLocales?.[parcelas[id]]
 const foto=perfil?.length?perfil:detalle?.wall
 let paso=0
 if(foto?.[3]){
  const lados=rings[0].map(([a,b],i)=>{
   const [u,v]=rings[0][(i+1)%rings[0].length]
   return Math.hypot(u-a,v-b)
  })
  paso=Math.max(...lados)*.625/foto[3]
 }
 const spacing=paso>=2.4&&paso<=4.6?paso:2.75+1.12*seed
 const color=muestra?muestra[1]:31
 return {high,roof:base+high,seed,spacing,foto,detalle,code:patron+4096*(floors+64*color),fiable:ajustar}
})
function buildings(){
 const groups=new Map(),materials={}
 for(const [index,[floors,rings]] of casas.entries()){
 if(index>=25247&&index<=25266)continue
 if(huerta.ids.has(index)||index===23836||index===23837)continue
 if(index>=25531&&index<=25533)continue
 const [x,z]=rings[0][0],key=Math.floor(x/500)+','+Math.floor(z/500)
 if(!groups.has(key))groups.set(key,{p:[],c:[],frente:[],idx:[]})
 const {p,c,frente,idx}=groups.get(key)
 const paths=rings.map(r=>r.map(([x,z])=>new T.Vector2(x,z)))
 const faces=T.ShapeUtils.triangulateShape(paths[0],paths.slice(1))
 const base=p.length/3,{high,roof,code}=perfiles[index]
 for(const path of paths){
 const first=p.length/3
 for(const v of path){
 const a=p.length/3,b=a+2===first+path.length*2?first:a+2
 p.push(v.x,roof,v.y,v.x,height(v.x,v.y)-1,v.y)
 c.push(roof,high/floors,code,roof,high/floors,code)
 const {foto,spacing}=perfiles[index]
 const rgb=foto?.length?foto.slice(0,3):[0,0,0]
 frente.push(...rgb,spacing,...rgb,spacing)
 idx.push(a,b,a+1,b,b+1,a+1)
 }
 }
 for(const [a,b,d] of faces)idx.push(base+a*2,base+d*2,base+b*2)
 }
 for(const [key,{p,c,frente,idx}] of groups){
 const [x,z]=key.split(',').map(a=>Number(a)*500)
 const hd=x>=-2000&&x<3000&&z>=-1000&&z<4000
 const size=hd?1000:4000
 const i=Math.floor((x+(hd?2000:12000))/size),j=Math.floor((z+(hd?1000:10000))/size)
 const id=(hd?'u':'a')+i+j
 const ox=i*size-(hd?2000:12000),oz=j*size-(hd?1000:10000)
 if(!materials[id])materials[id]=facadeMaterial(id,ox,oz,size)
 const mat=materials[id]
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setAttribute('frente',new T.Float32BufferAttribute(frente,4))
 g.setIndex(idx);const flat=g.toNonIndexed();flat.computeVertexNormals();const block=new T.Mesh(flat,mat);block.receiveShadow=block.castShadow=true;flat.computeBoundingSphere();city.add(block);g.dispose()
 }
}
let dirty=true,walking=false,yaw=0,pitch=0,drag=null,last=0,changed=true
const keys=new Set(),target=ctrl.target
ctrl.addEventListener('change',()=>dirty=true)
function view(x,z,d){
 target.set(x,height(x,z),z);cam.position.copy(target).add(new V(0,d*.63,d*.78));ctrl.update();dirty=changed=true
}
function foot(on){
 resetTravel()
 if(!on)simulation.stop()
 cam.fov=52;walking=on;ctrl.enabled=!on;keys.clear()
 if(on){yaw=ctrl.getAzimuthalAngle();pitch=0;cam.position.copy(target)
 rebuild(target);if(!spawn(cam.position)){foot(false);$('msg').textContent='Selecciona un punto en tierra';setTimeout(()=>$('msg').textContent='',2500);return}
 cam.fov=65
 }
 setTravelUI()
 dirty=changed=true
}
const streets=new T.Group(),pick=$('pick'),names=new Map()
scene.add(streets)
for(const [,w,name,line] of roads){
 if(name&&line.length>1&&(!names.has(name)||names.get(name).length<line.length))names.set(name,line)
}
for(const name of [...names.keys()].sort((a,b)=>a.localeCompare(b,'es')))$('names').append(new Option(name,name))
let choosing=false
function choose(on){
 choosing=on;$('walk').textContent=on?'Cancelar':'A pie'
 $('msg').textContent=on?'Pulsa en el terreno para aparecer · Esc para cancelar':''
}
function enter(x,z,a){
 pick.close();choose(false)
 target.set(x,height(x,z),z);foot(true)
 if(walking){yaw=a;simulation.audioStart()}
}
$('plaza').onclick=()=>{enter(502,1272,-1.38);pitch=.155}
$('start').onclick=()=>{
 const line=names.get($('street').value)
 if(!line){$('street').setCustomValidity('Elige una calle de la lista');$('street').reportValidity();return}
 const i=Math.floor(line.length/2),[x,z]=line[i-1],[u,v]=line[i]
 enter((x+u)/2,(z+v)/2,Math.atan2(x-u,z-v))
}
$('street').oninput=e=>e.target.setCustomValidity('')
$('map').onclick=()=>{pick.close();choose(true)}
$('cancel').onclick=()=>pick.close()
let initial
r.domElement.addEventListener('pointerdown',e=>initial=[e.clientX,e.clientY])
r.domElement.addEventListener('click',e=>{
 if(!choosing||!initial||Math.hypot(initial[0]-e.clientX,initial[1]-e.clientY)>5)return
 const ray=new T.Raycaster()
 ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},cam)
 const hit=ray.intersectObjects(tiles.map(t=>t.item))[0]
 if(!hit||hit.point.y<=0){$('msg').textContent='Selecciona tierra firme';return}
 enter(hit.point.x,hit.point.z,ctrl.getAzimuthalAngle())
})
r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;r.shadowMap.type=T.PCFSoftShadowMap
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:300})
sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.045;sun.shadow.bias=-.00015
scene.add(sun.target)
$('hour').oninput=()=>dirty=true
// Índices de 80 m. Los segmentos largos pertenecen a todos los sectores que atraviesan.
function grid80(){
 const map=new Map(),cell=x=>Math.floor(x/80)
 function add(o,x,z,u=x,v=z){
 for(let i=cell(Math.min(x,u));i<=cell(Math.max(x,u));i++)
 for(let j=cell(Math.min(z,v));j<=cell(Math.max(z,v));j++){
 const k=i*5000+j
 if(!map.has(k))map.set(k,[])
 map.get(k).push(o)
 }
 }
 function query(x,z,r){
 const found=new Set()
 for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
 const list=map.get(i*5000+j)
 if(list)for(const obj of list)found.add(obj)
 }
 return Array.from(found)
 }
 return {add,query}
}
const roadIndex=grid80(),poi=grid80(),urbanTrees=new Map()
for(const road of roads){
 const path=road[3]
 for(let j=1;j<path.length;j++)roadIndex.add(road,...path[j-1],...path[j])
}
for(const item of lugares){
 const [x,z,k]=item
 if(park7(x,z))continue
 poi.add(item,x,z)
 if(k==='tree')cells(urbanTrees,x-3,z-3,x+3,z+3,item)
}
function mappedTree(x,z){
 return urbanTrees.get(Math.floor(x/20)*5000+Math.floor(z/20))?.some(([u,v])=>(x-u)**2+(z-v)**2<9)
}
function localPOI(p,r){
 return poi.query(p.x,p.z,r).filter(([x,z])=>Math.abs(p.x-x)<r&&Math.abs(p.z-z)<r)
}

r.outputEncoding=T.sRGBEncoding; r.toneMapping=T.ACESFilmicToneMapping; r.toneMappingExposure=.72
const pbr={}
for(const [id,url] of Object.entries(mapasPBR)){
 const t=loader.load(url,()=>dirty=true)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy())
 pbr[id]={value:t}
}
function surfaceShader(s,sets,variables,code){
 const uniforms={}
 for(const [key,name] of Object.entries(sets)){
 for(const [suffix,channel] of [['C','Diffuse'],['N','nor_gl'],['R','Rough']])uniforms[key+suffix]=pbr[name+'_'+channel]
 }
 Object.assign(s.uniforms,uniforms)
 const fields=Object.keys(uniforms).map(k=>'uniform sampler2D '+k+';').join('\n')
 s.vertexShader='varying vec3 worldP,worldN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworldP=position;worldN=normal;')
 s.fragmentShader='varying vec3 worldP,worldN;\n'+fields+'\n'+variables+'\n'+s.fragmentShader
 .replace('#include <color_fragment>',code)
 .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(surfaceR,.23,1.);')
 .replace('#include <normal_fragment_maps>',`
 vec3 axis=normalize(mat3(viewMatrix)*surfaceU);
 vec3 upAxis=normalize(mat3(viewMatrix)*surfaceV);
 normal=normalize(normal+surfaceB.x*axis+surfaceB.y*upAxis);
 `)
}
const groundMat=new T.MeshStandardMaterial({vertexColors:true,transparent:true})
groundMat.onBeforeCompile=s=>{Object.assign(s.uniforms,{roadMask,cut});surfaceShader(s,{road:'asphalt_02',stone:'pavement_01',tile:'concrete_pavement_02'},'uniform sampler2D roadMask;uniform vec2 cut;',`
 vec2 p=worldP.xz;
 vec2 plaza=p-vec2(510.,1270.);
 vec2 grid=mat2(.986,.164,-.164,.986)*plaza;
 float paved=smoothstep(.32,.54,vColor.r);
 float curb=smoothstep(.64,.73,vColor.r);
 float plazaZone=1.-smoothstep(14.,16.,max(abs(grid.x),abs(grid.y)*.45));
 vec2 a=p/5.,b=grid/4.,c=grid/5.;
 vec3 albedo=mix(texture2D(roadC,a).rgb*.8,mix(texture2D(tileC,b).rgb,texture2D(stoneC,c).rgb,plazaZone),paved);
 float surfaceR=mix(texture2D(roadR,a).r,mix(texture2D(tileR,b).r,texture2D(stoneR,c).r,plazaZone),paved);
 vec2 surfaceB=(mix(texture2D(roadN,a).rg,mix(texture2D(tileN,b).rg,texture2D(stoneN,c).rg,plazaZone),paved)-.5)*1.25;
 vec3 surfaceU=vec3(1.,0.,0.),surfaceV=vec3(0.,0.,1.);
 float border=1.-smoothstep(.085,.11,abs(abs(grid.x)-8.));
 albedo*=1.-.33*border*plazaZone*paved;
 albedo=mix(albedo,albedo*.68+vec3(.21),curb);
 vec2 av=mat2(.88686,-.46205,.46205,.88686)*(p-vec2(714.38,1494.47));
 float u=av.x,v=av.y;
 if(u> -42.&&u<12.&&v> -26.&&v<146.){
 float edgeAA=clamp(fwidth(u)+fwidth(v),.002,.08);
 if(u< -4.&&paved>.5){
 vec2 cell=vec2(1.,1.73205);
 vec2 m=av/.53;
 vec2 h1=mod(m,cell)-.5*cell,h2=mod(m-.5*cell,cell)-.5*cell;
 vec2 q=dot(h1,h1)<dot(h2,h2)?h1:h2;
 float shade=fract(sin(dot(floor((m-q)*5.),vec2(41.55,3.8)))*4375.);
 vec2 r=abs(q);
 float seam=smoothstep(.486-edgeAA,.5,max(r.x,dot(r,vec2(.5,.866))));
 albedo=(.54+.34*albedo)*vec3(1.,.959,.887)*(.9+.16*shade-.16*seam);
 if(u< -17.&&v>7.&&mod(v,6.)<.17)albedo*=.62;
 }
 float bike=u-5.;
 float along=v;
 if(v< -9.&&u<0.){
 vec2 bend=av-vec2(-13.,-9.);
 bike=length(bend)-6.3;along=atan(bend.y,bend.x)*6.3;
 if(u< -13.)bike=abs(v+15.3);
 }else if(u<0.)bike=u+6.6;
 if(abs(bike)<1.17&&(u>0.||v<.3)&&v<137.){
 albedo=vec3(.53,.265,.227)*(.78+texture2D(roadC,p/3.).rgb*.63);
 if(abs(bike)>1.09||abs(bike)<.054&&mod(along,2.)<.93)albedo=vec3(.84,.80,.69);
 }
 if(u>6.25&&paved>.5){
 vec2 joint=abs(fract(av*vec2(3.2,5.))-.5);
 albedo=vec3(.76,.60,.48)*(.78+albedo*.54)*(1.-.28*smoothstep(.46-edgeAA,.5,max(joint.x,joint.y)));
 }
 if(abs(v)<1.95&&abs(u)<3.65&&mod(u+.21,.88)<.46||abs(u)<.063&&v>4.&&mod(v,4.)<2.5||abs(abs(u)-3.28)<.06&&v>2.||abs(v+20.)<2.&&abs(u+19.)<4.&&mod(u,.9)<.45)albedo=vec3(.86,.83,.75)*(.81+.47*albedo);
 if(abs(v)<1.9&&abs(abs(u)-4.18)<.43){
 float dots=1.-smoothstep(.15,.26,length(fract(av*15.)-.5));
 albedo=vec3(.65,.39,.33)*(.88+.21*dots);
 }
 }

 if(abs(length(p-vec2(748.64,1457.32))-7.38)<.09)albedo=vec3(.85,.82,.72);
 if(p.x>600.&&p.x<818.&&p.y>1360.&&p.y<1500.){
 
 if(paved>.5&&p.x>762.&&p.x<791.&&p.y>1442.&&p.y<1477.){
 vec2 brick=mat2(.946,.325,-.325,.946)*p;
 vec2 st=brick*vec2(4.,8.);
 st.x+=mod(floor(st.y),2.)*.5;
 vec2 f=abs(fract(st)-.5);
 float joint=smoothstep(.43,.5,max(f.x,f.y));
 float band=step(2.83,mod(brick.y,3.));
 albedo=mix(vec3(.63,.346,.254),vec3(.49,.48,.45),max(joint*.74,band))*(.76+.47*albedo);
 }
 if(paved>.5&&p.x>758.&&p.y>1478.){
 vec2 f=abs(fract(p*vec2(2.,3.))-.5);
 albedo=mix(vec3(.82,.74,.62),vec3(.71,.49,.42),step(1.7,mod(p.x-p.y*.27,3.6)))*(.74+.44*albedo)*(1.-.24*smoothstep(.456,.5,max(f.x,f.y)));
 }
 if(paved<.5){
 vec2 t9=mat2(.334,.943,-.943,.334)*(p-vec2(766.8,1458.));
 if(abs(t9.x)<7.6&&(abs(abs(t9.y)-1.22)<.055||abs(t9.y)<1.22&&abs(mod(t9.x+2.55,5.)-2.5)<.065))albedo=vec3(.95,.71,.22);
 vec2 tr=mat2(.73,.683,-.683,.73)*(p-vec2(772.,1433.));
 vec2 sal=mat2(.99,.14,-.14,.99)*(p-vec2(690.,1461.));
 if(abs(tr.x)<1.83&&abs(tr.y)<5.4&&mod(tr.y,.92)<.49||
 abs(sal.x)<1.81&&abs(sal.y)<6.8&&mod(sal.y,.95)<.48||
 abs(p.y-1418.4)<1.75&&abs(p.x-749.1)<3.7&&mod(p.x,.92)<.49||
 abs(p.y-1388.)<1.6&&abs(p.x-748.)<3.6&&mod(p.x,.94)<.48||
 abs(p.x-749.4)<.05&&p.y<1414.&&p.y>1391.&&mod(p.y,4.)<2.)albedo=vec3(.85,.82,.73)*(.82+.55*albedo);
 }
 }
 ${huerta.pavimento}
 float occlusion=1.-.24*smoothstep(.15,.55,length(worldN.xz));
 float ao=texture2D(roadMask,(p-cut)/160.).g;
 diffuseColor.rgb=pow(albedo,vec3(2.2))*occlusion*(1.-.72*ao);
`)}
function facadeMaterial(id,ox,oz,size){
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
 const aerial=texture(id)
 mat.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{...cycle,town:{value:townPhoto},aerial:{value:aerial},tileInfo:{value:new V(ox,oz,size)}})
 s.vertexShader='attribute vec4 frente; varying vec4 perfilFoto;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nperfilFoto=frente;')
 surfaceShader(s,{stucco:'grey_plaster'},'varying vec4 perfilFoto;uniform float night;uniform sampler2D town,aerial;uniform vec3 tileInfo;',`
 float lit=0.;vec3 fac=vColor,v=worldP;
 vec3 n=normalize(worldN)*(gl_FrontFacing?1.:-1.);
 vec3 surfaceU=abs(n.y)>.9?vec3(1.,0.,0.):normalize(vec3(-n.z,0.,n.x)),surfaceV=vec3(0.,1.,0.);
 vec2 surfaceB=vec2(0.);
 float surfaceR=.85;
 vec2 geo=(v.xz-tileInfo.xy)/tileInfo.z;
 vec3 paint=texture2D(aerial,vec2(geo.x,1.-geo.y)).rgb;
 if(abs(n.y)<.9){
 float seed=mod(fac.z,4096.)/4096.;
 float floors=mod(floor(fac.z/4096.),64.);
 float u=dot(v,surfaceU)/perfilFoto.w+seed;
 float t=min(floors-.002,(fac.x-v.y)/max(2.4,fac.y));
 vec2 st=vec2(u,v.y/3.);
 vec2 q=abs(fract(vec2(u,t))-.5);
 float family=fract(seed*37.31);
 vec3 plaster=mix(vec3(.97,.95,.9),vec3(.82,.63,.46),seed*seed);
 if(family<.18)plaster=mix(vec3(.87,.86,.81),vec3(.67,.72,.72),seed);
 if(family>.83)plaster=mix(vec3(.93,.79,.64),vec3(.72,.39,.29),seed);
 if(family>.91&&distance(cameraPosition,v)<90.){
  vec2 brick=vec2(u*12.,v.y*13.);
  brick.x+=.5*mod(floor(brick.y),2.);
  plaster=mix(plaster,vec3(.83,.78,.70),.42*step(.91,max(fract(brick.x),fract(brick.y))));
 }
 if(perfilFoto.r>0.)plaster=mix(plaster,perfilFoto.rgb/255.,.85);
 q.x*=.86+.36*fract(seed*19.);
 q.y*=.91+.2*family;
 paint=plaster;
 float dist=distance(cameraPosition,v);
 if(dist>=300.&&dist<1550.){
  float pane=(1.-smoothstep(.17,.26,q.x))*(1.-smoothstep(.24,.35,q.y));
  paint=mix(paint,vec3(.30,.39,.43),pane*(1.-smoothstep(600.,1550.,dist))*.76);
 }
 if(dist<300.){
 vec3 grain=texture2D(stuccoC,st).rgb;
 paint*=clamp(.65+.68*grain,.62,1.19);
 surfaceB=(texture2D(stuccoN,st).rg-.5)*.8;
 surfaceR=texture2D(stuccoR,st).r;
 paint*=1.-.22*smoothstep(.46,.49,q.y);
 bool bottom=t>floors-1.&&floors>1.;
 bool shop=bottom&&seed>.64;
 bool door=bottom&&mod(floor(u),3.)==0.;
 if((shop||door)&&q.x<(shop?.46:.235)&&fract(t)>.19){
 float edge=shop?.43:.205;
 float pane=fract(u*4.);
 paint=vec3(.18,.20,.205);
 if(q.x<edge&&fract(t)>.235&&pane>.035){
 lit=shop?.38+.15*sin(u*6.):.09;vec3 ray=reflect(normalize(v-cameraPosition),n);
 float gradient=clamp(.27+ray.y*.6+.15*sin(u*8.+ray.x*5.),0.,1.);
 paint=mix(vec3(.055,.078,.09),vec3(.53,.65,.71),gradient);
 if(door&&q.x<.014&&fract(t)>.54&&fract(t)<.71)paint=vec3(.78,.68,.44);
 surfaceB=vec2(0.);surfaceR=.27;
 }
 }else if(!shop&&!door&&q.x<.245&&q.y<.34){
 paint=vec3(.84,.80,.71);
 if(q.x<.213&&q.y<.30){
 surfaceB=vec2(0.);surfaceR=.25;
 vec3 refl=reflect(normalize(v-cameraPosition),n);
 float shade=fract(sin(floor(u)*4.+floor(t)*14.+seed)*256.);
 paint=mix(vec3(.08,.11,.13),vec3(.47,.65,.79),smoothstep(-.4,.65,refl.y)*.7+shade*.23);
 if(shade>.58&&fract(t)>.23+shade*.29&&q.x>.01&&q.y>.01&&q.x<.197)lit=(.16+.44*shade)*(.87+.13*cos(u*18.))*(1.-.4*q.y);
 if(q.x<.009||q.y<.008||q.x>.201)paint=vec3(.23,.22,.21);
 if(fract(t)<.23+shade*.29){paint=vec3(.72,.69,.62)*(.87+.13*sin(t*240.));surfaceR=.65;}
 }
 }
 }
 vec2 rel=v.xz-vec2(521.03,1258.16);
 float along=dot(rel,vec2(.164,.986));
 if(abs(dot(rel,vec2(.986,-.164)))<.24&&along>-.05&&along<18.22){
 float h=clamp(1.-(fac.x-v.y)/(3.*fac.y),0.,1.);
 lit=0.;paint=texture2D(town,vec2(.185+along/18.15*.696,h*.947)).rgb;
 float beam=abs(fract(along/4.55)-.5);
 float pool=exp(-beam*beam/(.013+h*h*.17))*(1.-.58*h);
 totalEmissiveRadiance+=night*vec3(1.,.64,.34)*pow(paint,vec3(2.2))*(.12+pool*.85);
 surfaceB*=.2;surfaceR=.8;
 }
 }
 if(abs(n.y)>.9){
  float tone=floor(fac.z/262144.);
  vec3 roof=paint;
  if(tone==5.||tone==6.)roof=vec3(.69,.38,.27);
  else if(tone==0.||tone==10.||tone==18.)roof=vec3(.86,.83,.76);
  else if(tone<31.)roof=mix(paint,vec3(.61,.58,.54),.45);
  float joint=step(.96,fract((v.x+v.z*.15)*3.));
  paint=mix(roof,paint,.32)*(1.-.09*joint);
 }
 diffuseColor.rgb=pow(paint,vec3(2.2))*.83;
 totalEmissiveRadiance+=night*vec3(1.,.51,.19)*lit;
 `)
 }
 return mat
}
// Local civil time, including the two daylight-saving transitions.
const madrid=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const localStamp=t=>madrid.format(t),rad=Math.PI/180
function midnight(day){
 const utc=Date.parse(day+'T00:00:00Z')
 const [hh,mm]=localStamp(utc).slice(-5).split(':').map(Number)
 return utc-(60*hh+mm)*60000
}
function solar(t){
 // Solar longitude, right ascension and local sidereal angle relative to J2000.
 const days=t/86400000-10957.5,lat=36.74522*rad
 const M=(357.5291+.98560028*days)*rad
 const lon=(280.46646+.98564736*days+1.9148*Math.sin(M)+.02*Math.sin(2*M)+.0003*Math.sin(3*M))*rad
 const eps=(23.43929-.00000036*days)*rad
 const dec=Math.asin(Math.sin(eps)*Math.sin(lon))
 const ha=(280.46061837+360.98564736629*days-3.52063)*rad-Math.atan2(Math.cos(eps)*Math.sin(lon),Math.cos(lon))
 const east=-Math.cos(dec)*Math.sin(ha),north=Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(ha)
 const up=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha)
 // Meridian convergence in UTM zone 30.
 const gamma=Math.atan(Math.tan(-.52063*rad)*Math.sin(lat))
 return new V(east*Math.cos(gamma)-north*Math.sin(gamma),up,-north*Math.cos(gamma)-east*Math.sin(gamma))
}
let dayStart,events,solarTime
const slider=$('hour')
function setDay(day,minutes){
 dayStart=midnight(day)
 const next=new Date(Date.parse(day+'T00:00Z')+86400000).toISOString().slice(0,10)
 slider.max=(midnight(next)-dayStart)/60000-1
 const alt=m=>solar(dayStart+m*60000).y
 let noon=0,rise=0,set=0
 for(let m=1,prev=alt(0);m<=+slider.max;m++){
 const v=alt(m)
 if(v>alt(noon))noon=m
 if(prev<-.01454&&v>=-.01454)rise=m
 if(prev>=-.01454&&v<-.01454)set=m
 prev=v
 }
 events={rise,set,noon,night:Math.min(set+110,+slider.max)}
 const stamp=m=>localStamp(dayStart+m*60000).slice(-5)
 $('sunrise').textContent='↑ '+stamp(rise);$('sunset').textContent='↓ '+stamp(set)
 const a=100*rise/slider.max,b=100*set/slider.max
 slider.style.background='linear-gradient(90deg,#263463,#5561a4 '+(a-4)+'%,#ffb170 '+a+'%,#93dbea '+(a+7)+'%,#87cfe8 '+(b-7)+'%,#ff955b '+b+'%,#545594 '+(b+4)+'%,#1d2849)'
 slider.value=minutes??noon
 solarTime=null;dirty=true
}
$('date').value=localStamp(Date.now()).slice(0,10)
$('date').onchange=()=>{if(!$('date').value||!$('date').validity.valid)return
 const old=localStamp(dayStart+60000*Number(slider.value)).slice(-5)
 const next=midnight($('date').value)
 let minute=0
 while(minute<1499&&localStamp(next+minute*60000).slice(-5)<old)minute++
 setDay($('date').value,minute)}
$('now').onclick=()=>{const t=Date.now();$('date').value=localStamp(t).slice(0,10);setDay($('date').value,Math.floor((t-midnight($('date').value))/60000))}
for(const el of document.querySelectorAll('[data-moment]'))el.onclick=()=>{slider.value=events[el.dataset.moment];dirty=true}
setDay($('date').value)
const sky=new T.Mesh(new T.SphereGeometry(29000,48,32),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:cycle,
 vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 ray;uniform vec3 sunlight;uniform float daylight,twilight,night;
 float rand(vec3 p){return fract(sin(dot(p,vec3(19.47,12.31,76.37)))*43758.54);}
 void main(){
 vec3 d=normalize(ray);float l=max(dot(d,sunlight),0.);
 float h=pow(max(d.y,0.),.43);
 vec3 top=mix(vec3(.016,.03,.084),vec3(.11,.37,.69),daylight);
 vec3 low=mix(vec3(.11,.145,.22),vec3(.8,.87,.94),daylight);
 low=mix(low,vec3(1.,.49,.21),twilight*(.28+.72*l));
 vec3 c=mix(low,top,h);
 vec3 grid=d*370.;
 float star=rand(floor(grid));
 c+=vec3(.75,.84,1.)*smoothstep(.988,1.,star)*(1.-smoothstep(.03,.33,length(fract(grid)-.5)))*night*smoothstep(.04,.5,d.y);
 vec3 glow=mix(vec3(1.,.38,.13),vec3(1.,.91,.73),smoothstep(.0,.28,sunlight.y));
 c+=glow*(.21*pow(l,12.)+.32*pow(l,280.)+1.8*smoothstep(.999982,.999994,l))*smoothstep(-.075,.012,sunlight.y);
 gl_FragColor=vec4(c,1.);
 }`
}))
sky.renderOrder=-10;scene.add(sky)
const bulbs=Array.from({length:5},()=>{const l=new T.PointLight(0xffbf79,0,15,2);scene.add(l);return l})
const lampGlass=new T.MeshStandardMaterial({color:0xffe6be,emissive:0xffb565})
const cityGlow=[]
for(const [k,w,name,line] of roads){
 if(k!==1)continue
 for(let i=1;i<line.length;i++){
 const [x,z]=line[i-1],[u,v]=line[i],len=Math.hypot(u-x,v-z)
 for(let s=9;s<len;s+=27){
 const a=x+(u-x)*s/len,b=z+(v-z)*s/len
 if(Math.abs(a)<12000&&Math.abs(b)<10000)cityGlow.push(a,height(a,b)+5,b)
 }
 }
}
const lights=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(cityGlow,3)),new T.ShaderMaterial({
 uniforms:cycle,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
 vertexShader:`void main(){vec4 eye=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*eye;gl_PointSize=clamp(4600./max(1.,-eye.z),2.,11.);}`,
 fragmentShader:`uniform float night;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.61,.26,night*(.78*exp(-r*r*85.)+.23*exp(-r*r*13.)));}`
}))
scene.add(lights)
function atmosphere(p){
 const time=dayStart+60000*Number(slider.value)
 if(time!==solarTime){
 changedShadow=true
 solarTime=time
 const dir=cycle.sunlight.value.copy(solar(time)),e=Math.asin(dir.y)/rad
 const smooth=(a,b)=>T.MathUtils.smoothstep(e,a,b)
 const day=cycle.daylight.value=smooth(-8,10),night=cycle.night.value=1-smooth(-5,3)
 const warm=cycle.twilight.value=smooth(-10,-2)*(1-smooth(0,17))
 $('clock').textContent=localStamp(time).slice(-5)
 $('phase').textContent=e< -6?'Noche':e<5?(dir.x>0?'Amanecer':'Atardecer'):'Día'
 $('phase').title='Elevación solar '+e.toFixed(1)+'°'
 slider.setAttribute('aria-valuetext',$('clock').textContent+' · '+$('phase').textContent)
 sun.color.setRGB(1,.94-.49*warm,.85-.68*warm)
 sun.intensity=smooth(-.6,8)*(.74+.34*smooth(0,45))
 hemi.color.setRGB(.27+.5*day,.4+.46*day,.87+.13*day)
 hemi.groundColor.setRGB(.2+.53*day,.2+.39*day,.33+.17*day)
 hemi.intensity=.19+.615*day
 r.toneMappingExposure=.92-.33*day
 scene.fog.color.setRGB(.025+.68*day,.045+.74*day,.105+.72*day)
 lampGlass.emissiveIntensity=night*2.7
 }
 const dir=cycle.sunlight.value,focus=walking||flight?p:target
 sky.position.copy(p)
 scene.fog.density=T.MathUtils.lerp(.000038,.00115,T.MathUtils.smoothstep(cam.fov,52,65))
 const extent=walking||flight?62:Math.min(4500,Math.max(90,p.distanceTo(target)*.68))
 sun.target.position.copy(focus)
 sun.position.copy(focus).addScaledVector(dir,extent*3+150)
 const sc=sun.shadow.camera
 if(sc.right!==extent){
 changedShadow=true
 Object.assign(sc,{left:-extent,right:extent,top:extent,bottom:-extent,far:extent*6+450})
 sc.updateProjectionMatrix();sun.shadow.normalBias=extent*.00068;sun.shadow.bias=-.00009
 }
 sun.castShadow=sun.intensity>.01&&(walking||city.visible)
 lights.visible=!walking&&cycle.night.value>.005
 const near=walking&&cycle.night.value>0?localPOI(p,38).filter(([x,z,k])=>k==='street_lamp'&&Math.hypot(x-p.x,z-p.z)<38).sort((a,b)=>Math.hypot(a[0]-p.x,a[1]-p.z)-Math.hypot(b[0]-p.x,b[1]-p.z)):[]
 bulbs.forEach((l,i)=>{const a=near[i];l.intensity=a?cycle.night.value*4:0;if(a)l.position.set(a[0],height(a[0],a[1])+4.47,a[1])})
}

const decor=new T.Group(),trim=new T.MeshStandardMaterial({roughness:.72})
scene.add(decor)
const facades=(()=>{
 const layer=new T.Group(),cache=new Map(),failed=new Set(),plane=new T.PlaneGeometry()
 const control=$('photoMode'),status=$('photoCount'),link=$('photoSource')
 const url=ref=>'fachadas-locales/'+ref+'.webp'
 let enabled=false,next=0,busy=false,check=0,fronts=new Map(),visible=[],selected
 scene.add(layer)
 control.classList.remove('on');control.setAttribute('aria-pressed','false')
 control.onclick=()=>{enabled=!enabled;control.classList.toggle('on',enabled);control.setAttribute('aria-pressed',String(enabled));dirty=true;check=0}
 const direction=new V()
 async function load(ref){
 busy=true
 try{
 let source=url(ref)
 if(location.protocol==='file:'){
  if(!window.detalleFachadas?.[ref])return
  source=await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   window.fotoDisco=(id,data)=>id===ref?resolve(data):reject()
   script.src='fachadas-locales/'+ref+'.js'
   script.onload=script.onerror=()=>{
    script.remove()
    delete window.fotoDisco
    reject()
   }
   document.head.appendChild(script)
  })
 }
 const map=await loader.loadAsync(source)
 map.encoding=T.sRGBEncoding
 map.anisotropy=4
 const mat=new T.MeshStandardMaterial({map,transparent:true,opacity:0,depthWrite:false,roughness:.89})
 const mesh=new T.Mesh(plane,mat);mesh.receiveShadow=true;mesh.visible=false
 layer.add(mesh);cache.set(ref,mesh)
 while(cache.size>24){
 const id=cache.keys().next().value,m=cache.get(id)
 cache.delete(id);layer.remove(m);m.material.map.dispose();m.material.dispose()
 }
 }catch{failed.add(ref);if(failed.size>256)failed.delete(failed.keys().next().value)}
 finally{busy=false;check=0;dirty=true}
 }
 function update(p,now){
 layer.visible=enabled&&walking&&!flight
 if(!layer.visible){status.textContent='';link.hidden=true;return}
 if(now>=check){
 check=now+180;cam.getWorldDirection(direction)
 visible=[]
 for(const f of fronts.values()){
 if(window.webFacades&&!window.webFacades.has(f.ref))continue
 if(!window.detalleFachadas?.[f.ref]&&(location.protocol==='file:'||!window.fotosLocales?.[f.ref]))continue
 const x=p.x-f.X,z=p.z-f.Z,d=Math.hypot(x,z)
 if(d>76||d<1||x*f.nx+z*f.nz<.1||f.roof-f.base<2)continue
 const facing=-(x*direction.x+z*direction.z)/d
 if(facing<-.2)continue
 visible.push({...f,d,rank:d*(2-facing)})
 }
 visible.sort((a,b)=>a.rank-b.rank)
 for(const m of cache.values())m.visible=false
 selected=null
 let count=0
 for(const f of visible.slice(0,8)){
 const m=cache.get(f.ref)
 if(!m){
 if(!busy&&now>next&&!failed.has(f.ref)){next=now+80;load(f.ref)}
 continue
 }
 if(!selected)selected=f.ref
 cache.delete(f.ref);cache.set(f.ref,m)
 m.position.set(f.X+.046*f.nx,(f.roof+f.base)/2,f.Z+.046*f.nz)
 m.rotation.y=Math.atan2(f.nx,f.nz);m.scale.set(f.L-.06,f.roof-f.base,1)
 m.visible=true;count++
 }
 link.hidden=!selected
 if(selected)link.href=url(selected)
 status.textContent=count?' · '+count:busy?' …':''
 }
 for(const m of cache.values())if(m.visible){
 const opacity=.93*(1-T.MathUtils.smoothstep(m.position.distanceTo(p),42,76))
 m.material.opacity+=.09*(opacity-m.material.opacity)
 }else m.material.opacity=0
 }
 return {update,cache,failed,layer,get fronts(){return fronts},set fronts(v){fronts=v;check=0}}
})()

let lastZone=new V(1e6,0,0)
let buildTrim=null
function architecture(p){
 decor.visible=streetDetail
 if(!streetDetail||!decor.visible){buildTrim=null;return}
 if(buildTrim&&buildTrim.p.distanceTo(p)>30)buildTrim=null
 if(!buildTrim&&lastZone.distanceTo(p)>=23)buildTrim={p:p.clone(),task:buildFronts(p.clone())}
 const end=performance.now()+2.1
 while(buildTrim&&performance.now()<end)if(buildTrim.task.next().done)buildTrim=null
}
function* buildFronts(p){
 const parts=[],nearby=new Set(),fronts=new Map()
 let work=0






 for(let x=p.x-85;x<=p.x+95;x+=20)for(let z=p.z-85;z<=p.z+95;z+=20){
 for(const path of blocks.get(Math.floor(x/20)*5000+Math.floor(z/20))||[])nearby.add(path)
 }
 for(const rings of nearby){
 if(++work%8===0)yield
 const id=lookup.get(rings),floors=casas[id][0],ring=rings[0],[x,z]=ring[0]
 if(id>=25247&&id<=25266)continue
 if(huerta.ids.has(id)||id===23836||id===23837)continue
 const {high,roof}=perfiles[id],story=high/floors
 for(let j=0;j<ring.length;j++){
 const [a,b]=ring[j],[c,d]=ring[(j+1)%ring.length],L=Math.hypot(c-a,d-b)
 if(L<2.1||Math.hypot((a+c)/2-p.x,(b+d)/2-p.z)>76)continue
 const ux=(c-a)/L,uz=(d-b)/L
 let nx=-uz,nz=ux
 const free=()=>!blocked((a+c)/2+nx*.8,(b+d)/2+nz*.8,false)
 if(!free()){nx=-nx;nz=-nz;if(!free())continue}
 if(L>=3.3&&id!==23981&&high>2.5&&L<55){
 const X=(a+c)/2,Z=(b+d)/2,ref=parcelas[id]
 for(let s=1;s<=12;s+=1){
 const U=X+nx*s,W=Z+nz*s
 if(blocked(U,W,false))break
 if(codeAt(U,W)<100&&s<12)continue
 const score=Math.min(L,17)*Math.min(high,18)/(s+3)
 if(!fronts.has(ref)||fronts.get(ref).score<score)fronts.set(ref,{ref,X,Z,nx,nz,L,roof,score,base:height(X,Z)+.22})
 break
 }
 }
 function put(u,y,out,w,h,depth,tint){
 parts.push([a+u*ux+out*nx,y,b+u*uz+out*nz,-Math.atan2(uz,ux),w,h,depth,tint])
 }
 put(L/2,roof-.09,.06,L,.19,.31,0xd4cabb)
 put(L/2,roof-.28,.05,L,.12,.19,0xe9dfca)
 if(id===23981){
 put(L/2,roof-6.95,.42,L*.78,.18,.97,0xe3dbc4)
 put(L/2,roof-6.07,.91,L*.78,.055,.05,0x282728)
 for(let t=L*.11;t<L*.89;t+=.16)put(t,roof-6.5,.91,.022,.83,.025,0x263031)
 continue
 }
 const sign=ux*(-nz)+uz*nx
 const {seed,spacing,detalle}=perfiles[id]
 const offset=(a*(-nz)+b*nx)/spacing+seed-Math.floor(seed)
 const [across,along]=exUV((a+c)/2,(b+d)/2)
 const avenue=across< -38&&across> -69&&along> -6&&along<168&&nx*exC+nz*exS>.55&&L>4

 let first=((.5-offset)*sign%1+1)%1*spacing
 for(let u=first;u<L-.81;u+=spacing){
 if(u<.81)continue
 for(let f=0;f<Math.min(avenue?14:8,floors);f++){
 const y=roof-(f+.5)*Math.max(2.4,story)
 if(y<height(a+ux*u,b+uz*u)+.62)continue
 if(detalle?.frame&&f<floors-1&&!avenue){
  const ancho=.245*spacing/(.86+.36*((seed*19)%1))
  const alto=.34*story/(.91+.2*((seed*37.31)%1))
  if(u>ancho&&u+ancho<L){
   for(const lado of [-1,1])put(u+lado*ancho,y,.045,.066,alto*2,.09,detalle.frame)
   put(u,y,.041,.045,alto*2,.08,detalle.frame)
   put(u,y+alto,.06,ancho*2+.09,.08,.14,detalle.frame)
  }
 }
 put(u,y-story*.33,.08,1.66,.1,.25,0xe6dcc8)
 put(u,y+story*.33,.05,1.68,.105,.18,0xdad1bb)
 if(avenue&&f<floors-1&&u>1.45&&u<L-1.45){
 const start=y-story*.41
 put(u,start,.62,3.22,.21,1.34,0xe3d1b3)
 put(u,start+.94,1.23,3.21,.06,.067,0x444c4a)
 put(u,start+.42,1.19,3.2,.72,.08,0xcabda8)
 for(const edge of [-1.52,0,1.52])put(u+edge,start+.8,1.23,.044,.31,.05,0x464540)
 if(Math.sin(f*127+id+Math.floor(u)*72)>.15){
 const color=f%3===0?0x286b51:0x317f64
 for(let k=0;k<8;k++)put(u,start+2.53-k*.09,.11+.148*k,3.07,.116,.186,color)
 put(u,start+1.68,1.2,3.07,.36,.078,color)
 }
 }else if(f===floors-1&&detalle?.accent&&u>1.3&&u<L-1.3&&!avenue){
 put(u,y+.92,.5,2.4,.15,1.04,detalle.accent)
 put(u,y+.78,1,2.4,.22,.05,detalle.accent)
 }else if(f===floors-1&&!detalle&&seed<.24){
 put(u,y+.92,.5,2.4,.15,1.04,id%3?0x31665f:0x9f4e3e)
 put(u,y+.78,1,2.4,.22,.05,id%3?0x29514b:0x793f30)
 }else if(f<floors-1&&(perfiles[id].foto?.[4]??(seed>.52))&&L>4){
 const base=y-story*.36
 put(u,base,.34,1.94,.14,.8,0xd9cebd)
 put(u,base+.91,.71,1.91,.05,.06,0x242729)
 for(let k=-.9;k<=.91;k+=.15)put(u+k,base+.49,.71,.023,.85,.025,0x282b2d)
 for(const side of [-.92,.92])put(u+side,base+.91,.35,.045,.045,.72,0x242729)
 }
 }
 }
 }
 }
 if(!parts.length){swap();return}
 function swap(){
 for(const m of decor.children)m.dispose()
 decor.clear();lastZone.copy(p);facades.fronts=fronts;changedShadow=true
 }
 const batch=new T.InstancedMesh(box,soften(trim),parts.length)
 for(let i=0;i<parts.length;i++){if(i%2048===2047)yield; const [x,y,z,rot,w,h,d,color]=parts[i]
 dummy.position.set(x,y,z);dummy.rotation.set(0,rot,0);dummy.scale.set(w,h,d);dummy.updateMatrix()
 batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,new T.Color(color).convertSRGBToLinear())
 }
 dummy.rotation.set(0,0,0);batch.receiveShadow=batch.castShadow=true;swap();decor.add(batch)
}
const lookup=new Map(casas.map(([,r],i)=>[r,i]))
function bakeContact(ctx,p,{originX,originZ,obstacles,mask}){
 ctx.clearRect(originX,originZ,size,size)
 const seen=new Set()
 for(let x=originX;x<originX+size+20;x+=20)for(let z=originZ;z<originZ+size+20;z+=20){
 for(const rings of blocks.get(Math.floor(x/20)*5000+Math.floor(z/20))||[])seen.add(rings)
 }
 ctx.fillStyle='white'
 for(const rings of seen){
 ctx.beginPath()
 for(const path of rings){
 ctx.moveTo(...path[0])
 for(const point of path)ctx.lineTo(...point)
 ctx.closePath()
 }
 ctx.fill('evenodd')
 }
 for(const [x,z,a] of huerta.sombras){
 if(Math.abs(x-originX-80)>84||Math.abs(z-originZ-80)>84)continue
 ctx.save();ctx.translate(x,z);ctx.rotate(-a);ctx.fillRect(-1.91,-.79,3.82,1.58);ctx.restore()
 }
 const c=document.createElement('canvas');c.width=c.height=N/3
 const a=c.getContext('2d',{willReadFrequently:true});a.scale(1/3,1/3)
 for(const [blur,alpha] of [[4,.52],[.75,.75]]){
 a.globalAlpha=alpha;a.filter='blur('+blur+'px)';a.drawImage(ctx.canvas,0,0)
 }
 a.filter='blur(0.6px)';a.fillStyle='white';a.globalAlpha=.72
 for(const [x,z,radius] of obstacles){
 a.beginPath();a.ellipse((x-originX)*scale,(z-originZ)*scale,radius*scale,scale*.42,0,0,Math.PI*2);a.fill()
 }
 const bytes=a.getImageData(0,0,N/3,N/3).data
 for(let j=0;j<N;j++)for(let i=0;i<N;i++)mask[4*(j*N+i)+1]=bytes[4*(Math.floor(j/3)*(N/3)+Math.floor(i/3))+3]


}

const metal=new T.MeshStandardMaterial({color:0x0a1014}),wood=new T.MeshLambertMaterial({color:0x69240e}),glass=new T.MeshLambertMaterial({color:0xffe6ad})
const box=new T.BoxGeometry(),pole=new T.CylinderGeometry(.055,.105,4.6,10)
let originX=-1e6,originZ=-1e6,mask,obstacles=[]
const size=160,scale=3,N=size*scale
function codeAt(x,z){
 const i=Math.floor((x-originX)*scale),j=Math.floor((z-originZ)*scale)
 return i<0||i>=N||j<0||j>=N?0:mask[(i+j*N)*4]
}
function rise(c){return c>=200?.175:c>=100?.055:0}
let pending=null
function rebuild(p){
 pending=null
 const job=buildStreet(p.clone())
 while(!job.next().done){}
}
function commitStreet(zone){
 changedShadow=true
 if(streets.children.length)streets.children[0].geometry.dispose()
 for(const m of barrio.children)m.dispose()
 streets.clear();barrio.clear()
 streets.add(...zone.streets.children.slice())
 if(zone.barrio.children.length)barrio.add(...zone.barrio.children.slice())
 barrio.userData=zone.barrio.userData
 originX=zone.originX;originZ=zone.originZ;mask=zone.mask;obstacles=zone.obstacles
 roadMask.value.dispose()
 roadMask.value=new T.DataTexture(new Uint8Array(mask.buffer),N,N)
 roadMask.value.needsUpdate=true
}
function pintarRedVial(p,local,draw){
 for(const [k,w,n,line,area,side] of local)if(k)draw(line,k===1?w+side*2:w,'#ff0000',area)
 {
 const paving=pts=>draw(pts.map(([u,v])=>exWorld(u,v)),1,'#ff0000',true)
 paving([[-42,2],[-16,-16],[-10,-16],[-5,-10],[-5,141],[-33,140]])
 paving([[3,-17],[11,-17],[12,137],[3,137]])
 }
 huerta.suelos(draw,false)
 draw([[490,1247],[518,1243],[528,1305],[499,1315]],1,'#ff0000',true)
 draw([[751,1470],[763,1473],[788,1483],[816,1483],[816,1514],[762,1514]],1,'#ff0000',true)
 draw([[630,1456],[698,1445],[700,1457],[629,1468]],1,'#ff0000',true)
 draw([[765,1449],[783,1442],[797,1477],[771,1474],[762,1469]],1,'#ff0000',true)
 for(const [k,w,n,line,area] of local)if(k!==2)draw(line,w,'#800000',area)
 huerta.suelos(draw,true)
 draw([[760,1450],[768,1449],[771.5,1450.6],[765.6,1467],[759,1468]],1,'#800000',true)
 draw(Array.from({length:64},(_,i)=>[748.64+14*Math.sin(i*Math.PI/32),1457.32+14*Math.cos(i*Math.PI/32)]),1,'#800000',true)
}

// Continuous street surfaces below the high-detail walking mesh.
function pavimentoUrbano(x,z,res){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=res
 const ctx=canvas.getContext('2d')
 ctx.scale(res/1000,res/1000)
 ctx.translate(-x,-z)
 ctx.lineJoin=ctx.lineCap='round'
 const centro={x:x+500,z:z+500}
 const local=roadIndex.query(centro.x,centro.z,525)
 function trazar(line,w,color,area=false){
  ctx.beginPath()
  for(const [u,v] of line)ctx.lineTo(u,v)
  ctx.strokeStyle=ctx.fillStyle=color
  ctx.lineWidth=w
  if(area)ctx.fill()
  else ctx.stroke()
 }
 const manzanas=new Set()
 for(let i=x-20;i<=x+1020;i+=20)for(let j=z-20;j<=z+1020;j+=20){
  for(const rings of blocks.get(Math.floor(i/20)*5000+Math.floor(j/20))||[])manzanas.add(rings)
 }
 for(const [ring] of manzanas){
  trazar(ring,7,'#b1a99c')
  trazar(ring,1,'#a39c90',true)
 }
 const puntos=localPOI(centro,525)
 for(const [u,v,k,,,,,pts] of puntos){
  if(k==='parking'&&pts?.length>2)trazar(pts,1,'#656566',true)
 }
 const calzadas=[]
 function pintar(line,w,color,area){
  const asfalto=color.toLowerCase()==='#800000'
  if(asfalto)calzadas.push([line,w,area])
  else trazar(line,w,'#aba397',area)
 }
 pintarRedVial(centro,local,pintar)
 for(const [line,w,area] of calzadas)if(!area)trazar(line,w+.65,'#d2cabb')
 for(const [line,w,area] of calzadas)trazar(line,w,'#414345',area)
 ctx.lineCap='butt'
 ctx.setLineDash([3.2,5])
 for(const [k,w,,line,area] of local){
  if(k===1&&!area&&w>=6.8)trazar(line,.16,'#dedacb')
 }
 ctx.setLineDash([])
 for(const [u,v,k] of puntos){
  if(k==='tree'){
   const sombra=ctx.createRadialGradient(u+.8,v+.6,0,u+.8,v+.6,3.8)
   sombra.addColorStop(0,'#15211995')
   sombra.addColorStop(1,'#15211900')
   ctx.fillStyle=sombra
   ctx.fillRect(u-4,v-4,9,9)
  }
  if(k!=='crossing')continue
  let distancia=4.2,angulo,ancho
  for(const [tipo,w,,line,area] of roadIndex.query(u,v,12)){
   if(tipo!==1||area)continue
   for(let j=1;j<line.length;j++){
    const [a,b]=line[j-1],[c,d]=line[j],dx=c-a,dz=d-b
    const l=dx*dx+dz*dz
    if(l<.01)continue
    const t=T.MathUtils.clamp(((u-a)*dx+(v-b)*dz)/l,0,1)
    const delta=Math.hypot(u-a-t*dx,v-b-t*dz)
    if(delta<distancia){distancia=delta;angulo=Math.atan2(dz,dx);ancho=w}
   }
  }
  if(!ancho)continue
  ctx.save()
  ctx.translate(u,v)
  ctx.rotate(angulo)
  ctx.fillStyle='#efece0'
  const franjas=Math.floor(ancho/.86)
  for(let i=0;i<franjas;i++)ctx.fillRect(-1.2,(i-(franjas-1)/2)*.86-.23,2.4,.46)
  ctx.restore()
 }
 for(const [ring] of manzanas){
  trazar(ring,2.4,'#271e1819')
  trazar(ring,.9,'#231b182e')
 }
 ctx.save()
 ctx.beginPath()
 for(const [a,b] of edge7)ctx.lineTo(a,b)
 ctx.closePath()
 ctx.clip()
 ctx.clearRect(x,z,1000,1000)
 ctx.restore()
 const tex=new T.CanvasTexture(canvas)
 tex.anisotropy=4
 return tex
}

function* buildStreet(p){
 const streets=new T.Group(),barrio=new T.Group(),obstacles=[]
 const originX=Math.floor(p.x)-80,originZ=Math.floor(p.z)-80
 const codeAt=(x,z)=>{
 const i=Math.floor((x-originX)*scale),j=Math.floor((z-originZ)*scale)
 return i<0||i>=N||j<0||j>=N?0:mask[(i+j*N)*4]
 }



 const canvas=document.createElement('canvas');canvas.width=canvas.height=N
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.scale(scale,scale);ctx.translate(-originX,-originZ)
 ctx.lineJoin=ctx.lineCap='round'
 ctx.strokeStyle='#ff0000'
 const local=roadIndex.query(p.x,p.z,100)



 function draw(line,w,color,area){
 ctx.beginPath();for(const [x,z] of line)ctx.lineTo(x,z)
 ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=w
 if(area)ctx.fill();else ctx.stroke()
 }
 pintarRedVial(p,local,draw)
 ctx.save();ctx.beginPath();for(const [x,z] of edge7)ctx.lineTo(x,z);ctx.closePath();ctx.clip();ctx.clearRect(originX,originZ,size,size);ctx.restore()
 const mask=ctx.getImageData(0,0,N,N).data
 const zone={streets,barrio,originX,originZ,mask,obstacles,codeAt}
 yield



 const g=new T.BufferGeometry(),stride=N+1
 const pos=new Float32Array(stride*stride*3),col=new Uint8Array(stride*stride*3)
 const indices=new Uint32Array(N*N*6)
 let used=0
 for(let j=0;j<=N;j++){if(j%48===47)yield;for(let i=0;i<=N;i++){
 const a=j*stride+i,b=4*(j*N+i),c=i<N&&j<N?mask[b]:0
 if(c<90&&!(i&&mask[b-4]>=90||j&&mask[b-4*N]>=90||i&&j&&mask[b-4*N-4]>=90))continue
 const x=originX+i/scale,z=originZ+j/scale
 pos[a*3]=x;pos[a*3+1]=height(x,z)+rise(c);pos[a*3+2]=z
 const curb=c>=200&&(asphalt(mask[b-4])||asphalt(mask[b+4])||asphalt(mask[b-4*N])||asphalt(mask[b+4*N]))
 col[a*3]=c<90?125:curb?189:c>=200?156:65
 if(c<90)continue
 indices[used++]=a;indices[used++]=a+stride;indices[used++]=a+1
 indices[used++]=a+1;indices[used++]=a+stride;indices[used++]=a+stride+1
 }
 }
 yield
 function asphalt(v){return v>=100&&v<200}
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setIndex(new T.BufferAttribute(indices.subarray(0,used),1))
 g.setAttribute('color',new T.BufferAttribute(col,3,true));g.computeVertexNormals()
 g.boundingSphere=new T.Sphere(new V(originX+80,height(originX+80,originZ+80),originZ+80),180)











 yield
 const ground=new T.Mesh(g,groundMat);ground.receiveShadow=true;streets.add(ground)
















 yield
 yield* streetLife(p,zone)
 yield
 bakeContact(ctx,p,zone)
 yield
 commitStreet(zone)

}
function updateStreet(p){
 const q=walking&&!flight?p:flight?flight.ground:target
 const d=walking||flight?0:p.distanceTo(target)
 const gap=Math.max(Math.abs(q.x-originX-80),Math.abs(q.z-originZ-80))
 if(d<470&&gap>25){
 if(!pending||pending.q.distanceTo(q)>28)pending={q:q.clone(),job:buildStreet(q.clone())}
 const until=performance.now()+3.4
 do{
 if(pending.job.next().done){pending=null;break}
 }while(performance.now()<until)
 }else pending=null
 streetDetail=d<230&&Math.max(Math.abs(q.x-originX-80),Math.abs(q.z-originZ-80))<60
 barrio.visible=streets.visible=streetDetail
 if(!streetDetail){roadOpacity.value=0;cut.value.set(-1e6,-1e6);return}
 roadOpacity.value=groundMat.opacity=1-T.MathUtils.smoothstep(d,100,230)
 cut.value.set(originX,originZ)




 if(walking&&!travellingFrame)p.y+=rise(codeAt(p.x,p.z))
}


const places=[[400,1650,8800],[650,940,1160],[420,4050,1900],[-5350,1450,1700],[-3650,-1640,3600],[-970,-4640,3000],[8100,6420,2100]]
places.push([733,1612,385],[536,201,155],[-2780,4020,1030],[-1150,3900,850],[-110,3560,610],[-500,3450,680],[1900,4750,1150],[6010,6210,1700])
const santaAna=construirSantaAna()
$('santaPie').onclick=()=>{enter(529,236,0);pitch=.21}
function go(i){choose(false);foot(false);$('place').selectedIndex=i;view(...places[i]);if(i===8){target.y=101;cam.position.set(465,136,312);ctrl.update()}if(i===7){cam.position.set(831,196,1314);ctrl.update()}}
$('place').onchange=e=>go(e.target.selectedIndex)
$('home').onclick=()=>go(0)
$('walk').onclick=()=>flight?zoom(1.2):walking?fly(false):choosing?choose(false):pick.showModal()
$('mode').onclick=e=>{topo.value=1-topo.value;e.target.textContent=topo.value?'Relieve':'Ortofoto';dirty=true}
const streetThreshold=76
let goal=null,flight=null,pinch=0,anchor=null
ctrl.addEventListener('start',()=>{anchor=null;goal=null})
function aim(clientX,clientY){
 const rect=r.domElement.getBoundingClientRect()
 const x=2*(clientX-rect.left)/rect.width-1,y=1-2*(clientY-rect.top)/rect.height
 if(anchor&&goal!==null&&anchor.x===x&&anchor.y===y)return anchor
 cam.updateMatrixWorld()
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(x,y),cam)
 const a=new V()
 let lo=0
 for(let hi=1;hi<50000;hi=hi*1.028+1){
 ray.ray.at(hi,a)
 if(Math.abs(a.x)>12000||Math.abs(a.z)>10000)return null
 if(a.y<=height(a.x,a.z)){
 for(let i=0;i<17;i++){
 const mid=(lo+hi)/2
 ray.ray.at(mid,a)
 if(a.y>height(a.x,a.z))lo=mid;else hi=mid
 }
 return {x,y,a}
 }
 lo=hi
 }
 return null
}
function trackAnchor(offset,next){
 const {x,y,a}=anchor
 const tan=Math.tan(cam.fov*Math.PI/360)
 const dir=new V(x*cam.aspect*tan,y*tan,-1).normalize()
 dir.applyMatrix4(new T.Matrix4().lookAt(offset,new V(),cam.up))
 if(dir.y>-.04)return
 const q=target.clone()
 for(let i=0;i<5;i++){
 const dist=(a.y-offset.y-q.y)/dir.y
 if(dist<0||dist>next*10)break
 q.copy(a).addScaledVector(dir,-dist).sub(offset)
 clampPoint(q)
 }
 if(goal<streetThreshold){
 if(!anchor.start)anchor.start=Math.min(145,Math.max(78,cam.position.distanceTo(target)))
 q.lerp(a,1-T.MathUtils.smoothstep(next,77,anchor.start))
 }
 target.copy(q);clampPoint(target)
}
ctrl.enableZoom=false
ctrl.minDistance=streetThreshold
function resetTravel(){
 anchor=null;goal=null;flight=null;drag=null;keys.clear()
}
function fly(down){
 if(flight){flight.down=down;return}
 if(down===walking)return
 const p=cam.position
 const heading=walking?yaw:ctrl.getAzimuthalAngle()
 let ground,air,airQ,footQ
 if(down){
 ground=target.clone()
 if(height(ground.x,ground.z)<=0||!spawn(ground,38)){
 goal=null
 $('msg').textContent='Centra la vista en una zona transitable'
 clearTimeout(fly.timer);fly.timer=setTimeout(()=>$('msg').textContent='',2100)
 return
 }
 if(Math.abs(ground.x-originX-80)>30||Math.abs(ground.z-originZ-80)>30){if(pending&&pending.q.distanceTo(ground)<28){while(!pending.job.next().done){}pending=null}else rebuild(ground)}
 if(!spawn(ground,38)){goal=null;return}
 ground.y+=rise(codeAt(ground.x,ground.z))
 air=p.clone();airQ=cam.quaternion.clone()
 yaw=heading;pitch=0
 footQ=new T.Quaternion().setFromEuler(new T.Euler(0,yaw,0,'YXZ'))
 }else{
 window.motrilStreetMode?.(false)
 ground=p.clone()
 target.set(p.x,height(p.x,p.z),p.z)
 const offset=new V(Math.sin(heading)*.6,.8,Math.cos(heading)*.6)
 air=target.clone().addScaledVector(offset,streetThreshold)
 airQ=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(air,target,cam.up))
 footQ=cam.quaternion.clone()
 }
 flight={ground,air,airQ,footQ,down,t:down?0:1}
 ctrl.enabled=false;drag=null;keys.clear();goal=null;dirty=changed=true
}
function zoom(f,point=null){
 anchor=point
 if(pick.open||choosing||!Number.isFinite(f)||f<=0||f===1)return
 if(flight){
 flight.down=f<1
 goal=f<1?null:Math.min(ctrl.maxDistance,(goal||streetThreshold)*f)
 }else if(walking){
 if(f>1)fly(false)
 }else{
 const dist=goal??cam.position.distanceTo(target)
 goal=T.MathUtils.clamp(dist*f,streetThreshold-1,ctrl.maxDistance)
 }
 dirty=true
}
r.domElement.addEventListener('wheel',e=>{
 e.preventDefault()
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)
 if(delta)zoom(Math.exp(T.MathUtils.clamp(delta*(e.ctrlKey?.009:.0026),-1.6,1.6)),walking||flight?null:aim(e.clientX,e.clientY))
},{passive:false})
function separation(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)}
r.domElement.style.touchAction='none'
r.domElement.addEventListener('touchstart',e=>{if(e.touches.length===2){pinch=separation(e.touches);drag=null}},{passive:true})
r.domElement.addEventListener('touchmove',e=>{
 if(e.touches.length!==2)return
 e.preventDefault();e.stopImmediatePropagation()
 const next=separation(e.touches)
 if(pinch&&next>0)zoom((pinch/next)**1.55,walking||flight?null:aim((e.touches[0].clientX+e.touches[1].clientX)/2,(e.touches[0].clientY+e.touches[1].clientY)/2))
 pinch=next
},{capture:true,passive:false})
r.domElement.addEventListener('touchend',()=>{pinch=0})
function orbitZoom(dt){
 if(goal===null||walking||flight)return
 const offset=cam.position.clone().sub(target),d=offset.length()
 const dest=Math.max(streetThreshold,goal)
 const k=1-Math.exp(-13*dt)
 const next=Math.abs(dest-d)<.35?dest:d*Math.pow(dest/d,k)
 const spherical=new T.Spherical().setFromVector3(offset)
 spherical.radius=next
 // Rise above the skyline before descending into narrow streets.
 if(next<d&&next<300)spherical.phi=T.MathUtils.lerp(spherical.phi,.65,k*T.MathUtils.smoothstep(300-next,0,180))
 offset.setFromSpherical(spherical)
 if(anchor)trackAnchor(offset,next)
 cam.position.copy(offset).add(target);ctrl.update()
 if(goal<streetThreshold&&next<streetThreshold+1){
 if(!pending)fly(true)
 }
 else if(next===dest)goal=null
}
function travel(dt){
 const f=flight
 f.t=T.MathUtils.clamp(f.t+(f.down?1:-1)*dt/1.14,0,1)
 const t=f.t*f.t*(3-2*f.t),p=cam.position
 // Horizontal movement finishes above the rooftops.
 const slide=1-Math.pow(1-t,5)
 p.copy(f.air).lerp(f.ground,slide)
 p.y=Math.max(height(p.x,p.z)+1.7,T.MathUtils.lerp(f.air.y,f.ground.y,t))
 cam.quaternion.slerpQuaternions(f.airQ,f.footQ,t)
 cam.fov=52+13*t
 if(f.t>0&&f.t<1)return
 flight=null;changed=true
 if(f.t===1){
 goal=null;walking=true;ctrl.enabled=false
 p.copy(f.ground);cam.rotation.set(pitch,yaw,0,'YXZ')
 simulation.audioStart()
 }else{
 walking=false;ctrl.enabled=true;ctrl.update()
 }
 setTravelUI()
}
function setTravelUI(){
 window.motrilStreetMode?.(walking)
 $('walk').textContent=walking?'Salir':'A pie';$('walk').classList.toggle('on',walking)
 $('help').textContent=walking?'WASD · Arrastra para mirar · Aleja la rueda o pulsa Esc para subir':'Arrastra para girar · Botón derecho para desplazar · Acerca la rueda para caminar'
}

$('north').onclick=()=>{if(flight)return;yaw=0;if(!walking)view(target.x,target.z,cam.position.distanceTo(target));dirty=true}
$('plus').onclick=()=>zoom(.7);$('minus').onclick=()=>zoom(1/.7)
onkeydown=e=>{if(pick.open)return;if(walking&&!flight){if(e.code==="Escape"&&!document.pointerLockElement)zoom(1.01);return}if(choosing&&e.code==='Escape')choose(false);keys.add(e.code);if(e.code==='Escape'&&(walking||flight))zoom(1.01)}
onkeyup=e=>keys.delete(e.code);onblur=()=>keys.clear()
r.domElement.onpointerdown=e=>{if(walking&&!flight){drag=[e.clientX,e.clientY];r.domElement.setPointerCapture(e.pointerId)}}
onpointerup=()=>drag=null
onpointermove=e=>{if(walking&&drag&&!document.pointerLockElement){yaw-=(e.clientX-drag[0])*.004;pitch=T.MathUtils.clamp(pitch-(e.clientY-drag[1])*.004,-1.45,1.45);drag=[e.clientX,e.clientY];dirty=true}}
const clampPoint=p=>{p.x=T.MathUtils.clamp(p.x,-11980,11980);p.z=T.MathUtils.clamp(p.z,-9980,9980);p.y=height(p.x,p.z)}
let lastShadow=-Infinity,changedShadow=true
let streetDetail=false,travellingFrame=false
function frame(now){
 requestAnimationFrame(frame)
 const dt=Math.min(.08,(now-last)/1000);last=now
 if(!dirty&&!flight&&goal===null&&!walking)return
 const p=cam.position
 orbitZoom(dt)
 const travelling=!!flight
 if(travelling){travel(dt);forest(p)}
 else if(walking){
 if(window.motrilGameMotion)window.motrilGameMotion(p,dt)
 else{
 const speed=dt*(keys.has('ShiftLeft')?5:1.6),a=(keys.has('KeyW')-keys.has('KeyS'))*speed,b=(keys.has('KeyD')-keys.has('KeyA'))*speed
 const norm=a&&b?Math.SQRT1_2:1;move(p,(b*Math.cos(yaw)-a*Math.sin(yaw))*norm,-(a*Math.cos(yaw)+b*Math.sin(yaw))*norm)
 clampPoint(p);p.y+=1.7
 }
 forest(p);cam.rotation.set(pitch,yaw,0,'YXZ')
 }else{
 forest(p);const old=target.clone();clampPoint(target);p.add(target).sub(old)
 p.y=Math.max(p.y,height(p.x,p.z)+3);cam.lookAt(target)
 }
 travellingFrame=travelling
 streetDetail=walking||!!flight||p.distanceTo(target)<230
 for(const b of city.children)b.visible=!walking||b.geometry.boundingSphere.center.distanceTo(p)<1600+b.geometry.boundingSphere.radius;updateStreet(p);atmosphere(p);architecture(walking&&!flight?p:flight?flight.ground:target);if(!flight)simulation.update(p,dt);else if(walking)simulation.stop();cam.near=walking||flight?.1:Math.max(.25,cam.position.distanceTo(target)/1500);cam.updateProjectionMatrix()
 detail();changedShadow||=changed;changed=false
 const q=walking?p:target
 $('district').hidden=!walking;facades.update(p,now)
 $('pos').textContent='UTM 30N   '+Math.round(q.x+453000)+' E   ·   '+Math.round(4068000-q.z)+' N   ·   Cota '+Math.round(height(q.x,q.z))+' m'+'   ·   Catastro y PNOA'
 santaAna.visible=Math.hypot(p.x-530,p.z-200)<15000;parque.update(p);$('north').style.transform='rotate('+ (walking?yaw:ctrl.getAzimuthalAngle()) +'rad)'
 if(changedShadow||now-lastShadow>32||!walking&&!flight){
 r.shadowMap.needsUpdate=true;lastShadow=now;changedShadow=false
 }
 window.motrilGameFrame?.(now,dt)
 const restoreView=window.motrilGameRender?.(dt)
 r.render(scene,cam);restoreView?.();dirty=!!buildTrim||streaming||!!pending
}
addEventListener('resize',()=>dirty=true)
// Motril, fase 5. Metros UTM locales. Las ubicaciones OSM son referencias, no inventarios en tiempo real.
const barrio=new T.Group()
scene.add(barrio)
const assets=new Map(),painted=new T.MeshStandardMaterial({roughness:.66}),enamel=new T.MeshStandardMaterial({roughness:.25,metalness:.16})
const cylinder=new T.CylinderGeometry(.5,.5,1,16),pot=new T.CylinderGeometry(.5,.36,1,16),cone=new T.CylinderGeometry(.03,.5,1,12)
const sphere=new T.SphereGeometry(.5,12,8),leafPlane=new T.PlaneGeometry()
function seeded(s){return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
function label(key,draw,foliage=false){
 if(assets.has(key))return assets.get(key)
 const c=document.createElement('canvas');c.width=512;c.height=foliage?512:128
 const ctx=c.getContext('2d');draw(ctx)
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4
 const m=new T.MeshStandardMaterial({map:t,side:T.DoubleSide,alphaTest:.37,roughness:.8})
 assets.set(key,m);return m
}
const leaves=label('magnolia',ctx=>{
 const rnd=seeded(13)
 for(let i=0;i<175;i++){
 const a=rnd()*Math.PI*2,l=Math.sqrt(rnd())*214
 const x=256+Math.cos(a)*l,y=256+Math.sin(a)*l
 ctx.beginPath();ctx.moveTo(256,280);ctx.lineTo(x,y);ctx.strokeStyle='#524631';ctx.lineWidth=2;ctx.stroke()
 ctx.save();ctx.translate(x,y);ctx.rotate(a+rnd()-.5)
 ctx.beginPath();ctx.moveTo(-26,0);ctx.quadraticCurveTo(-3,-25,33,0);ctx.quadraticCurveTo(-7,24,-26,0)
 ctx.fillStyle='hsl('+(80+rnd()*40)+',40%,'+(18+rnd()*27)+'%)';ctx.fill()
 ctx.strokeStyle='#b8c17b88';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-25,0);ctx.lineTo(26,0);ctx.stroke();ctx.restore()
 }
},true)
function carHull(profile){
 const pts=[],idx=[]
 for(const [x,y,w] of profile)pts.push(x,y,-w,x,y,w)
 for(let i=0;i<profile.length;i++){
 const a=i*2
 const next=(a+2)%(profile.length*2)
 idx.push(a,a+1,next,next,a+1,next+1)
 if(i>0&&i<profile.length-1)idx.push(0,a,next,1,next+1,a+1)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx)
 const f=g.toNonIndexed();f.computeVertexNormals();g.dispose();return f
}
const autoBase=carHull([[-2,.29,.78],[-2.08,.56,.82],[-1.95,.86,.84],[-1.55,.97,.85],[1.3,.91,.86],[1.99,.74,.8],[2.08,.48,.78],[1.95,.29,.77]])
const autoTop=carHull([[-1.73,.91,.82],[-1.25,1.43,.68],[-.92,1.51,.66],[.48,1.49,.65],[1.31,.88,.81]])
enamel.side=T.DoubleSide
function* streetLife(p,{barrio,obstacles,codeAt}){


 const batches=new Map(),stats={}
 barrio.userData.counts=stats
 const ink=0x293337,brass=0xb7945a,white=0xf5ebd7
 const add=(g,color,x,y,z,w,h,d,angle=0,mat=painted,tilt=0,roll=0)=>{
 const key=g.id+':'+mat.id
 if(!batches.has(key))batches.set(key,{g,mat,list:[]})
 batches.get(key).list.push([color,x,y,z,w,h,d,angle,tilt,roll])
 }
 const floor=(x,z)=>height(x,z)+rise(codeAt(x,z))
 const room=(x,z,r=.35)=>!blocked(x,z,false)&&!obstacles.some(([u,v,s])=>(u-x)**2+(v-z)**2<(s+r)**2)
 const count=k=>stats[k]=(stats[k]||0)+1
 function frameAt(x,z,a,y=floor(x,z),grade=0){
 const co=Math.cos(a),si=Math.sin(a)
 return (g,c,u,v,w,l,h,d,rot=0,m=painted,tilt=0,roll=0)=>add(g,c,x+co*u+si*w,y+v+grade*u,z-si*u+co*w,l,h,d,a+rot,m,tilt,roll+grade)
 }
 function magnolia(x,z,h){
 if(!room(x,z,.16))return
 count('árboles');obstacles.push([x,z,.44])
 const rnd=seeded(Math.floor(x*156+z*13)),part=frameAt(x,z,0)
 part(cylinder,0x64503c,0,h*.29,0,.2,h*.6,.2)
 part(cylinder,0x50442f,0,.019,0,1.14,.043,1.14)
 for(let i=0;i<8;i++){
 const a=i*2.4
 part(cylinder,0x635140,.38*Math.sin(a),h*.49+i*.13,.38*Math.cos(a),.079,1.22,.079,a,painted,.72)
 }
 const rad=Math.min(h*.32,2.4)
 for(let i=0;i<48;i++){
 const a=i*2.399,t=rnd()*2-1,k=Math.sqrt(1-t*t)*rad*(.44+rnd()*.48)
 part(leafPlane,i%3?0xfffceb:0xbdd08d,Math.cos(a)*k,h*.72+t*rad*.82,Math.sin(a)*k,rad*.93,rad*.86,1,a,leaves,rnd()*2-1,rnd()*3)
 }
 }
 function bench(x,z,a){
 if(!room(x,z,.58))return
 count('bancos');obstacles.push([x,z,.94])
 const part=frameAt(x,z,a)
 for(const u of [-.69,.69]){
 for(const w of [-.2,.2])part(box,ink,u,.23,w,.065,.46,.075)
 part(box,ink,u,.44,0,.085,.075,.59)
 part(box,ink,u,.69,-.26,.055,.56,.061,0,painted,-.13)
 part(box,ink,u,.69,0,.061,.05,.51)
 part(box,ink,u,.56,.19,.05,.25,.05)
 }
 for(let i=0;i<6;i++)part(box,i%2?0xa66032:0x99512a,0,.482,i*.09-.225,1.86,.047,.081)
 for(let i=0;i<4;i++)part(box,0xa66538,0,.59+i*.104,-.245-i*.014,1.86,.088,.045,0,painted,-.13)
 }
 function lamp(x,z){
 if(!room(x,z,.19))return
 obstacles.push([x,z,.39]);count('farolas')
 const part=frameAt(x,z,0)
 for(const [y,w,h] of [[.09,.4,.18],[.43,.24,.68],[.83,.3,.11],[2.45,.113,3.3],[4,.27,.12],[4.15,.38,.07]])part(cylinder,ink,0,y,0,w,h,w)
 part(pot,0xffffff,0,4.47,0,.48,.64,.48,0,lampGlass)
 for(const u of [-.164,.164])for(const w of [-.164,.164])part(box,ink,u,4.46,w,.032,.64,.032)
 part(cone,ink,0,4.94,0,.8,.33,.8);part(sphere,brass,0,5.15,0,.12,.17,.12)
 }
 function bin(x,z){
 if(!room(x,z,.14))return
 obstacles.push([x,z,.43]);count('papeleras')
 const part=frameAt(x,z,0)
 part(cylinder,ink,0,.42,0,.44,.77,.44)
 for(let i=0;i<18;i++)part(box,0x52605b,.223*Math.sin(i*.349),.43,.223*Math.cos(i*.349),.047,.62,.025,i*.349)
 part(cylinder,0x101715,0,.813,0,.38,.018,.38)
 }
 function vehicle(x,z,a,id){
 const co=Math.cos(a),si=Math.sin(a)
 for(const u of [-1.6,0,1.6])if(!room(x+co*u,z-si*u,.92))return
 const grade=(floor(x+co*1.34,z-si*1.34)-floor(x-co*1.34,z+si*1.34))/2.68
 const part=frameAt(x,z,a,floor(x,z),grade),color=[0xe9e6dd,0x47535d,0x224463,0x8e2822,0xa4a8aa,0xf5f2ea][id%6]
 for(const u of [-1.35,0,1.35])obstacles.push([x+co*u,z-si*u,1.07])
 count('coches')
 vehicleBody(part,color)
 }
 function front(x,z){
 let best=10,hit
 const seen=new Set()
 for(const u of [-10,0,10])for(const w of [-10,0,10])for(const path of blocks.get(Math.floor((x+u)/20)*5000+Math.floor((z+w)/20))||[])seen.add(path)
 for(const [ring] of seen)for(let i=0;i<ring.length;i++){
 const [u,w]=ring[i],[v,r]=ring[(i+1)%ring.length],l=Math.hypot(v-u,r-w)
 if(l<2.1)continue
 const dx=(v-u)/l,dz=(r-w)/l,t=Math.min(l-1,Math.max(1,(x-u)*dx+(z-w)*dz))
 const X=u+t*dx,Z=w+t*dz,dist=Math.hypot(X-x,Z-z)
 if(dist>=best)continue
 for(const sign of [-1,1]){
 const nx=-sign*dz,nz=sign*dx
 if(blocked(X+nx*.8,Z+nz*.8,false))continue
 best=dist;hit=[X,Z,Math.atan2(nx,nz),nx,nz,Math.min(3.55,2*Math.min(t,l-t))]
 }
 }
 return hit
 }
 function terrace(x,z,a){
 if(!room(x,z,1.15)||codeAt(x,z)<200)return
 const part=frameAt(x,z,a)
 obstacles.push([x,z,1.05]);count('terrazas')
 part(cylinder,ink,0,1.24,0,.048,2.48,.048)
 part(cone,0xe6d6ad,0,2.53,0,2.74,.53,2.74)
 part(cylinder,0xe6d6ad,0,2.23,0,2.74,.13,2.74)
 part(cylinder,white,0,.76,0,.84,.055,.84)
 part(cylinder,ink,0,.05,0,.36,.1,.36)
 for(let i=0;i<3;i++){
 const u=Math.sin(i*2.094),w=Math.cos(i*2.094)
 part(box,0x346358,u*.705,.452,w*.705,.435,.048,.42,i*2.094)
 part(box,0x346358,u*.91,.73,w*.91,.435,.24,.046,i*2.094)
 for(const l of [-.18,.18])for(const d of [.53,.89])part(cylinder,ink,u*d+w*l,d>.8?.41:.22,w*d-u*l,.027,d>.8?.82:.44,.027)
 part(cylinder,white,u*.28,.832,w*.28,.091,.092,.091)
 }
 }
 function shop(x,z,type,name,id){
 const f=front(x,z)
 if(!f)return
 const [X,Z,a,nx,nz,W]=f,part=frameAt(X,Z,a)
 const cafe=['cafe','bar','restaurant','pub','fast_food'].includes(type)
 const tint=['#274741','#7c3432','#283748','#493827'][id%4]
 const m=label(name,ctx=>{
 ctx.fillStyle=tint;ctx.fillRect(0,0,512,128);ctx.strokeStyle='#e2c89b';ctx.lineWidth=3;ctx.strokeRect(7,7,498,114)
 ctx.fillStyle='#fff4d8';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='bold 47px Georgia';ctx.fillText(name,256,64,465)
 })
 part(box,ink,0,2.66,.08,W,.6,.16)
 part(leafPlane,0xffffff,0,2.66,.17,W,.6,1,0,m)
 count('rótulos')
 const shopWidth=W*.88
 const display=label('display'+type,ctx=>{
 const gradient=ctx.createLinearGradient(0,0,0,128)
 gradient.addColorStop(0,'#deb575');gradient.addColorStop(.28,'#694c38');gradient.addColorStop(1,'#291f1d')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,512,128)
 const rnd=seeded(id)
 for(let row=0;row<3;row++){
 for(let i=0;i<24;i++){
 const y=42+row*32,h=6+rnd()*18
 ctx.fillStyle=['#a2784c','#d1b281','#a4462b','#554d41','#ceba96','#797757'][Math.floor(rnd()*6)]
 ctx.fillRect(i*21+2,y-h,8+rnd()*10,h)
 }
 ctx.fillStyle='#382a1e';ctx.fillRect(0,42+row*32,512,4)
 }
 ctx.fillStyle='#aacadd35';ctx.fillRect(0,0,512,128)
 ctx.fillStyle='#ffffff26';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(410,0);ctx.lineTo(90,128);ctx.lineTo(0,128);ctx.fill()
 })
 part(box,ink,0,1.22,.07,shopWidth,2.38,.14)
 part(leafPlane,white,0,1.34,.148,shopWidth-.11,1.86,1,0,display)
 for(const side of [-.47,-.15,.15,.47])part(box,ink,side*shopWidth,1.32,.19,.04,2,.08)
 part(box,brass,0,.37,.22,shopWidth,.055,.18)
 part(box,ink,0,2.31,.24,shopWidth,.07,.29)
 if(cafe){
 for(let i=0;i<13;i++)part(box,i%2?white:0x2a5b53,(i-6)*W/13,2.35,.61,W/13,.047,1.28,0,painted,.24)
 terrace(X+nx*2.55,Z+nz*2.55,a)
 }
 }
 function sign(x,z,type){
 if(!room(x,z,.21))return
 const part=frameAt(x,z,0)
 const m=label('sign'+type,c=>{
 c.fillStyle=type==='parking'?'#14559d':'#b92826'
 if(type==='parking'){c.fillRect(0,0,512,512);c.fillStyle='white';c.font='bold 420px Arial';c.fillText('P',118,406)}
 else{c.beginPath();c.moveTo(20,40);c.lineTo(492,40);c.lineTo(256,473);c.closePath();c.fill();c.fillStyle='white';c.beginPath();c.moveTo(91,86);c.lineTo(421,86);c.lineTo(256,381);c.fill()}
 },true)
 part(cylinder,0x929695,0,1.32,0,.055,2.64,.055)
 part(leafPlane,0xffffff,0,2.51,.04,.68,.68,1,0,m)
 obstacles.push([x,z,.34]);count('señales')
 }
 const local=localPOI(p,74)
 let done=0
 for(const [x,z,k] of local){
 if(++done%12===0)yield
 if(k==='crossing'){
 const candidates=roadIndex.query(x,z,12);let nearest=Infinity,angle=0,width=0;
 for(const [kind,w,,line,area] of candidates){if(kind!==1||area)continue;for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[c,d]=line[i],dx=c-a,dz=d-b,l=dx*dx+dz*dz;if(l<.01)continue;const t=T.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/l,0,1),dist=Math.hypot(x-a-dx*t,z-b-dz*t);if(dist<nearest){nearest=dist;angle=Math.atan2(-dz,dx);width=w;}}}
 if(nearest<4.2&&width>2){const n=Math.max(2,Math.floor(width/.86));for(let i=0;i<n;i++){const across=(i-(n-1)/2)*.86,xx=x+Math.sin(angle)*across,zz=z+Math.cos(angle)*across;add(box,0xf1eddd,xx,height(xx,zz)+.077,zz,2.4,.022,.46,angle);}count('pasos de peatones');}
 }
 if(k==='tree'&&!(x>630&&x<679&&z>1452&&z<1467))magnolia(x,z,4.1+Math.abs(Math.sin(x*11+z))*2.35)
 if(k==='bench')bench(x,z,Math.abs(x-506)<17&&Math.abs(z-1270)<43?(x<507?1.405:-1.736):0)
 if(k==='street_lamp')lamp(x,z)
 if(k==='waste_basket')bin(x,z)
 if(k==='bollard'&&room(x,z,.15)){add(cylinder,ink,x,floor(x,z)+.39,z,.14,.78,.14);obstacles.push([x,z,.34])}
 }
 for(const [x,z,k,name,tag,,style,pts] of local){
 yield
 const id=Math.abs(Math.round(x*13+z*37))
 if(k==='parking'&&huerta.zona(x,z))continue
 if(k==='parking'&&style==='street_side'&&pts.length>=4){
 const poly=pts.slice(0,-1)
 let len=0,a=0
 poly.forEach(([u,w],i)=>{const [v,r]=pts[i+1],d=Math.hypot(u-v,w-r);if(d>len){len=d;a=Math.atan2(w-r,v-u)}})
 const co=Math.cos(a),si=Math.sin(a)
 const us=poly.map(([u,w])=>u*co-w*si),vs=poly.map(([u,w])=>u*si+w*co)
 const mid=(arr)=>(Math.min(...arr)+Math.max(...arr))/2
 const X=mid(us)*co+mid(vs)*si,Z=mid(vs)*co-mid(us)*si
 const n=Math.min(9,Math.floor((Math.max(...us)-Math.min(...us))/4.85))
 for(let i=0;i<n;i++)if((i+id)%5!==0)vehicle(X+(i-(n-1)/2)*5*co,Z-(i-(n-1)/2)*5*si,a,id+i)
 if(n>1)sign(X+si*1.55,Z+co*1.55,'parking')
 }
 if(['Telepizza','La Patrona','Mas ke Pizzas Express','Frutas Y Verduras La Pera','Sweet Kocoa','Mercaoro','Kiosco Casares','Farmacia Caballero','Padthaiwok'].includes(name)||name==='Bar Terraza'||name==='Patatas Mari')continue
 if(name&&k!=='vacant'&&(tag==='shop'||['cafe','bar','restaurant','fast_food','pub','pharmacy'].includes(k)))shop(x,z,k,name,id)
 if(k==='give_way'&&Math.hypot(x-718,z-1477)>12){
 const f=front(x,z)
 if(f)sign(f[0]+f[3]*1.3,f[1]+f[4]*1.3,k)
 }
 }
 for(const [x,z] of [[494,1250],[498,1251],[513,1302]])if(Math.hypot(x-p.x,z-p.z)<70)terrace(x,z,-.17)
 for(const [x,z] of [[504,1292],[516,1290],[508,1304],[500,1255],[493,1252],[511,1291],[516,1304]]){
 if(Math.hypot(p.x-x,p.z-z)>69||!room(x,z,.95))continue
 const part=frameAt(x,z,.165),rnd=seeded(x+z)
 obstacles.push([x,z,.96]);count('jardineras')
 part(box,0xb7ad96,0,.27,0,1.8,.54,.79)
 part(box,0xe1d6c1,0,.52,0,1.89,.1,.87)
 part(box,0x523d2d,0,.58,0,1.7,.04,.68)
 for(let j=0;j<20;j++){
 const u=rnd()*1.52-.76,w=rnd()*.54-.27
 part(leafPlane,white,u,.75,w,.7,.62,1,rnd()*6,leaves,rnd()-.5)
 part(sphere,j%4?0xc6385c:0xffe6dc,u,.83+rnd()*.18,w,.112,.1,.11)
 }
 }
 for(const {g,mat,list} of batches.values()){
 yield
 const mesh=new T.InstancedMesh(g,soften(mat),list.length)
 list.forEach(([c,x,y,z,w,h,d,a,t,r],i)=>{
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(t,a,r,'YXZ');dummy.updateMatrix()
 mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c).convertSRGBToLinear())
 })
 mesh.castShadow=mesh.receiveShadow=true;barrio.add(mesh)
 }
 dummy.rotation.set(0,0,0)
}

$('paseo5').onclick=()=>{enter(502,1272,.3);pitch=.02}
$('cafe5').onclick=()=>{enter(504,1257,.95);pitch=.02}
$('sur5').onclick=()=>{enter(512,1295,-2.25);pitch=.04}
function vehicleBody(part,color){
 if(window.motrilTrafficBody)return window.motrilTrafficBody(part,color)
 const ink=0x293337
 part(autoBase,color,0,0,0,1,1,1,0,enamel)
 part(autoTop,0x26373e,0,0,0,1,1,1,0,enamel)
 part(box,color,-.32,1.5,0,1.53,.078,1.36,0,enamel)
 for(const side of [-1,1]){
 for(const u of [-1.34,1.33]){
 part(cylinder,0x181b1e,u,.33,side*.8,.666,.24,.666,0,painted,Math.PI/2)
 part(cylinder,0xbec5c8,u,.33,side*.93,.43,.025,.43,0,enamel,Math.PI/2)
 for(let j=0;j<5;j++)part(box,0x596068,u,.33,side*.946,.36,.038,.015,0,painted,0,j*.63)
 part(box,0xcccccc,u*.52,.804,side*.858,.17,.032,.032)
 }
 part(box,ink,-.38,1.2,side*.752,.098,.61,.039,0,painted,-side*.27)
 part(sphere,color,.78,1.025,side*.93,.29,.145,.22,0,enamel)
 part(box,0xb4211c,-2.047,.685,side*.57,.074,.145,.42)
 part(box,0xfff6d7,2,.667,side*.56,.09,.13,.42)
 part(box,0xe5e4d7,2.086*side,.49,0,.024,.114,.5)
 }
 part(box,ink,2.053,.59,0,.058,.17,.74)
}
const simulation=(()=>{
 const group=new T.Group();scene.add(group)
 const graph=new Map(),edges=grid80(),walks=grid80(),agents=[]
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 const point=([x,z])=>({x,z})
 const key=a=>a.x+','+a.z
 function edge(a,b,two,width){
 const l=distance(a,b)
 if(l<.05)return
 const link={a,b,l,width,offset:two?.92:0,dx:(b.x-a.x)/l,dz:(b.z-a.z)/l}
 if(!graph.has(key(a)))graph.set(key(a),[])
 graph.get(key(a)).push(link);edges.add(link,a.x,a.z,b.x,b.z)
 }
 for(const [i,dir] of sentidos){
 const [,w,,path]=roads[i]
 for(let j=1;j<path.length;j++){
 const a=point(path[j-1]),b=point(path[j])
 if(dir>=0)edge(a,b,!dir&&w>=5,w)
 if(dir<=0)edge(b,a,!dir&&w>=5,w)
 }
 }
 function lane(e,t){return {x:e.a.x+t*e.dx-e.offset*e.dz,z:e.a.z+t*e.dz+e.offset*e.dx}}
 function path(line){
 const points=line.map(point)
 if(points.length<2)return
 for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j];walks.add({pts:points,j},a.x,a.z,b.x,b.z)}
 }
 for(const [k,w,name,line,area,side] of roads){
 if(area)continue
 if(k===2)path(line.map(([x,z])=>{
 const [u,v]=exUV(x,z)
 return u>3&&u<7&&v> -5&&v<133?exWorld(7.23,v):[x,z]
 }))
 if(k===1&&side)for(const sign of [-1,1])path(line.map(([x,z],i)=>{
 const a=line[Math.max(0,i-1)],b=line[Math.min(i+1,line.length-1)]
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
 const point=[x-sign*Math.sin(angle)*(w*.5+.92),z+sign*Math.cos(angle)*(w*.5+.92)]
 const [u,v]=exUV(...point)
 return u>2&&u<8&&v> -8&&v<137?exWorld(7.44,v):point
 }))
 }
 for(const line of [
 [[500,1248],[504,1268],[509,1290],[510,1306]],
 [[510,1247],[510,1265],[513,1282],[515,1299],[522,1305]],
 [[493,1256],[503,1257],[517,1254],[519,1275],[522,1292]],
 [[499,1279],[508,1277],[519,1275]],
 [[501,1290],[510,1286],[520,1281]],
 [[493,1259],[495,1275],[498,1292],[504,1301]],
 [[500,1248],[514,1246],[525,1244],[549,1240]]])path(line)
 let random=seeded(18142),center=new V(1e6,0,0),pool=[],links=[],serial=0,previousTime=-1,elapsed=0
 const choose=a=>a[Math.floor(random()*a.length)]
 function clear(x,z,r){
 if(r<.35&&x>600&&x<750&&z>1460&&z<1630){const [u,v]=exUV(x,z);if(u>3.32&&u<6.46&&v> -6&&v<130)return false}
 return !park7(x,z)&&!blocked(x,z,false)&&!obstacles.some(([a,b,s])=>(x-a)**2+(z-b)**2<(s+r)**2)
 }
 function refresh(p){
 center.copy(p);pool=[];links=[]
 for(const {pts,j} of walks.query(p.x,p.z,70)){
 const a=pts[j-1],b=pts[j],len=distance(a,b)
 if(len<.6)continue
 const mid=((p.x-a.x)*(b.x-a.x)+(p.z-a.z)*(b.z-a.z))/len
 for(let d=Math.max(Math.min(len/2,1),mid-69);d<Math.min(len,mid+69);d+=4){

 const x=a.x+(b.x-a.x)*d/len,z=a.z+(b.z-a.z)*d/len
 if(Math.hypot(p.x-x,p.z-z)<68&&clear(x,z,.16)&&codeAt(x,z)>=200)pool.push({pts,j,x,z})
 }
 }
 for(const e of edges.query(p.x,p.z,75)){
 const mid=(p.x-e.a.x)*e.dx+(p.z-e.a.z)*e.dz
 for(let d=Math.max(Math.min(2,e.l/2),mid-73);d<Math.min(e.l,mid+73);d+=6){
 const q=lane(e,d)
 if(codeAt(q.x,q.z)>=100&&codeAt(q.x,q.z)<200&&distance(q,p)<72&&clear(q.x,q.z,.65))links.push({e,d,...q})
 }}
 }
 const profile=[
 [0,.28,.22],[3,.055,.07],[6,.11,.14],[8,.66,.95],[10,.79,.69],[13,1,.87],[15,.47,.54],[17,.65,.78],[19,.99,.96],[21,.86,.54],[23,.53,.33],[24,.28,.22]]
 function density(h){
 const i=profile.findIndex(a=>a[0]>h),a=profile[i-1],b=profile[i],f=(h-a[0])/(b[0]-a[0])
 return [a[1]*(1-f)+b[1]*f,a[2]*(1-f)+b[2]*f]
 }
 function close(q,r,ignore){
 return agents.some(a=>a!==ignore&&distance(a,q)<r+(a.car?2.15:.33))
 }
 function spawnAgent(car,p){
 const list=car?links:pool
 if(!list.length)return
 for(let i=0;i<35;i++){
 const q=choose(list)
 if(distance(q,p)<(car?9:4)||close(q,car?3:1.55)||!clear(q.x,q.z,car?.69:.1))continue
 if(!car&&distance(q,p)>32&&i<14)continue
 const id=++serial,speed=car?3.7+random()*2.9:1.02+random()*.48
 const a={...q,id,car,speed,pace:speed,phase:random()*6.28,angle:0,size:.91+random()*.17,wait:0,turn:random()>.5?1:-1}
 if(car){
 a.angle=Math.atan2(q.e.dx,q.e.dz)
 if(window.motrilTrafficPhysics){
 const physics=window.motrilTrafficPhysics;a.heading=physics.angle(a.angle+Math.PI)
 if(!physics.staticClear(a.x,a.z,a.heading)||physics.contact(null,a.x,a.z,a.heading,.6,false))continue
 a.speed=4.5+random()*5.5;a.pace=Math.min(a.speed,3.8);a.wait=0;a.blockedFor=0
 }
 }
 else{
 a.to=a.turn===1?q.j:q.j-1
 const goal=a.pts[a.to];a.angle=Math.atan2(goal.x-q.x,goal.z-q.z)
 }
 agents.push(a);return
 }
 }
 function drive(a,dt,p){
 if(window.motrilTrafficPhysics)return driveGame(a,dt,p)
 let e=a.e
 const ahead=lane(e,a.d+3.1)
 const stop=distance(p,ahead)<2.1||close(ahead,1.53,a)||!clear(ahead.x,ahead.z,.52)
 a.pace=T.MathUtils.clamp(a.pace+(stop?-8:2)*dt,0,a.speed)
 if(stop&&distance(a,p)<3.15)a.pace=0
 a.wait=a.pace<.1?a.wait+dt:0
 if(a.wait>9&&distance(a,p)>12)return false
 a.d+=a.pace*dt
 while(a.d>=e.l){
 const options=(graph.get(key(e.b))||[]).filter(n=>key(n.b)!==key(e.a))
 if(!options.length)return false
 a.d-=e.l;e=a.e=choose(options)
 }
 const q=lane(e,a.d)
 if(!clear(q.x,q.z,.36))return false
 a.x=q.x;a.z=q.z
 const direction=Math.atan2(e.dx,e.dz)
 a.angle+=Math.atan2(Math.sin(direction-a.angle),Math.cos(direction-a.angle))*Math.min(1,dt*6)
 a.phase+=a.pace*dt/.33
 return true
 }
 function pickRoad(a,atStart=false){
 const old=a.e,node=atStart?old.a:old.b
 const candidates=(graph.get(key(node))||[]).filter(n=>n!==old&&n.width>=3.0)
 if(!candidates.length)return null
 const forwards=candidates.filter(n=>key(n.b)!==key(old.a))
 const choices=forwards.length?forwards:candidates
 // Prefer continuing streets, with a chance of taking legal turns at crossings.
 const weighted=choices.map(e=>({e,score:1.55*(e.dx*old.dx+e.dz*old.dz)+random()*1.75}))
 weighted.sort((u,v)=>v.score-u.score)
 return weighted[0].e
 }
 function routeTarget(a){
 for(let i=0;i<16;i++){
 if(a.join){
 const target=lane(a.join,0)
 if(distance(a,target)>.20)return target
 a.e=a.join;a.join=null;a.d=0
 }
 const target=lane(a.e,a.e.l)
 if(distance(a,target)>.20)return target
 const next=pickRoad(a)
 if(!next)return null
 a.join=next
 }
 return null
 }
 function driveGame(a,dt,p){
 const physics=window.motrilTrafficPhysics
 a.bumpCooldown=Math.max(0,(a.bumpCooldown||0)-dt)
 if(a.recoilTime>0){
 const elapsed=Math.min(dt,a.recoilTime),steps=Math.max(1,Math.ceil(Math.hypot(a.recoilX,a.recoilZ)*elapsed/.16))
 for(let i=0;i<steps;i++){
 const x=a.x+a.recoilX*elapsed/steps,z=a.z+a.recoilZ*elapsed/steps
 if(!physics.canMove(a,x,z,a.heading))break
 a.x=x;a.z=z;physics.hitPedestrians(a)
 }
 a.recoilTime-=elapsed;a.recoilX*=Math.exp(-dt*5);a.recoilZ*=Math.exp(-dt*5)
 return true
 }
 let target=routeTarget(a)
 if(!target)return false
 const dx=target.x-a.x,dz=target.z-a.z,remaining=Math.hypot(dx,dz)
 const direction=Math.atan2(dx,dz),desiredHeading=physics.angle(direction+Math.PI)
 const turn=physics.angle(direction-a.angle),corner=Math.abs(turn)
 const gap=physics.headway(a,desiredHeading,19)
 let desired=Math.min(a.speed,Math.max(0,(gap-1.6)*1.25))
 if(corner>.28||a.join)desired=Math.min(desired,Math.max(1.0,4.0-corner*2.15))
 if(remaining<2.1)desired=Math.min(desired,2.4+remaining*1.5)
 const stopping=Math.max(1.1,a.pace*a.pace/11+1.3)
 const aheadX=a.x+Math.sin(direction)*Math.min(remaining,stopping),aheadZ=a.z+Math.cos(direction)*Math.min(remaining,stopping)
 if(!physics.staticClear(aheadX,aheadZ,desiredHeading))desired=Math.min(desired,.9)
 // The next car's rear determines a variable following distance, including player vehicles.
 if(gap<a.pace*.8+1.4)desired=0
 a.pace=desired>a.pace?Math.min(desired,a.pace+2.6*dt):Math.max(desired,a.pace-6.5*dt)
 const stepDistance=Math.min(remaining,a.pace*dt),steps=Math.max(1,Math.ceil(stepDistance/.17))
 let moved=0,blockedNow=false
 for(let i=0;i<steps;i++){
 const step=stepDistance/steps,x=a.x+Math.sin(direction)*step,z=a.z+Math.cos(direction)*step
 const delta=physics.angle(direction-a.angle),nextAngle=physics.angle(a.angle+T.MathUtils.clamp(delta,-3.3*dt/steps,3.3*dt/steps)),h=physics.angle(nextAngle+Math.PI)
 const hit=physics.contact(a,x,z,h)
 if(hit){physics.npcImpact(a,hit,Math.sin(direction)*a.pace,Math.cos(direction)*a.pace);blockedNow=true;break}
 if(!physics.staticClear(x,z,h)){a.pace=0;blockedNow=true;break}
 a.x=x;a.z=z;a.angle=nextAngle;a.heading=h;moved+=step
 physics.hitPedestrians(a)
 }
 if(moved>0){a.phase+=moved/.33;if(!a.join)a.d=T.MathUtils.clamp((a.x-a.e.a.x)*a.e.dx+(a.z-a.e.a.z)*a.e.dz,0,a.e.l)}
 a.wait=moved<.015||blockedNow?a.wait+dt:0
 a.blockedFor=moved<.015||blockedNow?(a.blockedFor||0)+dt:Math.max(0,(a.blockedFor||0)-dt*2)
 if(a.wait>5.5){
 // At a junction reroute before trying a short backwards clearance manoeuvre.
 const alternative=distance(a,lane(a.e,0))<3.2?pickRoad(a,true):null
 if(alternative){a.join=alternative;a.wait=0;return true}
 if(a.blockedFor>15&&distance(a,p)>18)return false
 const backX=a.x+Math.sin(a.heading)*.72,backZ=a.z+Math.cos(a.heading)*.72
 if(physics.canMove(a,backX,backZ,a.heading)){
 a.recoilX=Math.sin(a.heading)*1.65;a.recoilZ=Math.cos(a.heading)*1.65;a.recoilTime=.58;a.wait=0;a.pace=0
 }else a.wait=3.8
 }
 return true
 }
 function stroll(a,dt,p){
 if(window.motrilTrafficPhysics?.carAt(a.x,a.z,null,.12))return false
 const target=a.pts[a.to]
 if(distance(a,target)<.54){
 a.to+=a.turn
 if(!a.pts[a.to]){a.turn*=-1;a.to+=a.turn*2}
 return true
 }
 const theta=Math.atan2(target.x-a.x,target.z-a.z)
 for(const delta of [0,.54,-.54,1.04,-1.04]){
 const angle=theta+delta,dx=Math.sin(angle),dz=Math.cos(angle)
 const q={x:a.x+dx*.49,z:a.z+dz*.49}
 if(!clear(q.x,q.z,.09)||distance(p,q)<.75||close(q,.27,a)||codeAt(q.x,q.z)<195)continue
 const turn=Math.atan2(Math.sin(angle-a.angle),Math.cos(angle-a.angle))
 a.angle+=turn*Math.min(1,dt*8)
 a.pace=Math.abs(turn)>1.4?.12:a.speed
 a.x+=dx*dt*a.pace;a.z+=dz*dt*a.pace
 if(window.motrilTrafficPhysics?.carAt(a.x,a.z,null,.12))return false
 a.phase+=dt*a.pace*4.68;a.wait=0;return true
 }
 a.pace=0;a.wait+=dt
 if(a.wait>1.3){a.turn*=-1;a.to=T.MathUtils.clamp(a.to+a.turn,0,a.pts.length-1);a.wait=0}
 return true
 }
 // Shared instanced geometry for clothes, articulated limbs and vehicles.
 const batches=new Map(),colors=new Map()
 const cloth=new T.MeshStandardMaterial({roughness:.89}),skinMat=new T.MeshStandardMaterial({roughness:.62})
 const glow=new T.MeshStandardMaterial({emissive:0xffe6bd}),rear=new T.MeshStandardMaterial({emissive:0xf01708})
 function draw(g,m,c,x,y,z,w,h,d,yaw=0,rx=0,rz=0){
 const k=g.id+'-'+m.id
 if(!batches.has(k)){
 const b=new T.InstancedMesh(g,m,1800)
 b.castShadow=b.receiveShadow=true;b.frustumCulled=false;b.setColorAt(0,new T.Color(1,1,1));b.count=0;b.instanceMatrix.setUsage(T.DynamicDrawUsage)
 group.add(b);batches.set(k,b)
 }
 const b=batches.get(k)
 if(!colors.has(c))colors.set(c,new T.Color(c).convertSRGBToLinear())
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,yaw,rz,'YXZ');dummy.updateMatrix()
 b.setMatrixAt(b.count,dummy.matrix);b.setColorAt(b.count++,colors.get(c))
 }
 const jackets=[0x436971,0x993c31,0xb88541,0x223342,0x675465,0xe9dfcb,0x295449,0x577699,0x5a3833]
 function pedestrian(a){
 const {id,phase:t,angle:ang,size:s}=a,co=Math.cos(ang),si=Math.sin(ang)
 const y=height(a.x,a.z)+rise(codeAt(a.x,a.z))
 const motion=Math.min(1,a.pace),bob=.026*Math.abs(Math.sin(t))*motion
 const shirt=jackets[id%jackets.length],pants=[0x223345,0x3e4146,0x655440,0x355376][id%4]
 const skin=[0xc78e68,0xe1b18d,0x9c6444,0xd4a180,0x74462f][id%5],hair=[0x33231a,0x392c24,0x725441,0xaba39a,0x201c1a,0x493326][id%6]
 function part(g,c,x,v,z,w,h,d,rx=0,rz=0,m=cloth){
 draw(g,m,c,a.x+(co*x+si*z)*s,y+v*s,a.z+(co*z-si*x)*s,w*s,h*s,d*s,ang,rx,rz)
 }
 function bone(c,x,v,z,V,Z,width){
 part(cylinder,c,x,(v+V)/2,(z+Z)/2,width,Math.hypot(v-V,z-Z),width,Math.atan2(Z-z,V-v))
 }
 part(sphere,pants,0,.91+bob,0,.365,.255,.26)
 part(pot,shirt,0,1.18+bob,0,.42,.49,.275,.04)
 part(sphere,shirt,0,1.397+bob,.01,.465,.17,.265)
 part(cylinder,skin,0,1.49+bob,.014,.112,.14,.12)
 part(sphere,skin,0,1.614+bob,.033,.171,.228,.196,0,0,skinMat)
 part(sphere,hair,0,1.683+bob,.008,.193,.143,.218)
 part(sphere,hair,0,1.617+bob,-.043,.18,.165,.11)
 if(id%3===0)part(sphere,hair,0,1.535+bob,-.095,.132,.231,.111,.26)
 part(sphere,skin,0,1.612+bob,.129,.033,.045,.032)
 if(id%4===0)part(sphere,0x312922,0,1.236+bob,-.151,.325,.392,.175)
 for(const k of [-1,1]){
 const stride=Math.cos(t)*k*motion,lift=Math.max(0,k*Math.sin(t))*motion
 const footZ=.325*stride,ankle=.096+lift*.145,hip=.902+bob
 const mid=(hip+ankle)/2,dist=Math.hypot(hip-ankle,footZ),bend=Math.sqrt(Math.max(.001,.448**2-dist**2/4))
 const knee=mid+footZ/dist*bend,kneeZ=footZ/2+(hip-ankle)/dist*bend
 bone(pants,.092*k,hip,0,knee,kneeZ,.154);part(sphere,pants,.092*k,knee,kneeZ,.141,.15,.15)
 bone(pants,.092*k,knee,kneeZ,ankle,footZ,.119)
 part(sphere,id%2?0x302b29:0xeee9dd,.092*k,ankle-.031,footZ+.052,.127,.121,.273,lift*.38)
 const elbowZ=-stride*.125-.065,handZ=-stride*.267+.024
 bone(shirt,.224*k,1.403+bob,.015,1.15+bob,elbowZ,.121)
 part(sphere,shirt,.212*k,1.395+bob,.01,.135,.143,.143)
 bone(shirt,.224*k,1.15+bob,elbowZ,.945+bob,handZ,.096)
 part(sphere,skin,.224*k,.91+bob,handZ,.079,.13,.088)
 part(sphere,0x302920,.037*k,1.637+bob,.119,.021,.012,.014)
 }
 }
 function car(a){
 const co=Math.sin(a.angle),si=-Math.cos(a.angle),rot=a.angle-Math.PI/2
 const slope=(height(a.x+co,a.z-si)-height(a.x-co,a.z+si))/2
 const y=height(a.x,a.z)+.058
 const part=(g,c,u,v,w,l,h,d,spin=0,m=enamel,tilt=0,roll=0)=>{
 const rim=Math.abs(w)>.94
 if(rim){
 const theta=-a.phase
 const center=Math.sign(u)*1.34
 const du=u-center,dv=v-.33
 u=center+du*Math.cos(theta)-dv*Math.sin(theta);v=.33+du*Math.sin(theta)+dv*Math.cos(theta);roll+=theta
 }
 if(c===0xfff6d7)m=glow
 if(c===0xb4211c)m=rear
 draw(g,m,c,a.x+co*u+si*w,y+v+slope*u,a.z-si*u+co*w,l,h,d,rot+spin,tilt,roll+slope)
 }
 vehicleBody(part,[0x777e84,0x8c2924,0xe9e5d6,0x253448,0x354e53][a.id%5])
 }
 let meter,ctx,master,noise,wind,sources=[],chirpAt=0,steps=0,prev=new V(),muted=false
 const volume=$('volume')
 function pan(){
 const node=ctx.createPanner()
 node.panningModel='HRTF';node.distanceModel='inverse';node.refDistance=2;node.rolloffFactor=1.15;node.maxDistance=100
 node.connect(master);return node
 }
 function level(dest,g=0){const v=ctx.createGain();v.gain.value=g;v.connect(dest);return v}
 function oscillator(dest,f,type='sine'){
 const n=ctx.createOscillator();n.type=type;n.frequency.value=f;n.connect(dest);n.start();return n
 }
 function ambient(dest,f,q){
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
 source.buffer=noise;source.loop=true;filter.type='bandpass';filter.frequency.value=f;filter.Q.value=q
 source.connect(filter);filter.connect(dest);source.start(0,random()*2);return filter
 }
 function audioStart(){
 if(!window.AudioContext||muted||(document.body.classList.contains('game')&&!window.motrilGameAudioReady))return
 if(!ctx){
 ctx=new AudioContext()
 const limiter=ctx.createDynamicsCompressor();meter=ctx.createAnalyser();limiter.connect(meter);meter.connect(ctx.destination)
 master=level(limiter);noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
 const data=noise.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=random()*2-1
 wind=level(master);ambient(wind,335,.82)
 for(let i=0;i<6;i++){
 const node=pan(),gain=level(node)
 if(i<3){
 const motor=oscillator(level(gain,.48),55,'triangle'),harmonic=oscillator(level(gain,.16),111)
 ambient(level(gain,.51),980,.69);sources.push({node,gain,motor,harmonic})
 }else{
 for(const f of [345,590,935,1410])ambient(level(gain,.56),f,3.8)
 sources.push({node,gain})
 }
 }
 }
 ctx.resume().catch(()=>{})
 }
 function soundOff(){if(ctx)ctx.suspend().catch(()=>{})}
 $('audioButton').onclick=()=>{muted=!muted;$('audioButton').textContent=muted?'Activar sonido':'Silenciar';if(muted)soundOff();else audioStart()}
 volume.oninput=()=>{if(!muted)audioStart()}
 function effect(x,y,z,f,duration,amount,tone=false){
 const node=pan(),gain=level(node),now=ctx.currentTime
 node.setPosition(x,y,z)
 let source
 if(tone){
 source=oscillator(gain,f);source.frequency.exponentialRampToValueAtTime(f*1.52,now+duration*.42);source.frequency.exponentialRampToValueAtTime(f*.91,now+duration)
 }else{
 source=ctx.createBufferSource();source.buffer=noise
 const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=f
 source.connect(filter);filter.connect(gain);source.start(now,random()*2)
 }
 gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(amount,now+.009);gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
 source.onended=()=>{node.disconnect();gain.disconnect()};source.stop(now+duration+.01)
 }
 let venues=[],trees=[]
 function sound(p,dt,density,cars){
 if(!ctx||ctx.state!=='running'||muted)return
 const now=ctx.currentTime
 master.gain.setTargetAtTime(+volume.value/100,now,.05)
 wind.gain.setTargetAtTime(.033+.014*Math.sin(now*.38),now,.25)
 const forward=new V(0,0,-1).applyQuaternion(cam.quaternion),up=new V(0,1,0).applyQuaternion(cam.quaternion)
 ctx.listener.setPosition(p.x,p.y,p.z);ctx.listener.setOrientation(...forward.toArray(),...up.toArray())
 const near=agents.filter(a=>a.car).sort((a,b)=>distance(a,p)-distance(b,p))
 sources.forEach(({node,gain,motor,harmonic},i)=>{
 const a=motor?near[i]:venues[i-3]
 if(!a){gain.gain.setTargetAtTime(0,now,.1);return}
 node.setPosition(a.x,height(a.x,a.z)+(motor?.55:1.45),a.z)
 if(motor){
 const radial=((p.x-a.x)*Math.sin(a.angle)+(p.z-a.z)*Math.cos(a.angle))/Math.max(.5,distance(a,p))
 const f=(43+a.pace*7+a.id%7)*(1+radial*a.pace/343)
 motor.frequency.setTargetAtTime(f,now,.12);harmonic.frequency.setTargetAtTime(f*2.03,now,.12)
 gain.gain.setTargetAtTime(.19+.046*a.pace,now,.1)
 }else gain.gain.setTargetAtTime(.21*density*(.82+.17*Math.sin(now*3+i)),now,.18)
 })
 if(now>chirpAt&&trees.length&&cycle.daylight.value>.35){
 const t=choose(trees.slice(0,5));effect(t.x,height(t.x,t.z)+3.6,t.z,2100+random()*1250,.19,.085,true)
 chirpAt=now+1.4+random()*5
 }
 const dist=distance(p,prev)
 if(dist<1)steps+=dist
 prev.copy(p)
 if(steps>.72){
 steps%=.72;if(!document.body.classList.contains('game'))effect(p.x,p.y-1.6,p.z,670,.15,.28)
 }
 for(const a of agents)if(!a.car&&a.pace>.3&&distance(a,p)<8){
 const foot=Math.floor(a.phase/Math.PI)
 if(foot!==a.lastStep)effect(a.x,height(a.x,a.z)+.1,a.z,550+a.id%8*90,.14,.12)
 a.lastStep=foot
 }
 }
 let active=false
 function stop(){
 active=group.visible=false;agents.length=0;center.x=1e6;previousTime=-1;$('activity').hidden=true;soundOff()
 }
 function update(p,dt){
 if(!walking){if(active||ctx?.state==='running')stop();return}
 if(!active){active=group.visible=true;$('activity').hidden=false;audioStart();prev.copy(p)}
 const stamp=localStamp(dayStart+Number(slider.value)*60000)
 const h=Number(stamp.slice(-5,-3))+Number(stamp.slice(-2))/60
 const [crowd,traffic]=density(h)
 const reset=previousTime<0||Math.abs(h-previousTime)>.18||distance(p,center)>60
 if(reset)agents.length=0
 if(distance(p,center)>19||reset){
 refresh(p)
 const points=localPOI(p,55).map(([x,z,k])=>({x,z,k})).filter(a=>distance(a,p)<55).sort((a,b)=>distance(a,p)-distance(b,p))
 venues=points.filter(a=>['cafe','bar','pub','restaurant'].includes(a.k)).slice(0,3)
 trees=points.filter(a=>a.k==='tree')
 }
 if(h!==previousTime){
 $('pace').textContent=crowd>.74?'Hora punta':crowd>.4?'Actividad media':crowd>.15?'Poco movimiento':'Madrugada'
 previousTime=h
 }
 const people=Math.round(Math.min(24,pool.length*.34)*crowd),motors=window.motrilTrafficPhysics&&links.length?Math.min(14,Math.max(3,Math.round(Math.min(14,links.length*.28)*Math.max(.35,traffic)))):Math.round(Math.min(8,links.length*.23)*traffic)
 for(const car of [false,true]){
 let amount=agents.filter(a=>a.car===car).length,goal=car?motors:people
 if(amount>goal){
 for(const a of agents.filter(a=>a.car===car).sort((a,b)=>distance(b,p)-distance(a,p)).slice(0,amount-goal))agents.splice(agents.indexOf(a),1)
 }
 for(let i=0;i<Math.min(reset?goal:1,goal-amount);i++)spawnAgent(car,p)
 }
 for(const b of batches.values())b.count=0
 glow.emissiveIntensity=.1+cycle.night.value*3;rear.emissiveIntensity=.1+cycle.night.value
 for(let i=agents.length-1;i>=0;i--){
 const a=agents[i]
 if(a.hit||distance(a,p)>76||!(a.car?drive(a,dt,p):stroll(a,dt,p))){agents.splice(i,1);continue}
 }
 for(let i=agents.length-1;i>=0;i--){const a=agents[i];if(a.hit){agents.splice(i,1);continue}if(a.car)car(a);else pedestrian(a)}
 for(const b of batches.values()){b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true}
 dummy.rotation.set(0,0,0)
 sound(p,dt,crowd,traffic)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)soundOff();else if(active)audioStart()})
 return {meter:()=>meter,update,stop,audioStart,agents,group,state:()=>ctx?.state,collision:(x,z)=>agents.some(a=>a.car?Math.abs((x-a.x)*Math.sin(a.angle)+(z-a.z)*Math.cos(a.angle))<2.32&&Math.abs((x-a.x)*Math.cos(a.angle)-(z-a.z)*Math.sin(a.angle))<1.12:Math.hypot(x-a.x,z-a.z)<.47)}
})()

$('traffic').onclick=()=>{enter(508,1247,-1.03);pitch=.005}
const parque=(()=>{
 const root=new T.Group();scene.add(root)
 const temple=new T.Group();temple.position.set(717.68,48,1585.9);temple.rotation.y=-.335;root.add(temple)
 const batches=new Map(),rand=seeded(71768),cream=0xe6c698,rose=0xb87669,pink=0xe3b6a2,iron=0x292c30,ivory=0xffe6bc
 const stone=new T.MeshStandardMaterial({roughness:.89}),trim7=new T.MeshStandardMaterial({roughness:.68})
 function finish(mesh,parent=root){mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh}
 function tex(key,scale=1){
 const maps={}
 for(const [suffix,slot] of [['Diffuse','map'],['nor_gl','normalMap'],['Rough','roughnessMap']]){
 const t=loader.load(parkMaps[key+'_'+suffix],()=>dirty=true)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(scale,scale);t.anisotropy=4
 if(slot==='map')t.encoding=T.sRGBEncoding
 maps[slot]=t
 }
 return new T.MeshStandardMaterial({...maps,side:T.DoubleSide})
 }
 const roofMat=tex('clay_roof_tiles'),wallMat=tex('old_stone_wall'),lawn=tex('grass_ground')
 const oct=new T.CylinderGeometry(.5,.5,1,8),pyramid=new T.CylinderGeometry(.012,.5,1,8)
 stone.onBeforeCompile=s=>{
 s.uniforms.plaster=pbr.grey_plaster_Diffuse
 s.vertexShader='varying vec3 materialPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmaterialPos=(instanceMatrix*vec4(position,1.)).xyz;')
 s.fragmentShader='uniform sampler2D plaster;varying vec3 materialPos;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.62+.72*texture2D(plaster,vec2(materialPos.x+materialPos.z,materialPos.y)/3.).rgb;')
 }
 function part(g,color,x,y,z,w,h,d,a=0,rx=0,rz=0,parent=temple,mat=stone){
 const key=parent.id+'-'+g.id+'-'+mat.id
 if(!batches.has(key))batches.set(key,{g,parent,mat,items:[]})
 batches.get(key).items.push([color,x,y,z,w,h,d,a,rx,rz])
 }
 const B=(...args)=>part(box,...args)
 const W=(g,c,x,y,z,w,h,d,a=0,rx=0,rz=0)=>part(g,c,x,y,z,w,h,d,a,rx,rz,root)
 function roof(x,y,z,w,d,h){
 const ridge=Math.max(0,(w-d)/2),pts=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],[x-ridge,y+h,z],[x+ridge,y+h,z]]
 const geo=new T.BufferGeometry(),pos=[],uv=[]
 for(const [a,b,c] of [[0,1,5],[0,5,4],[1,2,5],[2,3,4],[2,4,5],[3,0,4]]){
 const A=pts[a],D=pts[b],E=pts[c],dx=D[0]-A[0],dz=D[2]-A[2],len=Math.hypot(dx,dz)||1
 for(const q of [A,D,E]){pos.push(...q);uv.push(((q[0]-A[0])*dx+(q[2]-A[2])*dz)/len/3,Math.hypot(q[1]-y,((q[0]-A[0])*dz-(q[2]-A[2])*dx)/len)/3)}
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();finish(new T.Mesh(geo,roofMat),temple)
 }
 function cornice(x,y,z,w,d){
 for(const [dy,s,h,c] of [[-.31,.23,.13,cream],[-.12,.34,.18,ivory],[.025,.49,.11,cream]])B(c,x,y+dy,z,w+s,h,d+s)
 for(let u=-w/2+.18;u<w/2;u+=.34)B(cream,x+u,y-.27,z-d/2-.095,.12,.19,.19)
 }
 function arched(x,y,z,w,h,color,angle=0){
 const shape=new T.Shape(),r=w/2
 shape.moveTo(-r,0);shape.lineTo(-r,h-r);shape.absarc(0,h-r,r,Math.PI,0,true);shape.lineTo(r,0);shape.closePath()
 const mesh=finish(new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:new T.Color(color).convertSRGBToLinear(),side:T.DoubleSide})),temple)
 mesh.position.set(x,y,z);mesh.rotation.y=angle
 }
 function cross(x,y,z,h,c){B(c,x,y+h/2,z,h*.058,h,h*.06);B(c,x,y+h*.68,z,h*.51,h*.06,h*.06)}
 function window7(x,y,z,w=1.28,h=1.85){
 B(cream,x,y,z,w+.47,h+.48,.24);B(0x674a39,x,y,z-.14,w+.12,h+.12,.09);B(0x263542,x,y,z-.2,w,h,.06)
 for(let i=-3;i<=3;i++)B(iron,x+w*i/7,y,z-.247,.025,h,.022)
 for(const k of [-1,1])B(ivory,x,y+k*(h/2+.18),z-.07,w+.62,.14,.4)
 }
 // Nave, transept, ancillary buildings and sanctuary portal.
 for(const [x,z,w,d,h,rise] of [[-.5,6.6,28.5,13.2,10.65,3.15],[4,7,9,10,14.1,4.35],[14.5,8,7.3,11,8.85,2.1],[-.2,16,30.5,6.6,7.85,2.25],[6,19.1,8,4,6.6,1.9]]){
 B(rose,x,h/2-.65,z,w,h+1.3,d);cornice(x,h,z,w,d);roof(x,h+.1,z,w+.52,d+.55,rise)
 }
 B(rose,4.2,5.25,.78,8.55,10.5,3.35);cornice(4.2,10.65,.78,8.55,3.35);roof(4.2,10.74,.78,8.9,3.8,1.46)
 for(const [x,w,z] of [[-12.6,3.5,-.05],[-3.4,4.9,-.05],[4.2,8.3,-.96],[16.2,3.4,2.44]]){
 for(let i=0;i<11;i++){
 const y=.97+i*.87
 if(y>8.4&&x>15)continue
 if(y>6&&x===4.2){for(const k of [-1,1])B(pink,x+k*2.9,y,z,1.05,.59,.13)}
 else B(pink,x,y,z,w*.84,.6,.13)
 }
 }
 for(const x of [-14.45,-.36,8.35])B(cream,x,5,-.15,.57,10.06,.62)
 B(0xe4d6c6,-.5,.38,-.16,28.8,.76,.38)
 window7(-7,8,-.17);window7(4.4,8,-1.03)
 B(cream,4,12.85,1.91,1.24,1.31,.29);part(cylinder,iron,4,12.85,1.72,.73,.11,.73,0,Math.PI/2)
 cross(4,18.48,7,1.04,iron)
 arched(-7,.04,-.42,3.4,4.76,cream);arched(-7,.05,-.46,2.54,4.22,0x38211e)
 B(iron,-7,2.02,-.52,.045,4,.09)
 for(const k of [-1,1]){
 B(cream,-7+k*1.6,2.48,-.4,.42,4.94,.56)
 B(ivory,-7+k*1.58,.36,-.44,.68,.72,.72)
 B(ivory,-7+k*.9,5.67,-.52,2.23,.23,.45,0,0,-k*.56)
 for(let j=0;j<7;j++)for(const f of [.35,.96])part(sphere,0x976f43,-7+k*f,.38+j*.43,-.54,.063,.063,.063)
 }
 B(cream,-7,5.04,-.38,4.38,.35,.87);B(cream,-7,6,-.44,.91,1.4,.48)
 B(0x948575,-7,6,-.72,.65,1.06,.09)
 // Open bell chamber, clockwork and lantern.
 const tx=11.15,tz=-.46
 B(rose,tx,7.15,tz,4.95,14.6,4.95)
 for(const y of [4,8.15,10.8,14.52,20.05])cornice(tx,y,tz,4.99,4.99)
 for(const y of [2.4,6.22,9.43,12.54])window7(tx,y,-3.02,1.03,y<4?.97:1.36)
 for(const i of [-1,1])for(const j of [-1,1]){
 B(cream,tx+i*2.26,7.18,tz+j*2.26,.52,14.5,.52)
 B(rose,tx+i*1.69,17.1,tz+j*1.69,1.54,5.27,1.54)
 for(const d of [1.13,1.64,2.16]){
 B(cream,tx+i*d,17.2,tz+j*2.47,.16,4.95,.25)
 B(cream,tx+i*2.47,17.2,tz+j*d,.25,4.95,.16)
 }
 }
 B(rose,tx,19.51,tz,4.92,1.04,4.92)
 for(let k=0;k<4;k++){
 const a=k*Math.PI/2
 for(let i=0;i<15;i++){
 const t=(i+.5)*Math.PI/15
 part(box,cream,tx+Math.cos(a)*Math.cos(t)*1.01+Math.sin(a)*2.46,18.08+Math.sin(t)*1.01,tz-Math.sin(a)*Math.cos(t)*1.01+Math.cos(a)*2.46,.24,.25,.24,a,0,t)
 }
 }
 part(cone,0x564633,tx,16.79,tz,1.66,2.1,1.66)
 part(cylinder,iron,tx,15.78,tz,1.77,.16,1.77);B(iron,tx,18.22,tz,.19,1.15,.19)
 B(cream,tx,22.26,tz,3.88,4.4,3.88);cornice(tx,24.5,tz,3.93,3.93)
 // Rear gallery and buttresses facing the lower path.
 for(const x of [-12.6,-8.8,-5.1,-1.5,12.7]){
 B(cream,x,4.4,19.36,1.56,2.77,.24)
 B(0x443933,x,4.4,19.51,1.17,2.36,.1)
 for(let i=-3;i<=3;i++)B(iron,x+i*.15,4.4,19.6,.034,2.36,.042)
 B(cream,x,2.99,19.49,1.85,.16,.51)
 }
 for(const x of [3.1,8.9])B(cream,x,3.3,21.13,.37,6.6,.31)
 for(let j=0;j<7;j++)B(pink,6,.83+j*.85,21.13,4.61,.56,.14)
 B(cream,6,3.8,21.22,1.95,3.07,.19)
 B(iron,6,3.8,21.38,1.62,2.71,.14)
 for(const k of [-1,1])for(let i=0;i<5;i++){
 const z=4+i*2.75
 B(cream,k<0?-14.8:18.22,5.77,z,.21,2.51,1.52)
 B(iron,k<0?-14.94:18.33,5.77,z,.09,2.12,1.17)
 }
 const clockFace=label('reloj templo',ctx=>{
 ctx.fillStyle='#28282d';ctx.fillRect(0,0,512,512);ctx.translate(256,256);ctx.fillStyle='#f9dfa6';ctx.font='bold 53px Georgia';ctx.textAlign='center';ctx.textBaseline='middle'
 for(const num of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']){ctx.fillText(num,0,-191);ctx.rotate(Math.PI/6)}
 },true)
 const hands=[]
 for(let i=0;i<4;i++){
 const face=new T.Group();temple.add(face);face.position.set(tx,22.32,tz);face.rotation.y=i*Math.PI/2
 const clock=finish(new T.Mesh(new T.CircleGeometry(.84,48),clockFace),face);clock.position.z=1.96
 for(const l of [.45,.65]){
 const g=new T.Group();face.add(g);g.position.z=2.01
 const m=finish(new T.Mesh(new T.BoxGeometry(.061,l,.039),new T.MeshStandardMaterial({color:0xf7de98})),g);m.position.y=l/2;hands.push(g)
 }
 for(const k of [-1,1])B(ivory,k*1.68,0,1.95,.26,4,.25,0,0,0,face)
 }
 part(pyramid,0xb7ac94,tx,25.9,tz,4.45,3.1,4.45);part(oct,cream,tx,27.28,tz,2.43,3.03,2.43)
 part(oct,ivory,tx,28.73,tz,2.66,.25,2.66);part(pyramid,0x74808a,tx,30.02,tz,2.6,2.5,2.6)
 cross(tx,31.22,tz,2.13,iron)
 // Park surface and footways on a half-metre lattice.
 const cv=document.createElement('canvas');cv.width=1040;cv.height=1760
 const ctx=cv.getContext('2d',{willReadFrequently:true})
 ctx.scale(4,4);ctx.translate(-590,-1460)
 ctx.lineJoin=ctx.lineCap='round'
 function trace(pts){ctx.beginPath();for(const [x,z] of pts)ctx.lineTo(x,z)}
 trace(edge7);ctx.closePath();ctx.clip();ctx.fillStyle='#ff0000';ctx.fillRect(590,1460,260,440)
 function line(pts,w,c='#ffff00'){trace(pts);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}
 function fill(pts,c='#ffff00'){trace(pts);ctx.fillStyle=c;ctx.fill()}
 for(const [k,pts] of parqueDatos)if(k==='footway'||k==='steps'||k==='cycleway')line(pts,k==='footway'?2.65:2.1)
 const rect=(u,v,w,d,c)=>fill([[u,v],[u+w,v],[u+w,v+d],[u,v+d]].map(([x,y])=>world7(x,y)),c)
 rect(-17,-86,32,82,'#ff0000')
 for(const u of [-14,10])line([world7(u,-8),world7(u,-73),world7(-6,-91)],4.1,'#ffffee')
 for(const v of [-76,-64,-51,-38,-25])line([world7(-14,v),world7(10,v)],1.35)
 rect(-17,-9.6,36,31,'#ffffee');line(parqueDatos[603][1],3.2,'#ffffee');line(parqueDatos[575][1],3.7)
 line([world7(-14,-7),world7(-2,-7),world7(10,-7)],6,'#ffffee')
 fill([[764,1494],[779,1485],[823,1496],[813,1520],[780,1517]],'#ffffee')
 fill([[667,1684],[681,1666],[699,1660],[720,1671],[717,1684],[691,1700],[676,1702]],'#ffffee')
 fill(pool7,'#ff0000')
 for(const i of [544,589,640,521])fill(parqueDatos[i][1],'#ffff55')
 const bytes=ctx.getImageData(0,0,cv.width,cv.height).data
 const plan=new T.CanvasTexture(cv);plan.flipY=false;plan.anisotropy=4
 parkMask.value=plan
 function channel(x,z,ch){return bytes[(Math.floor((z-1460)*4)*1040+Math.floor((x-590)*4))*4+ch]||0}
 const grassMap=lawn.map
 lawn.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{plan:{value:plan},paving:pbr.pavement_01_Diffuse,sand:pbr.concrete_pavement_02_Diffuse})
 s.vertexShader='varying vec3 world7;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworld7=position;')
 s.fragmentShader='varying vec3 world7;uniform sampler2D plan,paving,sand;\n'+s.fragmentShader.replace('#include <map_fragment>',`
 vec2 p=world7.xz;
 vec4 zones=texture2D(plan,(p-vec2(590.,1460.))/vec2(260.,440.));
 if(zones.a<.45)discard;
 vec2 st=mat2(.944,-.329,.329,.944)*p;
 vec3 grass=mapTexelToLinear(texture2D(map,vUv)).rgb*vec3(.69,1.14,.62);
 vec3 walk=mix(texture2D(sand,st/5.).rgb*vec3(1.37,1.26,1.12),texture2D(paving,st/4.).rgb*vec3(1.3,1.12,1.),zones.b);
 diffuseColor.rgb=mix(grass,pow(walk,vec3(2.2)),zones.g);
 `)
 }
 const terrain=new T.PlaneGeometry(260,440,520,880);terrain.rotateX(-Math.PI/2);terrain.translate(720,0,1680)
 const pos=terrain.attributes.position
 for(let i=0;i<pos.count;i++){
 const x=pos.getX(i),z=pos.getZ(i)
 pos.setY(i,height(x,z)+.035);terrain.attributes.uv.setXY(i,x/6,z/6)
 }
 terrain.computeVertexNormals()
 // Recortar por sectores sin perder la resolución de medio metro en los senderos.
 const sectors=[]
 for(let j=0;j<880;j+=110)for(let i=0;i<520;i+=130){
 const g=new T.BufferGeometry(),indices=new Uint32Array(110*130*6)
 let k=0
 for(let row=j;row<j+110;row++)for(let col=i;col<i+130;col++){
 const a=row*521+col
 indices[k++]=a;indices[k++]=a+521;indices[k++]=a+1
 indices[k++]=a+521;indices[k++]=a+522;indices[k++]=a+1
 }
 for(const [name,attr] of Object.entries(terrain.attributes))g.setAttribute(name,attr)
 g.setIndex(new T.BufferAttribute(indices,1))
 g.boundingSphere=new T.Sphere(new V(622.5+i/2,36,1487.5+j/2),55)
 const patch=finish(new T.Mesh(g,lawn));patch.castShadow=false
 sectors.push(patch)
 }
 const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Box3(new V(530,-10,1320),new V(895,140,1940))
 function rail(pts,thickness,h,base,material=stone,color=iron){
 for(let i=1;i<pts.length;i++){
 const [x,z]=pts[i-1],[u,v]=pts[i],len=Math.hypot(u-x,v-z),dir=-Math.atan2(v-z,u-x)
 const n=Math.max(1,Math.ceil(len/1.8))
 for(let j=0;j<n;j++){
 const t=(j+.5)/n,a=x+(u-x)*t,b=z+(v-z)*t
 const delta=height(x+(u-x)*(j+1)/n,z+(v-z)*(j+1)/n)-height(x+(u-x)*j/n,z+(v-z)*j/n)
 part(box,color,a,height(a,b)+base+h/2,b,Math.hypot(len/n,delta)+.05,h,thickness,dir,0,Math.atan2(delta,len/n),root,material)
 if(h<.12)W(cylinder,color,a,height(a,b)+base/2,b,.055,base,.055)
 }
 }
 }
 const rim=parqueDatos[603][1]
 rail(rim,.44,3.8,-3.35,wallMat,0xffffff);rail(rim,.56,.14,.43,stone,cream)
 rail(parqueDatos[575][1],.068,.064,.89,stone,0x84664d)
 for(const u of [-16.1,12.1])rail([world7(u,-75),world7(u,-10)],.24,.82,-.44,stone,0xf4eee1)
 const ground=(u,v)=>height(...world7(u,v))-48
 for(let j=0;j<6;j++){
 const v=-76+j*12.69
 for(const sign of [-1,1]){
 const u=-2+sign*5.2
 for(let i=0;i<4;i++){const t=v+i*.47;B(0xece3d0,u,ground(u,t)+.086,t,5,.56,.52)}
 for(let i=0;i<9;i++){
 const x=-2+sign*(2.45+i*.99)
 B(0x446224,x,ground(x,v+2)+.18,v+2,1.05,.47,.58)
 }
 }
 for(let k=0;k<34;k++){
 const u=-2+(rand()-.5)*2.65,t=v+4+rand()*1.34
 part(sphere,k%3?0xffab1a:0xdf4024,u,ground(u,t)+.165,t,.25,.24,.25)
 }
 }
 for(const v of [-82,-70,-58,-46,-34,-22])for(const u of [-8,4]){
 for(let i=0;i<7;i++){
 const x=u+rand()*1.5,z=v+rand()*2
 part(leafPlane,0xb5c972,x,ground(x,z)+.43,z,1.23,.84,1,rand()*3,0,0,temple,leaves)
 }
 }
 const cy=ground(-6,-91)
 B(cream,-6,cy+.56,-91,1.35,1.2,1.35);B(ivory,-6,cy+1.23,-91,1.6,.18,1.6);cross(-6,cy+1.3,-91,3.5,cream)
 // Curved fronds with separate pinnae.
 function makeFrond(){
 const pts=[],idx=[]
 function xy(t,w){return [w,1.46*Math.sin(t*2.85)-.89*t*t-Math.abs(w)*.65,t*3.65]}
 for(let i=0;i<44;i++){
 const t=i/44,w=.38*Math.sin(Math.PI*t)**.54+.05
 for(const sign of [-1,1]){
 const a=pts.length/3
 for(const q of [xy(t,0),xy(t+.029,0),xy(t+.105,sign*w),xy(t+.088,sign*w)])pts.push(...q)
 idx.push(a,a+1,a+2,a,a+2,a+3)
 }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(idx);geo.computeVertexNormals();return geo
 }
 const ivy=label('ivy8',c=>{
 const sample=seeded(83579)
 for(let i=0;i<750;i++){
 const a=sample()*6.283,r=Math.sqrt(sample())*222
 const x=256+Math.cos(a)*r,z=235+Math.sin(a)*r
 c.save();c.translate(x,z);c.rotate(sample()*5)
 c.fillStyle='hsl('+(70+sample()*40)+',42%,'+(14+sample()*32)+'%)'
 c.beginPath();c.ellipse(0,0,6+sample()*9,12+sample()*14,0,0,6.29);c.fill()
 c.strokeStyle='#c2c27370';c.beginPath();c.moveTo(0,-13);c.lineTo(0,12);c.stroke();c.restore()
 }
},true)

 const frond=makeFrond(),green=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.82})
 function palm(x,z,h){
 const y=height(x,z)
 hard7.push([x,z,.64])
 W(cylinder,0x735640,x,y+h/2,z,.49,h,.49)
 for(let i=0;i<h;i+=.29)W(pot,0x87694c,x,y+i,z,.54,.24,.54)
 W(sphere,0x674526,x,y+h-.2,z,1.13,1.58,1.13)
 for(let i=0;i<31;i++)part(frond,[0x395c22,0x486925,0x77832c,0x233d1e][i%4],x,y+h,z,.96,.96,.96,i*2.4,-1.15+i*.064,0,root,green)
 }
 for(const v of [-72,-58,-44,-30,-16])for(const u of [-9.7,5.7])palm(...world7(u,v),v===-16?4.7:6.2+rand()*2.2)
 for(let j=0;j<6;j++)for(const u of [-10.7,6.7]){
 const v=-68+j*10
 part(sphere,0x334923,u,ground(u,v)+1.55,v,1.48,3.36,1.48)
 }
 for(const u of [-10,6])for(let i=0;i<24;i++)part(frond,0x395522,u,.52,-10,.41,.38,.38,i*2.4,-.92+i*.041,0,temple,green)
 const planted=[]
 function pine(x,z,h){
 if(!park7(x,z)||water7(x,z)||channel(x,z,1)>90||planted.some(([a,b])=>(x-a)**2+(z-b)**2<12))return
 const [u,v]=local7(x,z)
 if(u> -17&&u<20&&v<24)return
 const y=height(x,z),r=h*.31
 planted.push([x,z]);hard7.push([x,z,.54])
 W(cylinder,0x594236,x,y+h*.38,z,.34,h*.76,.34)
 for(let i=0;i<6;i++){
 const a=i*2.4,k=rand()*r*.8
 W(sphere,[0x324d26,0x4c6229,0x26452c][i%3],x+k*Math.sin(a),y+h*.81+rand()*r*.43,z+k*Math.cos(a),r*1.52,r*1.29,r*1.46)
 }
 for(let i=0;i<24;i++){
 const a=i*2.4
 part(leafPlane,0xabc582,x+Math.sin(a)*r,y+h*.9+r*(rand()-.5),z+Math.cos(a)*r,r*1.7,r*1.55,1,a,rand()-.5,0,root,ivy)
 }
 }
 for(const [k,path] of parqueDatos)if(k==='tree')pine(...path[0],6+rand()*5)
 for(const [x,z] of copas)if(x>670&&z<1840)pine(x,z,5+rand()*6)
 for(let z=1504;z<1734;z+=5.8)pine(829+Math.sin(z*.03)*3,z,6+rand()*3)
 for(const [x,z,h] of arboles)if(x>600&&x<840&&z>1470&&z<1890&&rand()<.66)pine(x,z,Math.min(11,h))
 for(const v of [-64,-46,-26,-10,6,19])for(const u of [-19.5,19.7])pine(...world7(u,v),9+rand()*4)
 for(let i=0;i<4;i++)palm(783+i*8,1599-i*2,5.6+i*.6)
 const lakeShape=new T.Shape(pool7.map(([x,z])=>new T.Vector2(x,-z)))
 const lakeMat=new T.MeshStandardMaterial({color:0x164941,roughness:.83,metalness:.01,side:T.DoubleSide})
 lakeMat.onBeforeCompile=s=>{
 s.vertexShader='varying vec2 lakeUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlakeUV=position.xy;')
 s.fragmentShader='varying vec2 lakeUV;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
 float ripples=sin(lakeUV.y*29.+sin(lakeUV.x*5.))+sin(lakeUV.x*10.+lakeUV.y*18.);
 normal=normalize(normal+vec3(.034*ripples,.027*sin(lakeUV.x*16.),0.));
 diffuseColor.rgb*=.72+.1*ripples;
 `)
 }
 const lake=finish(new T.Mesh(new T.ShapeGeometry(lakeShape),lakeMat));lake.rotation.x=-Math.PI/2;lake.position.y=25.99
 const poolRing=[...pool7,pool7[0]]
 for(let i=1;i<poolRing.length;i++){
 const [x,z]=poolRing[i-1],[a,b]=poolRing[i]
 W(box,0xbfb89f,(x+a)/2,25.89,(z+b)/2,Math.hypot(a-x,b-z)+.2,.65,.41,-Math.atan2(b-z,a-x))
 }
 for(const [x,z] of [[807,1660],[805,1676],[810,1707]]){
 W(cylinder,0x59622a,x,26,z,4.1,.32,4.1)
 for(let i=0;i<16;i++)W(sphere,0x547931,x+rand()*2-1,26.35,z+rand()*2-1,1.3,1.1,1.3)
 }
 function light(x,z){
 const y=height(x,z)
 W(cylinder,iron,x,y+2.35,z,.116,4.7,.116)
 W(pot,iron,x,y+.51,z,.31,1,.31);W(box,iron,x,y+3.99,z,1.24,.069,.069)
 for(const s of [-1,1]){
 part(pot,0xffedcd,x+.57*s,y+4.32,z,.35,.6,.35,0,0,0,root,lampGlass);W(cone,iron,x+.57*s,y+4.72,z,.57,.27,.57)
 }
 hard7.push([x,z,.35])
 }
 for(const [u,v] of [[-2,-6],[-11,-26],[7,-26],[-11,-52],[7,-52],[-11,-75],[7,-75]])light(...world7(u,v))
 for(const [k,pts] of parqueDatos){
 const [x,z]=pts[0]
 if(!park7(x,z))continue
 if(k==='street_lamp')light(x,z)
 if(k==='bench'){
 const y=height(x,z)
 for(const a of [-.68,.68])W(box,iron,x+a,y+.3,z,.09,.58,.47)
 for(let i=0;i<4;i++)W(box,0x875531,x,y+.53,z+i*.12-.18,1.8,.07,.108)
 for(let i=0;i<3;i++)W(box,0x875531,x,y+.69+i*.12,z-.2,1.8,.1,.07)
 hard7.push([x,z,.82])
 }
 }
 // Roundabout, tourism pavilion and skatepark.
 for(const x of [675,697,709]){
 const y=height(x,1680)
 for(let i=0;i<14;i++){
 const t=i/14
 W(box,0xada99f,x+i*.32,y+.7*t*t,1680, .35,1.52*t*t+.18,5)
 }
 }
 // South garden: reconstructed play equipment, fitness bars and court.
 for(const [x,z] of [[782,1729],[773,1736],[793,1744]]){
 const y=height(x,z)
 for(const i of [-1,1])for(const j of [-1,1])W(cylinder,0x35646a,x+i*.9,y+1.49,z+j*.9,.12,3,.12)
 W(box,0xb87943,x,y+1.45,z,2.1,.19,2.1)
 W(pyramid,0xbd5031,x,y+3.46,z,3.54,1.15,3.54,Math.PI/8)
 W(box,0xdaa338,x,y+.84,z+2.25,1.05,.14,3.13,0,.49)
 for(const i of [-1,1])W(box,0x437a78,x+i*.52,y+.97,z+2.25,.1,.32,3.16,0,.49)
 for(let i=0;i<5;i++)W(box,0xbb7437,x,y+.16+i*.265,z-2.37+i*.29,1,.24,.31)
 hard7.push([x,z,1.26])
 }
 for(let j=0;j<5;j++){
 const x=727+j*2.15,z=1752,y=height(x,z)
 for(const k of [-1,1])W(cylinder,iron,x,y+1.22,z+k*.84,.085,2.44,.085)
 W(cylinder,0xba673d,x,y+2.38,z,.079,1.76,.079,0,Math.PI/2)
 }
 for(const i of [521,761])rail(parqueDatos[i][1],.13,.052,.09,stone,0xf2eee6)
 for(const side of [-1,1]){
 const z=1785+side*14,x=764,y=height(x,z)
 W(cylinder,iron,x,y+1.8,z,.16,3.6,.16)
 W(box,ivory,x,y+3.35,z,1.84,1.12,.11)
 const hoop=finish(new T.Mesh(new T.TorusGeometry(.24,.026,8,24),new T.MeshStandardMaterial({color:0xb73711})))
 hoop.position.set(x,y+3.07,z-side*.33);hoop.rotation.x=Math.PI/2
 }
 for(const [x,z] of [[805,1660],[805,1676],[810,1707]])for(let i=0;i<12;i++)
 part(leafPlane,0xabcf7d,x+rand()*2-1,26.76,z+rand()*2-1,1.6,1.5,1,i*2.4,.4,0,root,leaves)
 // Avenida de Nuestra Señora de la Cabeza. Coordenadas relativas al paso peatonal.
 const paseo=new T.Group()
 paseo.position.set(714.38,0,1494.47);paseo.rotation.y=-exA;root.add(paseo)
 {
 const rng=seeded(1814208),dark=0x20272a,sand=0xd6cbb6,rust=0x623f31
 const floor=(u,v)=>height(...exWorld(u,v))+.175
 const add=(g,c,u,y,v,w,h,d,a=0,rx=0,rz=0,m=stone)=>part(g,c,u,y,v,w,h,d,a,rx,rz,paseo,m)
 const cube=(...a)=>add(box,...a)
 const post=(x,y,z,r,h,c=dark)=>add(cylinder,c,x,y+h/2,z,r,h,r)
 const pane=new T.MeshStandardMaterial({roughness:.19,metalness:.15,transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide})
 const sign=(text,x,y,z,w,h,ang,bg,fg)=>{
 const mat=label('paseo8'+text,c=>{
 c.fillStyle=bg;c.fillRect(0,0,512,128);c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle'
 c.font='bold 92px Arial';c.fillText(text,256,68,493)
 })
 const m=finish(new T.Mesh(leafPlane,mat),paseo)
 m.position.set(x,y,z);m.scale.set(w,h,1);m.rotation.y=ang;m.castShadow=false
 }
 // Bar de la cabecera. Estructura de aluminio, barra, expositores y cerramiento acristalado.
 const y=floor(-10,-6)
 cube(sand,-9.9,y-.12,-7.2,5.51,.28,9.25)
 cube(0xf1e6d3,-9.9,y+3.26,-7.2,6.26,.48,10.05)
 cube(dark,-9.9,y+3,-7.2,6.16,.09,9.95)
 cube(0xcbbfa9,-9.9,y+3.77,-6.9,5.36,.63,8.5)
 for(let i=0;i<9;i++){
 cube(dark,-9.9,y+3.58+i*.075,-11.2,5.4,.046,.09)
 for(const x of [-12.61,-7.19])cube(dark,x,y+3.58+i*.075,-6.9,.09,.046,8.58)
 }
 for(const x of [-12.55,-7.25]){
 cube(sand,x,y+1.5,-4.58,.22,3,3.8)
 for(let j=0;j<=4;j++)cube(dark,x,y+1.5,-11.68+j*1.3,.096,3,.11)
 for(let j=0;j<4;j++)cube(0x56716d,x,y+1.48,-11.03+j*1.3,.026,2.9,1.27,0,0,0,pane)
 for(const h of [.09,1.14,2.53,2.94])cube(h===1.14?0xd4dbcf:dark,x,y+h,-9.1,.11,h===1.14?.19:.087,5.25)
 }
 for(let j=0;j<5;j++)cube(dark,-12.55+j*1.325,y+1.5,-11.69,.097,3,.1)
 for(let j=0;j<4;j++)cube(0x536762,-11.89+j*1.325,y+1.5,-11.69,1.3,2.93,.025,0,0,0,pane)
 for(const h of [.08,1.14,2.53,2.93])cube(h===1.14?0xbcc9c1:dark,-9.9,y+h,-11.7,5.4,h===1.14?.2:.095,.11)
 cube(sand,-9.9,y+1.52,-2.8,5.4,3,.23)
 cube(0x64462f,-9.9,y+.56,-8.32,1.4,1.1,4.35)
 cube(0xe5d8c5,-9.9,y+1.15,-8.32,1.7,.095,4.48)
 for(let i=0;i<4;i++){
 post(-11.2,y,-9.99+i,.073,.77);post(-11.2,y+.77,-9.99+i,.41,.09,0x98633f)
 }
 for(let j=0;j<3;j++){
 cube(0x684d34,-9.9,y+.91+j*.55,-3,4.1,.06,.36)
 for(let i=0;i<18;i++)post(-11.8+.22*i,y+.95+j*.55,-3.04,.105,.27+rng()*.13,[0x796222,0x3f582a,0x882e22][i%3])
 }
 sign('BAR TERRAZA',-10,y+3.28,-12.24,2.42,.402,Math.PI,'#ddd1bb','#151c21')
 sign('BAR TERRAZA',-13.046,y+3.27,-8,3.14,.42,-Math.PI/2,'#ddd1bb','#151c21')
 // Puesto de patatas, mostrador, persiana y extracción
 const t=floor(-8.5,19.3)
 cube(sand,-8.5,t+1.47,19.3,4.2,3,3.74)
 cube(dark,-8.5,t+3.04,19.3,5.45,.14,4.63)
 for(let j=0;j<16;j++)cube(0x434443,-8.5,t+3.132,17.1+j*.29,5.4,.052,.054)
 post(-7.3,t+3.15,20,.32,1.72,0x919592);post(-7.3,t+4.8,20,.63,.1,0x666969)
 for(let j=0;j<2;j++){
 const x=j?-6.34:-10.66
 cube(dark,x,t+1.66,19.3,.18,1.56,2.8)
 for(let i=0;i<24;i++)cube(0x828b87,x+(j?.1:-.1),t+1.05+i*.055,19.3,.056,.046,2.55)
 cube(0x42494a,x,t+.98,19.3,.61,.09,2.9)
 }
 sign('PATATAS MARI',-10.69,t+2.7,19.3,3.23,.46,-Math.PI/2,'#253034','#f5e1ba')
 cube(dark,-8.47,t+1.23,17.4,1.26,2.51,.14)
 // Barandilla modular de pletina plegada
 function fence(x,z,X,Z){
 const n=Math.ceil(Math.hypot(X-x,Z-z)/.76),a=-Math.atan2(Z-z,X-x),w=Math.hypot(X-x,Z-z)/n
 for(let i=0;i<n;i++){
 const u=x+(X-x)*(i+.5)/n,v=z+(Z-z)*(i+.5)/n,h=floor(u,v)
 const piece=(dx,dy,l,H,r=0)=>cube(rust,u+dx*Math.cos(a),h+dy,v-dx*Math.sin(a),l,H,.041,a,0,r)
 piece(0,.98,w+.012,.042);piece(-w/2,.49,.032,.98);piece(0,.51,.025,.81);piece(w/2,.49,.032,.98)
 for(const k of [-1,1])for(const j of [-1,1])piece(k*w/4,.5+j*.386,Math.hypot(w/2,.19),.027,Math.atan2(-j*k*.19,w/2))
 }
 }
 fence(-6.72,-4,-6.72,-10.9);fence(-6.72,-10.9,-7.9,-13.1);fence(-7.9,-13.1,-10,-14.53);fence(-10,-14.53,-14,-14.53);fence(-6.65,13,-6.65,24)
 // Jardines longitudinales y letras del paseo
 for(const [v,len] of [[12.8,11],[39,34],[67,10],[109,27],[135,15]]){
 const x=-26+.025*v,h=floor(x,v)
 cube(0x536834,x,h+.13,v,10.4,.32,len)
 for(const s of [-1,1]){
 cube(0xb8b3a5,x+s*5.2,h+.13,v,.23,.36,len)
 cube(0xb8b3a5,x,h+.13,v+s*len/2,10.6,.38,.21)
 }
 for(let i=0;i<len*2;i++){
 const u=x+rng()*9,z=v+(rng()-.5)*(len-1)
 add(sphere,0x465f2a,u,h+.38,z,.96,.53,.85)
 add(leafPlane,0xf5ebbc,u,h+.62,z,1.42,1.24,1,rng()*6,.22,0,ivy)
 }
 }
 cube(0x9a958a,-26,y+.32,6.89,9.3,.56,.81)
 // Letras corpóreas de la entrada, caras orientadas a Salobreña
 const glyphs={L:'06 00 40',A:'00 26 40/11 31',S:'46 06 03 43 40 00',E:'46 06 00 40/03 33',X:'06 40/00 46',P:'00 06 46 43 03',N:'00 06 40 46',D:'00 06 36 45 41 30 00'}
 ;[...'LAS EXPLANADAS'].forEach((ch,i)=>{
 if(!glyphs[ch])return
 for(const stroke of glyphs[ch].split('/')){
 const pts=stroke.split(' ')
 for(let j=1;j<pts.length;j++){
 const [a,b]=pts[j-1].split('').map(Number),[c,d]=pts[j].split('').map(Number)
 cube(0xf5f2e7,-21.96-i*.585-(a+c)*.053,y+.62+(b+d)*.076,6.83,Math.hypot((c-a)*.106,(d-b)*.152)+.072,.083,.167,0,0,Math.atan2((d-b)*.152,(a-c)*.106))
 }
 }
 })
 // Panel informativo, bolardos y rejillas del paso.
 const baseY=floor(-33,7)
 post(-33,baseY,7,.28,2.4)
 cube(dark,-33,baseY+3.03,7,3.54,1.88,.21)
 sign('MOTRIL',-33,baseY+3.34,6.88,2.95,.79,Math.PI,'#19262e','#80dac4')
 sign('COSTA  TROPICAL',-33,baseY+2.72,6.88,2.68,.37,Math.PI,'#19262e','#fff4d7')
 for(const v of [25,27,29]){
 const h=floor(-6.5,v)
 post(-6.5,h,v,.17,.89,0x243b75)
 for(let j=0;j<2;j++)post(-6.5,h+.54+j*.18,v,.176,.065,0xe2dfcc)
 }
 for(const v of [-2.4,2.4])for(const x of [-3.02,3.02]){
 const h=floor(x,v)-.11
 cube(0x282625,x,h,v,.4,.018,.69)
 for(let j=0;j<10;j++)cube(0x6a6860,x,h+.013,v-.3+j*.066,.39,.019,.027)
 }
 for(let v=8;v<116;v+=26){
 for(const s of [-1,1]){
 const x=5+s*.53,h=floor(x,v)+.015
 cube(0xece9d9,x,h,v,.068,.018,1.35)
 for(const j of [-1,1])cube(0xece9d9,x+j*.085,h,v+s*.51,.056,.02,.4,s*j*.48)
 }
 }
 // Guías metálicas, manivelas y azulejos del puesto
 for(const x of [-10.63,-6.37])for(let i=0;i<9;i++)cube(0x938e82,x,t+.3+i*.3,19.3,.019,.011,3.7)
 cube(0x939793,-8.84,t+1.12,17.29,.31,.043,.19)
 for(let i=0;i<7;i++)cube(0x989893,-8.47,t+2.1+i*.047,17.31,.86,.021,.063)
 for(let i=0;i<11;i++)cube(0x968e7d,-9.86,y+.25+i*.245,-2.678,5.3,.011,.013)
 // Macetas de piedra y buganvillas del crucero
 for(const x of [-8.7,4.7]){
 const v=-74,h=ground(x,v)
 B(cream,x,h+.49,v,.71,1,.71)
 B(ivory,x,h+1.02,v,.91,.117,.91)
 part(pot,cream,x,h+1.33,v,1.05,.51,1.05)
 part(cylinder,ivory,x,h+1.58,v,1.12,.08,1.12)
 for(let j=0;j<13;j++)part(leafPlane,0xb6d280,x,h+1.7,v,.81,.65,1,j*2.39,.17,0,temple,ivy)
 }
 for(let j=0;j<74;j++){
 const x=-2+(rng()-.5)*10,v=-71+rng()*1.7
 part(leafPlane,j%4?0xf9bdc6:0xd9e6ae,x,ground(x,v)+.36,v,.87,.96,1,j*2.39,.1,0,temple,ivy)
 }

 for(const v of [10,33,57,79,106,129]){
 for(const x of [-15.8,3.36]){
 const h=floor(x,v)
 post(x,h,v,.134,6.15)
 cube(dark,x-.58,h+6.03,v,1.25,.085,.09)
 cube(0x272d2e,x-1.29,h+6.04,v,.86,.103,.31)
 add(box,0xffefd7,x-1.29,h+5.97,v,.72,.045,.27,0,0,0,lampGlass)
 }
 }
 for(const v of [14,29,53,70,102,117,131])palm(...exWorld(-26+.025*v,v),6+rng()*3)
 // Mampostería de la ladera con juntas continuas en coordenadas métricas.
 const verts=[],uv=[]
 for(let i=-6;i<133;i++){
 const top=v=>Math.max(33.55,height(...exWorld(13.6,v))+.48),h=top(i),base=floor(9,i)
 for(const [v,Y] of [[i,base],[i+1,base],[i,h],[i,h],[i+1,base],[i+1,top(i+1)]]){
 verts.push(9.4+(Y-base)*.21,Y,v);uv.push(v/4.2,Y/3.3)
 }
 cube(0xd4cabb,8.44,base+.126,i+.5,.21,.45,1.018)
 cube(0x576a2e,8.92,base+.44,i+.5,.84,.48,1.03)
 const drop=.36+rng()*Math.min(3,h-base)
 for(let j=0;j<drop;j+=.39){
 const yy=h-j
 add(leafPlane,rng()<.15?0xf78ac8:0xb1b977,9.24+.21*(yy-base),yy,i+rng(),1.53,1.27,1,-1.57,.1,rng(),ivy)
 }
 for(let j=0;j<3;j++)add(leafPlane,0xc4d570,8.83,base+.72,i+rng(),1.1,.84,1,rng()*3,.23,0,ivy)
 }
 const masonry=new T.BufferGeometry()
 masonry.setAttribute('position',new T.Float32BufferAttribute(verts,3));masonry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));masonry.computeVertexNormals()
 finish(new T.Mesh(masonry,wallMat),paseo)
 // Faroles gemelos del jardín alto y bordes de ladrillo.
 for(const v of [-75,-51,-27,-10])for(const u of [-10.36,6.48]){
 const h=ground(u,v)
 part(cylinder,iron,u,h+2.14,v,.107,4.3,.107)
 part(cylinder,iron,u,h+.46,v,.24,.93,.24)
 B(iron,u,h+3.54,v,1.61,.058,.06)
 for(const s of [-1,1]){
 const x=u+s*.67
 part(cylinder,iron,x,h+3.82,v,.052,.58,.052)
 part(pot,ivory,x,h+4.29,v,.36,.48,.36,0,0,0,temple,lampGlass)
 part(cone,iron,x,h+4.64,v,.49,.26,.49)
 for(const k of [-1,1])B(iron,x+k*.145,h+4.29,v,.025,.51,.029)
 }
 }
 for(let j=0;j<6;j++)for(const u of [-9.9,5.9]){
 const v=-76+j*12.69
 for(let k=0;k<23;k++){
 const z=v+k*.52
 B(k%3?0xb17a52:0x9c6039,u,ground(u,z)+.12,z,.215,.21,.507)
 }
 }
 const visit=(u,v,a,b)=>{enter(...exWorld(u,v),a-exA);pitch=b}
 $('exInicio').onclick=()=>visit(-17.8,-19.8,Math.PI+.15,.04)
 $('exPuesto').onclick=()=>visit(-16,11,Math.PI+.44,.025)
 $('exMuro').onclick=()=>visit(6.91,36,Math.PI+.23,.12)
 $('exSubida').onclick=()=>open(-13.7,-78,Math.PI-.335+.187,.23)
 }

 const glorieta=new T.Group(), telas=[]
 root.add(glorieta)
 const agua=new T.MeshStandardMaterial({color:0x75b2a1,roughness:.21,metalness:.18})
 {
 const pi=Math.PI, rng=seeded(9128), metal=0x293337, plata=0xbcbab1, cal=0xe6d6b3
 const add=(g,c,x,y,z,w,h,d,a=0,rx=0,rz=0,m=stone)=>part(g,c,x,y,z,w,h,d,a,rx,rz,glorieta,m)
 const suelo=(x,z)=>height(x,z)+.155
 function marco(x,z,a,y=suelo(x,z)){
 const s=Math.sin(a),c=Math.cos(a)
 const xyz=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
 function pieza(col,u,h,v,w,b,d,g=box,rot=0,az=0,m=stone){
 const [X,Z]=xyz(u,v)
 add(g,col,X,y+h,Z,w,b,d,a+az,0,rot,m)
 }
 function rotulo(txt,u,h,v,w,b,bg,fg='#fff',font='bold 76px Arial'){
 const mat=label('g9'+txt+bg+fg+font+(w/b<2),t=>{
 
 t.fillStyle=bg;t.fillRect(0,0,512,128)
 t.fillStyle=fg;t.textAlign='center';t.textBaseline='middle'
 const [title,sub]=txt.split('|')
 t.font=font;if(w/b<2){t.save();t.translate(256,0);t.scale(3.1,1);t.fillText(title,0,sub?46:68,146);t.restore()}else t.fillText(title,256,sub?46:68,474)
 if(sub){t.font='bold 30px Arial';t.fillText(sub,256,102,452)}
 })
 pieza(0xffffff,u,h,v,w,b,1,leafPlane,0,0,mat)
 }
 return [pieza,rotulo,xyz]
 }
 function bandera(x,z,h,colors,scale=1){
 const y=suelo(x,z)
 add(cylinder,plata,x,y+h/2,z,.088*scale,h,.088*scale)
 add(sphere,0xc0ad76,x,y+h,z,.17*scale,.17*scale,.17*scale)
 add(cylinder,0x898983,x,y+.16,z,.21*scale,.37,.21*scale)
 const g=new T.PlaneGeometry(1.62*scale,scale,16,5)
 const m=label('bandera'+colors,t=>{
 colors.split(' ').forEach((col,i,l)=>{t.fillStyle='#'+col;t.fillRect(0,i*512/l.length,512,513/l.length)})
 if(colors==='bc2525'){for(const [color,d] of [['#157444',72],['white',48]]){
 t.strokeStyle=color;t.lineWidth=d;t.beginPath()
 if(d===72){t.moveTo(0,0);t.lineTo(512,512);t.moveTo(512,0);t.lineTo(0,512)}
 else{t.moveTo(256,0);t.lineTo(256,512);t.moveTo(0,256);t.lineTo(512,256)}t.stroke()}}
 },true)
 const f=finish(new T.Mesh(g,m),glorieta)
 f.position.set(x,y+h-.13,z);f.rotation.y=.27
 telas.push([g,scale,x])
 }
 // Acabados de la fuente
 const mineral=label('piedra9',t=>{
 const muestreo=seeded(5721)
 t.fillStyle='#efe6d3';t.fillRect(0,0,512,512)
 for(let j=0;j<32000;j++){
 const u=muestreo()*512,v=muestreo()*512
 t.fillStyle=muestreo()<.52?'rgba(105,83,52,.11)':'rgba(255,255,255,.39)'
 t.fillRect(u,v,1+muestreo()**5*13,1+muestreo()*2)
 }
 for(let j=0;j<150;j++){
 t.fillStyle='rgba(119,87,42,.038)'
 t.fillRect(muestreo()*512,muestreo()*512,16+muestreo()*155,2+muestreo()*7)
 }
 },true)
 const mirto=label('mirto9',t=>{
 const m=seeded(923)
 t.fillStyle='#293e17';t.fillRect(0,0,512,512)
 for(let j=0;j<18000;j++){
 t.fillStyle='hsl('+(73+36*m())+' 43% '+(13+m()*24)+'%)'
 t.beginPath();t.ellipse(m()*512,m()*512,2+m()*4,7+m()*3,m()*3,0,pi*2);t.fill()
 }
 },true)
 const escudo=label('escudo9',t=>{
 t.fillStyle='#867562';t.fillRect(0,0,512,512)
 t.fillStyle='#d5c7ac';t.beginPath();t.moveTo(100,155);t.lineTo(412,155);t.lineTo(402,351);t.quadraticCurveTo(256,531,110,351);t.fill()
 t.fillStyle='#706550';t.fillRect(167,275,178,83)
 for(const x of [165,230,295]){t.fillRect(x,213,51,89);for(let i=0;i<3;i++)t.fillRect(x+i*18,197,14,19)}
 t.fillStyle='#d5c7ac';t.fillRect(234,306,43,60)
 for(let i=0;i<5;i++){t.beginPath();t.arc(142+i*57,102,25,0,pi*2);t.fill()}
 t.fillRect(133,118,246,18)
 },true)
 // Travertino, grava y cubetas escalonadas
 const X=748.64,Z=1457.32,Y=32.4
 const disco=new T.CylinderGeometry(.5,.5,1,96)
 add(disco,0x88847b,X,Y-.1,Z,14,.49,14)
 add(disco,0xe9deca,X,Y+.143,Z,13.63,.042,13.63)
 for(let i=0;i<870;i++){
 const a=rng()*pi*2,r=5+rng()*1.75
 add(box,i%3?0xf0e3c9:0xccbfaa,X+r*Math.sin(a),Y+.168,Z+r*Math.cos(a),.045+rng()*.07,.027,.064,a)
 }
 bandera(X,Z,14,'bf1723 f7bb16 f7bb16 bf1723',2.08)
 add(box,0xb7a381,X,Y+.83,Z,4.92,1.56,4.92,.36)
 add(box,cal,X,Y+1.62,Z,5.04,.09,5.04,.36)
 for(let k=0;k<4;k++){
 const a=.36+k*pi/2,[pieza,sign]=marco(X,Z,a,Y)
 const b=(...args)=>args.length===7?pieza(...args,box,0,0,mineral):pieza(...args)
 b(0xa39478,-.91,.37,3.54,6.65,.46,2.1)
 b(0xffffff,-.91,.676,3.54,6.42,.022,2,box,0,0,agua)
 for(let j=0;j<8;j++){
 b(j%3?0xc2b190:0xcdbd9f,-3.91+j*.85,.47,4.64,.844,.62,.18)
 b(0xcebfa1,-3.91+j*.85,.48,2.47,.844,.65,.16)
 }
 for(const u of [-4.26,2.37])b(0xc3b28e,u,.47,3.56,.18,.62,2.03)
 b(cal,-.93,.79,4.64,6.87,.06,.215)
 b(cal,-1.27,1.57,2.62,1.6,.11,.44)
 for(let j=0;j<18;j++)b(0xffffff,-2+j*.085,1.11,2.82,.076,.88,.033,box,0,0,agua)
 for(let j=-2;j<=2;j++){
 b(0x705632,j*.56-.67,.73,4,.075,.16,.075,cone)
 b(0xe4f6e8,j*.56-.67,.691,4,.26,.01,.26,sphere)
 }
 b(0x9b8b73,2,1.96,2.12,.66,.85,.39)
 b(cal,2,2.4,2.12,.73,.065,.45)
 b(0xffffff,2,1.99,2.325,.47,.56,1,leafPlane,0,0,escudo)
 b(0xe3daca,1.54,1.21,2.5,1.16,.52,.054)
 sign('MOTRIL',1.54,1.21,2.534,1.06,.31,'#ded8c8','#47423b','bold 57px Georgia')
 b(0xffffff,3.84,.93,3.85,1.49,1.56,1.52,box,0,0,mirto)
 for(let j=0;j<40;j++){
 let t=j*2.4
 b(0x91aa58,3.84+.75*Math.sin(t),.4+rng()*1.13,3.85+.75*Math.cos(t),.91,.68,1,leafPlane,0,t,ivy)
 }
 for(let j=0;j<52;j++){
 const t=(j-26)*.017,r=5.28+rng()*.73,u=r*Math.sin(t),v=r*Math.cos(t)
 b(0xf5ebbc,u,.28,v,.65,.37,.61,sphere,0,j,mirto)
 b(j%3?0xeabc43:0xd06854,u,.46,v,.1,.09,.11,sphere)
 }
 for(let j=-5;j<=5;j++){let t=j*pi/22;b(0xbdb7a6,7.12*Math.sin(t),.028,7.12*Math.cos(t),.13,.061,.16,cylinder)}
 }
 agua.onBeforeCompile=s=>{
 s.uniforms.clock9={value:0};agua.userData.clock=s.uniforms.clock9
 s.fragmentShader='uniform float clock9;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 
 vec3 w9=cameraPosition-vec3(dot(viewMatrix[0].xyz,vViewPosition),dot(viewMatrix[1].xyz,vViewPosition),dot(viewMatrix[2].xyz,vViewPosition));
 float r9=sin(w9.x*21.+clock9+sin(w9.z*14.-clock9))+sin(w9.z*29.+w9.y*31.+clock9*2.);
 normal=normalize(normal+vec3(r9*.046,0.,.04*cos(w9.z*34.+clock9)));
 diffuseColor.rgb+=.04*r9;`)
 }
 // Escaparates con montantes, zócalo, puerta y caja de luz.
 function tienda(x,z,a,w,text,bg,fg='#fff',frame=metal,font){
 const [b,r]=marco(x,z,a)
 b(frame,0,1.58,.15,w,3.8,.39)
 const n=Math.max(2,Math.round(w/1.53)),d=w/n
 for(let j=0;j<n;j++){
 const u=(j+.5-n/2)*d
 b(j===1?0x1e2b30:0x34434a,u,1.45,.36,d-.095,j===1?2.82:2.47,.051)
 b(0x829397,u,2.52,.392,d-.1,.22,.022)
 b(frame,u,2.34,.414,d-.09,.06,.044)
 if(j===1)b(plata,u+d*.34,1.12,.43,.042,.51,.07)
 else b(0x273337,u,1.08,.41,d-.1,.054,.03)
 }
 b(frame,0,3.12,.395,w,.84,.27)
 r(text,0,3.12,.54,w,.82,bg,fg,font)
 return [b,r]
 }
 const blue='#105899',red='#b22a34',dark='#16191f',white='#fffaee',serif='bold 70px Georgia'
 {
 const [b,r]=tienda(737.35,1440.7,.15,6.1,'B   Sabadell',blue,white,0x939d98)
 b(0x566268,.82,1.36,.51,1.04,1.97,.35)
 b(0x141b21,.82,1.49,.71,.67,.42,.04)
 b(0x191918,.82,1.1,.71,.46,.05,.05)
 r('BS  ATM',.82,2.16,.71,.97,.29,blue)
 for(let i of [-2.27,2.28])r('Sabadell|MOTRIL',i,1.62,.45,.85,1.32,white,blue)
 for(let u of [-2.6,2.6]){
 b(0x202c34,u,11,-.27,1.18,14,.32)
 for(let j=0;j<13;j++)b(0x506273,u,4.52+j*1.07,-.09,1,.99,.06)
 }
 }
 tienda(741.58,1434.4,1.533,6,'B   Sabadell',blue,white,0x878d88)
 tienda(725.1,1442.45,.15,10.8,'Sabadell',blue,white,0x858884)
 tienda(740.5,1409,1.53,5.9,'Bucanero','#733529',white,metal,serif)
 tienda(757.12,1416,-1.62,5.5,'AK   SHOWROOM',dark)
 tienda(768.77,1414.03,.78,8.35,'MERCAORO|COMPRO ORO  ·  EMPEÑOS',dark,'#f3cb69',0x89612b,serif)
 {
 const [b,r]=tienda(759.78,1421.32,-.17,6.6,'AK|SHOWROOM',dark)
 b(0x27344f,0,4,.28,6.65,.91,.52)
 r('CIRUGÍA MAXILOFACIAL',0,4,.559,6.64,.85,'#283dc2',white,'64px Georgia')
 for(let j=0;j<10;j++)for(let u of [-1.76,1.76]){
 const h=5.1+j*3
 b(0xc69b56,u,h,-1.19,3.98,.93,4.34,disco)
 for(let v of [-.38,.05,.45])b(0xe4c181,u,h+v,-1.19,4.09,.12,4.45,disco)
 for(let k=-10;k<=10;k++)b(0xf6ebce,u+1.93*Math.sin(k*.139),h+.69,-1.19+2.12*Math.cos(k*.139),.057,.43,.062)
 b(0xe8d4a0,u,h+.91,-1.19,3.92,.065,4.31,disco)
 }
 }
 for(let j=0;j<10;j++)for(const [x,z,a,w] of [[767.7,1415.1,.78,11.8],[756.82,1411.1,-1.62,15.7]]){
 const [b]=marco(x,z,a)
 for(const offset of [0,.38,.76])b(0xd0a76a,0,4.74+j*3+offset,.12,w,.23,.36)
 }
 tienda(776.75,1459.28,-1.904,8.15,'LA PATRONA|CAFÉS   ·   VINOS   ·   TAPAS','#e7d2ac','#39271c',0xbbab92,serif)
 tienda(779.69,1450.65,-1.904,9.7,'La Flor de la Canela|HELADERÍA',white,'#a23855',0xbeafa1,'italic bold 60px Georgia')
 tienda(796,1436.46,.39,7.8,'padthaiwok',white,'#6a8d24')
 for(const [x,z,a,w,t] of [[775.58,1465,-1.48,3.7,'telepizza'],[777.13,1469.75,-1.02,6.4,'telepizza.es'],[781.52,1474.63,-.58,6.65,'telepizza'],[787.27,1476.82,-.1,5.65,'telepizza.es']]){
 const [b,r]=tienda(x,z,a,w,t,red,white,0xafa095,'italic bold 76px Arial')
 r('PIZZA|telepizza',-w*.31,1.45,.442,.94,1.86,red)
 }
 {
 const [b]=marco(777,1458,-1.904)
 for(let j=0;j<54;j++)b(j%2?0xdfd5bd:0xbba68c,-8+j*.306,2.71,1.29,.306,.092,1.83)
 for(let j=0;j<4;j++){
 b(0x8b513b,0,4+j*3.1,-2,17,.47,.23)
 for(let u of [-2,2]){
 b(0x724436,u,4.36+j*3.1,-1.39,3.92,.25,1.72)
 b(0x48504b,u,4.88+j*3.1,-.56,3.84,.85,.065)
 b(plata,u,5.36+j*3.1,-.56,3.93,.07,.092)
 }}
 }
 tienda(649.67,1456.33,.117,11.86,'mas ke PIZZAS|PIZZAS  ·  PERRITOS  ·  BOCATAS',dark,'#d7f499',0x201e1e,'italic bold 70px Georgia')
 tienda(656.76,1451.23,1.42,8.45,'Avalados por nuestra calidad',dark,white,0x292322,'italic 54px Georgia')
 tienda(641.55,1457.27,.117,4.29,'La Pera|FRUTAS Y VERDURAS',white,'#668825',0xbfca62)
 tienda(637.04,1457.79,.117,4.55,'Sweet Kocoa','#28727a',white,0xe2ddd1)
 const [piz,letra]=marco(649.67,1456.33,.117)
 piz(0x85bbbd,2.58,5.19,.66,6.6,1.1,.2)
 letra('PSYCOSALUD|CLÍNICA',2.58,5.19,.77,6.59,1.06,'#72b0b6')
 for(let i=-5;i<=5;i+=2.5)piz(0x9e643c,i,1.42,.51,.16,2.8,.19)
 letra('LOVE pizza',-3.85,1.68,.56,1.73,.63,dark,'#ffb481','italic bold 66px Georgia')
 tienda(656,1478,pi+.13,7,'farmacia Caballero',white,'#176040',0xe8e5de)
 const [cr]=marco(656,1478,pi+.13)
 for(const w of [.31,1.12])cr(0x1bba5a,2.65,3.92,.75,w,1.43-w,.28)
 tienda(625,1482,pi+.13,8,'vivanta   dental','#1b2840')
 tienda(616.4,1483.13,pi+.13,8,'☀  OCASO   SEGUROS','#232e59','#ebc461')
 tienda(673.8,1451.42,.14,6,'PRENSA   Y   REVISTAS   CASARES','#174287')
 const [kio,kr]=marco(673.8,1451.42,.14)
 kio(0xd6d2c2,0,1.56,-1.2,6,3.35,2.36)
 for(let i=0;i<20;i++)for(let j=0;j<5;j++)kio([0xb34b40,0xe7dcb6,0x657da5,0xe0aa59,0x83a382][Math.floor(rng()*5)],i*.28-2.67,.43+j*.34,.77-j*.06,.264,.321,.09)
 kio(0xf4f3ea,12,2.8,-3.69,10,5.6,3.13)
 kr('COLEGIO SANTO ROSARIO|Fundación Educativa Santo Domingo',12,4.6,-2,8,1.51,white,dark)
 // Fábrica de ladrillo tostado y retranqueo de la terraza
 const ladrillo=label('ladrillo9',t=>{
 t.fillStyle='#938575';t.fillRect(0,0,512,512)
 for(let row=0;row<110;row++)for(let j=-1;j<48;j++){
 t.fillStyle='hsl(35 31% '+(61+rng()*12)+'%)'
 t.fillRect((j+row%2*.5)*10.7,row*4.68,10,3.98)
 }
 },true)
 {
 const [b]=marco(777,1458,-1.904)
 b(0xd0b895,0,9.93,-5.7,17,12,7.15)
 b(0xffffff,0,9.93,-2.116,17,12,1,leafPlane,0,0,ladrillo)
 b(0xb99b7c,0,3.78,-1.31,17,.42,3.8)
 b(0x644533,0,15.99,-5.8,17.7,.28,8.35)
 for(let j=0;j<4;j++)for(let u of [-7,-5,-2,2,5,7]){
 const h=5.56+j*3.1,w=Math.abs(u)<4?3.4:1.26
 b(0x493932,u,h,-2.065,w,2,.08)
 b(0x405058,u,h,-2.005,w-.15,1.88,.06)
 b(0xe1d6ba,u,h,-1.96,.07,1.98,.07)
 b(0xe9ddc7,u,h+.66,-1.92,w,.6,.07)
 if(Math.abs(u)<4)for(let k=0;k<16;k++)b(k%2?0xa5805a:0xe9d9ba,u-1.6+k*.212,h+.84,-1.33,.212,.12,1.42)
 }
 }
 tienda(754.81,1375,-1.62,7.5,'Copyrap','#efe9da','#196c42',0xad936a)
 tienda(618.72,1460,.117,8.4,'DENTAL CLINICS','#bc2546')
 const [parking,pk]=marco(739.6,1376,1.57)
 for(const i of [-1,1]){
 parking(0xe2d9bf,0,.49,i*1.83,13,.95,.23)
 parking(metal,0,1.22,i*1.83,13,.065,.074)
 for(let u=-6;u<7;u+=2)parking(metal,u,1,i*1.83,.046,.53,.05)
 }
 pk('ENTRADA|PARKING PLAZA DEL TRANVÍA',0,.54,1.96,4,.78,dark)
 function poste(x,z,a,text){
 const [b,r]=marco(x,z,a)
 b(plata,0,1.24,0,.063,2.52,.063,cylinder)
 b(0xd7d5cd,0,2.15,0,.675,.83,.078)
 r(text,0,2.15,.048,.623,.77,'#164789')
 }
 for(const v of [[759,1476,2.7,'P|P. AURORA ↑'],[770,1456,-1.97,'TAXI'],[728,1446,-.13,'BUS|TAXI'],[753.4,1399,-1.6,'P|MOTOS'],[642,1464,.18,'P|a 40 metros'],[665,1474,3.2,'♙|EN ACERA'],[696,1450,0,'P|↑']])poste(...v)
 const flags=['147944 ffffff 147944','bc2525','f5bc14 be2621 f5bc14 be2621 f5bc14 be2621 f5bc14 be2621 f5bc14','ffffff 90c6eb ffffff','164c9c','bb3034 ffffff','137548 ffffff cc3232','ab2638','e8b733 b12620 e8b733','fff4d3','228cbd ffffef f8cf2c','d64227','b22730 f6c025','167248','b12b2b fef5cb','ac3630','234f83']
 for(let j=0;j<17;j++){
 const x=763+j*3.05,z=1479.3+Math.min(j,5)*1.21+Math.min(j,9)*.35
 bandera(x,z,8.8,flags[j])
 for(let i=0;i<2;i++){
 const u=x+i*1.52,v=z-1.1+i*.26,h=suelo(u,v)
 add(cylinder,metal,u,h+.38,v,.112,.84,.112)
 add(cylinder,plata,u,h+.69,v,.118,.043,.118)
 }}
 for(const [x,z,a,n] of [[725,1446,.16,9],[738,1444,.27,4],[773,1465,-1.68,4],[778,1475,-.58,4],[755,1422,-1.19,3]]){
 for(let i=0;i<n;i++){
 let u=1.5*(i-(n-1)/2)
 const [b]=marco(x+u*Math.cos(a),z-u*Math.sin(a),a)
 b(metal,-.75,.39,0,.045,.84,.045)
 b(metal,0,.795,0,1.52,.044,.044)
 for(const k of [-1,1])b(metal,0,.42,0,1.66,.025,.024,box,k*.455)
 b(metal,0,.42,0,.1,.1,.073,sphere)
 if(i===n-1)b(metal,.75,.39,0,.045,.84,.045)
 }}
 for(const [x,z,a] of [[757,1475,2.72],[769,1483,2.6],[734,1445,.4],[755,1423,-1.1],[771,1452,-1.86],[743,1417,1.6]]){
 const [b]=marco(x,z,a)
 for(let j=0;j<8;j++)b(0x94948c,j*j*.044,.46+j*.88,0,.142-j*.009,1.04,.14-j*.009,cylinder,-.1*j)
 b(metal,2.89,6.37,0,1.15,.12,.37)
 b(0xffedb5,3.03,6.3,0,.79,.026,.29)
 }
 for(const [x,z] of [[644,1461],[637,1462],[656,1460],[668,1458],[623,1463],[616,1465],[743,1431],[743,1425],[764,1438],[770,1431],[782,1421],[794,1410]])palm(x,z,5+rng()*2)
 for(const [x,z] of [[658,1461],[644,1463],[733,1445],[771,1461],[669,1475],[762,1479],[753,1404]]){
 const [b]=marco(x,z,0)
 b(0x293342,0,.46,0,.46,.91,.46,cylinder)
 b(0x11161a,0,.94,0,.412,.12,.412,cylinder)
 b(0x354351,0,1.036,0,.492,.14,.492,sphere)
 }
 {
 const [b,r]=marco(661,1474,pi)
 b(0xf6bb14,0,.64,0,.53,1.28,.53,cylinder)
 b(0xf9c420,0,1.29,0,.64,.26,.64,sphere)
 b(metal,0,1.09,.26,.33,.06,.02)
 r('CORREOS',0,.77,.27,.39,.117,'#f9be13','#17224c')
 const [vidrio]=marco(742,1386,0)
 vidrio(0x24804d,0,.64,0,1.35,1.24,1.35,cylinder)
 vidrio(0x24804d,0,1.22,0,1.35,.96,1.35,sphere)
 }
 for(let j=0;j<6;j++){
 const [b]=marco(659.4+j%2*2.48,1449.5+Math.floor(j/2)*2.46,.14)
 b(metal,0,.78,0,.86,.06,.86)
 b(metal,0,.39,0,.08,.77,.08,cylinder)
 b(metal,0,.05,0,.52,.06,.52,cylinder)
 for(const i of [-1,1]){
 b(metal,i*.71,.46,0,.45,.07,.45)
 b(metal,i*.916,.68,0,.054,.46,.45)
 for(let k of [-.17,.17])for(let q of [-.17,.17])b(metal,i*.71+k,.235,q,.04,.47,.04)
 }
 if(j%2){b(plata,0,1.25,0,.05,2.5,.05,cylinder);b(0xeae3d6,0,2,0,.51,1.53,.5,cone)}
 }
 for(let i=0;i<7;i++){
 const x=i<4?647+i*1.25:753,z=i<4?1460:1396+(i-4)*1.27,a=i<4?1.29:.22
 const [b]=marco(x,z,a)
 for(let k of [-.61,.61])add(cylinder,0x151820,x+k*Math.cos(a),suelo(x,z)+.23,z-k*Math.sin(a),.455,.14,.455,a,pi/2)
 b(0x29333a,0,.45,0,1.56,.46,.57,sphere)
 b(0x161719,-.24,.69,0,.79,.17,.51,sphere)
 b(0x31343a,.5,.69,0,.19,.86,.41,box,.29)
 b(metal,.38,1.06,0,.06,.064,.74)
 b(0x22272b,-.62,.92,0,.49,.43,.65)
 b(0xc03322,-.878,.85,0,.028,.11,.41)
 }
 // Bahía de taxis
 for(const u of [-5,0]){
 const a=1.23,x=766.8+u*Math.cos(a),z=1458-u*Math.sin(a)
 const [b,,pos]=marco(x,z,a,32.063)
 vehicleBody((g,c,i,j,k,w,h,d,az=0,m=painted,rx=0,rz=0)=>{
 const [px,pz]=pos(i,k)
 add(g,c,px,32.063+j,pz,w,h,d,a+az,rx,rz,m)
 },0xf7f6ec)
 b(0xefb843,0,1.64,0,.42,.16,.68)
 for(const side of [-1,1])b(0xd52f23,.02,.71,.87*side,1.17,.37,.045)
 }
 for(const x of [765.17,766.8]){
 const [b,r]=marco(x,x<766?1462.715:1458,1.23,32.063)
 for(const i of [-1,1])r('TAXI',0,1.64,.35*i,.415,.153,'#f8bc3d','#23211e')
 }
 const taxi=label('pintura9',c=>{c.fillStyle='#ffcd5c';c.font='bold 124px Arial';c.fillText('TAXI',12,110,490)})
 add(leafPlane,0xffffff,768.4,32.078,1453.4,3.54,.93,1,1.23,-pi/2,0,taxi)
 const [hidr]=marco(654,1461,.2)
 hidr(0xb22d27,0,.46,0,.24,.89,.24,cylinder)
 hidr(0xdd4032,0,.76,0,.35,.42,.35,sphere)
 hidr(0xb53223,0,.5,0,.45,.17,.17)
 for(const [x,z,a] of [[640,1462,.13],[738,1406,1.54],[668,1478,3.27]]){
 const [b]=marco(x,z,a)
 for(const i of [-1,1])b(metal,i*.81,.38,0,.084,.79,.53)
 for(let j=0;j<5;j++)b(0x875338,0,.46,j*.107-.214,2,.084,.094)
 for(let j=0;j<3;j++)b(0x875338,0,.62+j*.13,-.25,2,.11,.08)
 }
 // Marquesina y surtidores de Notario Gómez Acebo
 {
 const [b,r]=marco(799,1411,.36)
 b(0xe1e0d9,0,4.47,0,13,.4,7)
 b(0x22262b,0,4.95,0,13.2,.72,7.15)
 for(let u of [-4,0,4]){
 for(const i of [-1,1])b(0xb6b8b8,u+i*.64,2.4,0,.24,4.37,.25,cylinder,-i*.33)
 b(0xdbdad5,u,.15,0,2.63,.32,1.78)
 b(0xe97821,u,1,0,1,.28,.59)
 b(0x374043,u,1.58,0,.94,.88,.57)
 b(0xcfdccb,u,1.7,.3,.71,.32,.034)
 }
 r('REPSOL',1.7,4.94,3.59,4.26,.68,'#20242a',white,'italic bold 83px Arial')
 for(const [v,col] of [[.18,0xf18119],[-.17,0xe83220]])b(col,-1.69,4.96+v,3.61,1.06,.69,.15,sphere)
 b(0xeeeeec,-1.69,4.96,3.7,1.34,.145,.045)
 }
 // Emblemas redondos
 const circular=label('rotonda9',t=>{
 t.fillStyle='white';t.beginPath();t.arc(256,256,255,0,2*pi);t.fill()
 t.fillStyle='#124689';t.beginPath();t.arc(256,256,236,0,2*pi);t.fill()
 t.translate(256,256)
 for(let i=0;i<3;i++){
 t.rotate(2*pi/3);t.beginPath();t.arc(0,0,142,-1.29,.17,false);t.lineWidth=37;t.strokeStyle='white';t.stroke()
 t.fillStyle='white';t.beginPath();t.moveTo(76,-132);t.lineTo(-20,-144);t.lineTo(66,-204);t.fill()
 }
 },true)
 for(const a of [-.14,1.94,3.63]){
 const [b]=marco(X,Z,a,Y)
 b(plata,0,.58,6.45,.055,1,.055,cylinder)
 b(0xffffff,0,1,6.5,.71,.71,1,leafPlane,0,0,circular)
 }
 for(const [id,x,z,tx,tz,p] of [
 ['exFuente',753.1,1464.35,748.6,1457,.013],['exBanco',750,1450,740,1439,.21],['exTaxi',761,1467,779,1460,.095],['exPizza',652,1466,651,1456,.155],['exTorre',751,1432,760,1420,.31],['exFlags',757,1468,777,1485,.12]]){
 $(id)?.addEventListener('click',()=>{enter(x,z,Math.atan2(x-tx,z-tz));pitch=p})
 }
 }
 const barrioHC=construirHuerta({part,stone,ivy,frond,green,oct})
 for(const {g,parent,mat,items} of batches.values()){
 const mesh=new T.InstancedMesh(g,mat,items.length)
 items.forEach(([c,x,y,z,w,h,d,a,rx,rz],i)=>{
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,a,rz,'YXZ');dummy.updateMatrix()
 mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c).convertSRGBToLinear())
 })
 finish(mesh,parent)
 }
 dummy.rotation.set(0,0,0)
 const open=(u,v,angle,pitch7)=>{enter(...world7(u,v),angle);pitch=pitch7}
 $('templo7').onclick=()=>open(-5,-33,Math.PI-.335+.245,.447)
 $('rampa7').onclick=()=>open(-14,-67,Math.PI-.335,.27)
 $('jardin7').onclick=()=>open(-2,-46,Math.PI-.335,.28)
 $('lago7').onclick=()=>{enter(791,1684,-1.14);pitch=-.085}
 $('skate7').onclick=()=>{enter(685,1665,Math.PI);pitch=-.09}
 $('juegos7').onclick=()=>{enter(776,1720,-2.61);pitch=-.03}
 $('vista7').onclick=()=>{enter(713,1614,Math.PI-.335);pitch=-.12}
 return {root,planted,update(p){
 const minutes=Number($('clock').value.slice(0,2))*60+Number($('clock').value.slice(-2))
 hands.forEach((g,i)=>g.rotation.z=-Math.PI*2*minutes/(i%2?60:720))
 cam.updateMatrixWorld();frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 barrioHC(p,frustum)
 glorieta.visible=Math.hypot(p.x-735,p.z-1440,p.y-33)<610
 if(glorieta.visible){
 const t=performance.now()*.002
 if(agua.userData.clock)agua.userData.clock.value=t
 for(const [g,k,offset] of telas){
 const {position:l,uv}=g.attributes
 for(let j=0;j<l.count;j++){
 const u=uv.getX(j),v=uv.getY(j),a=u*8-t+offset
 l.setXYZ(j,k*1.52*u,k*(v-1-u*.21+.063*u*Math.sin(a)),k*u*.18*Math.cos(a+v*.65))
 }
 l.needsUpdate=true;g.computeVertexNormals()
 }
 }
 paseo.visible=Math.hypot(p.x-679,p.z-1545,p.y-33)<710
 root.visible=frustum.intersectsBox(bounds)&&Math.hypot(p.x-720,p.z-1650)<5200
 }}
})()




const manager=T.DefaultLoadingManager
let assetsReady=false,worldReady=false
manager.onStart=()=>{assetsReady=false}
manager.onProgress=(url,n,total)=>loadStep(69+25*n/total,'Preparando las texturas')
manager.onError=loadError
manager.onLoad=()=>{assetsReady=true;dirty=true}
go(0)
loadStep(63,'Construyendo los edificios')
requestAnimationFrame(()=>{
 buildings()
 detail()
 loadStep(94,'Preparando la primera vista')
 worldReady=true
 requestAnimationFrame(startViewer)
})
function startViewer(now){
 if(loadFailed)return
 if(!assetsReady||!worldReady){requestAnimationFrame(startViewer);return}
 loadStep(98,'Dibujando el mapa')
 for(const t of Object.values(pbr))r.initTexture(t.value)
 for(const t of Object.values(textures))r.initTexture(t)
 // Preparar los programas y texturas de la calle bajo la pantalla inicial.
 const sample=new V(510,height(510,1270)+1.7,1270)
 streetDetail=true;rebuild(sample);architecture(sample);while(buildTrim)architecture(sample);forest(sample)
 r.shadowMap.needsUpdate=true
 const saved=cam.position.clone(),rotation=cam.quaternion.clone()
 cam.position.copy(sample);cam.lookAt(510,sample.y,1200)
 atmosphere(sample)
 // Incluir también los materiales no instanciados fuera de la zona piloto.
 const photoWarm=new T.Mesh(leafPlane,new T.MeshStandardMaterial({map:townPhoto,transparent:true,opacity:.01,depthWrite:false,roughness:.89}))
 photoWarm.position.copy(sample);photoWarm.position.z-=4;photoWarm.receiveShadow=true;scene.add(photoWarm)
 const previews=[metal,glass,wood].map((mat,i)=>{
 const m=new T.Mesh(box,soften(mat))
 m.position.copy(sample);m.position.z-=6+i;m.castShadow=m.receiveShadow=true
 scene.add(m);return m
 })
 r.compile(scene,cam);r.render(scene,cam)
 for(const m of previews)scene.remove(m);scene.remove(photoWarm)
 cam.position.copy(saved);cam.quaternion.copy(rotation)
 streetDetail=false;dirty=changed=true
 const destinosCosta=['puerto','golf','poniente','varadero','santa-adela','azucenas','carchuna']
 const destinoCosta=destinosCosta.indexOf(location.hash.slice(1))
 if(destinoCosta>=0)go(destinoCosta===0?2:8+destinoCosta)
 if(location.hash==="#santa-ana")go(8)
 window.dispatchEvent(new Event("motril-ready"))
 frame(now)
 requestAnimationFrame(()=>{
 loadStep(100,'Mapa listo')
 requestAnimationFrame(()=>{
 const cover=$('boot')
 cover.style.opacity='0'
 setTimeout(()=>cover.remove(),340)
 })
 })
}
