// Huerta Carrasco. Coordenadas locales del visor, en metros. Las alturas y los
// detalles de las fachadas se interpretan a partir de las vistas de calle.
const huerta=(()=>{
 const ids=new Set([18417,18418,18419,18420,18421,18422,20048,20049,20050,20060,20061])
 const sombras=[]
 const sustituidos=new Set([...ids].map(i=>casas[i][1])),cells=new Map()
 const zona=(x,z)=>x>64&&x<316&&z>699&&z<1020&&x>62+.45*(z-802)&&x<240+.32*(z-700)
 function solido(x,z,w,d,a){
  const c=Math.cos(a),s=Math.sin(a),b=[x,z,w/2+.24,d/2+.24,c,s],r=(w+d)/2+1
  for(let i=Math.floor((x-r)/10);i<=Math.floor((x+r)/10);i++)for(let j=Math.floor((z-r)/10);j<=Math.floor((z+r)/10);j++){
   const k=i*1000+j
   if(!cells.has(k))cells.set(k,[])
   cells.get(k).push(b)
  }
 }
 function choca(x,z){
  if(x<55||x>325||z<690||z>1030)return false
  const list=cells.get(Math.floor(x/10)*1000+Math.floor(z/10))
  return list&&list.some(([u,v,w,d,c,s])=>Math.abs((x-u)*c-(z-v)*s)<w&&Math.abs((x-u)*s+(z-v)*c)<d)
 }
 const pistas=[[205,736,.435,37,20,71.9],[230,781,.4,36,19,68.4],[227,883,.338,32,21,64.7],[261.6,955.2,.302,22.4,14.4,59.45]]
 const clamp=x=>Math.min(1,Math.max(0,x))
 function altura(x,z,y){
  // Suavizar las terrazas de un metro del MDT sin perder la pendiente de las calles.
  const blend=clamp(Math.min((x-65)/9,(320-x)/10,(z-695)/12,(1025-z)/10))
  if(blend>0)y+=.18*blend*(baseHeight(x+3,z)+baseHeight(x-3,z)+baseHeight(x,z-3)+baseHeight(x,z+3)-4*y)
  if(z>787&&z<896&&x>250){
   const lane=263.78+(z-787.84)*.272
   const f=clamp(Math.min((z-787)/9,(896-z)/10,(13-Math.abs(x-lane))/6))
   y+=(67.42-(z-787)*.091-y)*f
  }
  if(z>922&&x>214){
   const u=(x-261.6)*.955-(z-955.2)*.298,v=(x-261.6)*.298+(z-955.2)*.955
   const f=clamp(Math.max((Math.abs(u)-25)/10,(Math.abs(v)-20)/8))
   y=y*f+(59.45-.038*u-.022*v)*(1-f)
  }
  for(const [u,v,a,w,d,h] of pistas){
   if(Math.abs(x-u)>33||Math.abs(z-v)>26)continue
   const c=Math.cos(a),s=Math.sin(a),X=x-u,Z=z-v
   const f=clamp((Math.max(Math.abs(X*c-Z*s)-w/2,Math.abs(X*s+Z*c)-d/2)-.5)/4)
   if(f<1)return h+(y-h)*f*f*(3-2*f)
  }
  if(x<90&&z<801&&z>777){
   const u=(x-80)*.928-(z-789)*.372,v=(x-80)*.372+(z-789)*.928
   const f=clamp(Math.max((Math.abs(u)-3.4)/2,(Math.abs(v)-2.5)/5))
   return y+(73.96-1.76*clamp((v+2.2)/4.4)-y)*(1-f)
  }
  return y
 }
 function suelos(draw,after){
  const fill=(p,col='#ff0000')=>draw(p,1,col,true)
  if(!after){
   fill([[107,765],[221,707],[260,785],[141,835]])
   fill([[144,842],[260,791],[288,892],[214,917],[162,868]])
   fill([[63,779],[93,774],[90,818],[67,814]])
   fill([[74,780],[105,770],[121,815],[148,857],[196,904],[219,922],[150,942],[108,872],[74,815]])
   fill([[156,935],[287,900],[315,978],[266,1017],[228,1000],[173,998]])
   fill([[262,1007],[271,1016],[245,1030],[236,1021]])
   draw([[83,796],[99,834],[132,883],[175,931]],14,'#ff0000',false)
  }else{
   fill([[225,948],[276.6,932.5],[290,967],[238,984]],'#800000')
   draw([[174,968],[231,950.5]],7.4,'#800000',false)
   draw([[83,798],[98,835],[131,883],[156,912],[176,929]],6.5,'#800000',false)
   fill([[72,777],[83,777],[87,794],[77,797]])
   fill([[241,998],[305,979],[265,1015]])
  }
 }
 const pavimento=`
 if(p.x>65.&&p.x<320.&&p.y>700.&&p.y<1020.){
  vec2 q=mat2(.954,.3,-.3,.954)*(p-vec2(261.6,955.2));
  float wear=texture2D(roadC,p/13.).r;
  if(paved>.5){
   vec2 st=q/.335,df=abs(fract(st)-.5);
   float gr=1.-smoothstep(.475,.499,max(df.x,df.y));
   float variation=fract(sin(dot(floor(st),vec2(14.52,11.86)))*4156.);
   albedo=vec3(1.,.945,.849)*(.18+.64*albedo)*(.88+.21*variation+.27*wear)*(.74+.26*gr);
  }else{
   albedo*=vec3(1.09,1.05,1.)*(.92+wear);
   float line=abs(abs(q.y)-10.85);
   if(abs(q.x)<11.4&&line<2.1&&mod(q.x+1.3,2.52)<.09)albedo+=vec3(.21);
   vec2 zebra=mat2(.963,-.27,.27,.963)*(p-vec2(273.,820.));
   if(abs(zebra.y)<2.9&&abs(zebra.x)<2.6){
    float zig=abs(fract(zebra.y*.64)-.5)*2.;
    if(abs(abs(zebra.x)-2.35+zig*.72)<.066)albedo+=vec3(.35,.225,.025);
   }
  }
 }`
 return {ids,sombras,sustituidos,choca,solido,zona,altura,suelos,pavimento,pistas}
})()

function construirHuerta({part,stone,ivy,frond,green,oct}){
 const root=new T.Group(),sectores=new Map(),rand=seeded(191208),pi=Math.PI
 root.name='Huerta Carrasco';scene.add(root)
 const blanco=0xeeeae0,gris=0xb9b9b3,negro=0x25272a,marron=0x593e32,acero=0x73787b
 const pickOne=a=>a[Math.floor(rand()*a.length)]
 const ropa=[0xf1e9d8,0xc0ccd3,0x29354a,0xc85b64,0xead6df,0x394467,0xd1dadc,0x285e63,0xe29d7c]
 const pared=new T.MeshStandardMaterial({roughness:.94})
 pared.onBeforeCompile=s=>{
  s.uniforms.plaster=pbr.grey_plaster_Diffuse
  s.vertexShader='varying vec3 hcPos;varying float hcEdge;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhcPos=(instanceMatrix*vec4(position,1.)).xyz;hcEdge=position.y;')
  s.fragmentShader='uniform sampler2D plaster;varying vec3 hcPos;varying float hcEdge;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 pHC=vec2(hcPos.x+hcPos.z,hcPos.y);
   float sHC=texture2D(plaster,pHC/1.82).r;
   float tHC=texture2D(plaster,pHC*vec2(.13,.077)).g;
   float gHC=texture2D(plaster,pHC*vec2(.95,.11)).r;
   float dirtHC=smoothstep(.422,.512,abs(hcEdge)+.055*(gHC-.5));
   diffuseColor.rgb*=(.34+.84*sHC+.45*tHC)*(1.-dirtHC*(.34-.18*gHC));
  `)
 }
 // Se agrupa por celda y distancia para reservar las piezas pequeñas a la calle.
 function sector(x,z,lod){
  const i=Math.floor(x/36),j=Math.floor(z/36),key=i*10000+j*10+lod
  if(!sectores.has(key)){
   const g=new T.Group(),b=new T.Box3(new V(i*36-14,42,j*36-14),new V(i*36+50,99,j*36+50))
   sectores.set(key,{g,b,lod});root.add(g)
  }
  return sectores.get(key).g
 }
 function marco(x,z,a,y=height(x,z)){
  const c=Math.cos(a),s=Math.sin(a)
  const pt=(u=0,v=0)=>[x+c*u+s*v,z-s*u+c*v]
  const suelo=(u,v)=>height(...pt(u,v))-y
  const add=(color,u,h,v,w,H,d,m=stone,lod=1,g=box,rx=0,rz=0,yaw=0)=>{
   const [X,Z]=pt(u,v)
   part(g,color,X,y+h,Z,w,H,d,a+yaw,rx,rz,sector(X,Z,lod),m)
  }
  add.pt=pt;add.suelo=suelo;add.y=y;add.a=a
  add.solid=(u,v,w,d)=>huerta.solido(...pt(u,v),w,d,a)
  add.pl=(m,u,h,v,w,H,lod=1,tint=0xffffff,rx=0)=>add(tint,u,h,v,w,H,1,m,lod,leafPlane,rx)
  return add
 }
 function tramo(A,B,y){
  const [x,z]=A,[u,v]=B
  const b=marco((x+u)/2,(z+v)/2,Math.atan2(z-v,u-x),y)
  b.L=Math.hypot(u-x,v-z);return b
 }
 function txt(c,t,x,y,size,color,width=500,font='bold'){
  c.fillStyle=color;c.font=font+' '+size+'px Arial';c.textAlign='center';c.fillText(t,x,y,width)
 }
 function noise(c,n,h=128){
  const r=seeded(513)
  for(let i=0;i<n;i++){c.fillStyle=r()<.5?'#00000018':'#ffffff21';c.fillRect(512*r(),h*r(),r()*2,r()*3)}
 }
 const persiana=label('hcPersiana',c=>{
  c.fillStyle='#cccac4';c.fillRect(0,0,512,512)
  for(let j=0;j<512;j+=17){c.fillStyle='#85847f';c.fillRect(0,j,512,3);c.fillStyle='#f8f6ef';c.fillRect(0,j+3,512,2)}
  noise(c,12000,512)
 },true)
 const reja=label('hcReja',c=>{
  c.fillStyle='#292525'
  for(let j=0;j<=512;j+=51)c.fillRect(j,0,8,512)
  for(const y of [5,95,420,500])c.fillRect(0,y,512,9)
 },true)
 const fan=label('hcFan',c=>{
  c.fillStyle='#403f3c';c.beginPath();c.arc(255,255,244,0,7);c.fill()
  c.strokeStyle='#bbb8ae';c.lineWidth=7
  for(let j=12;j<252;j+=15){c.beginPath();c.arc(255,255,j,0,7);c.stroke()}
  c.fillStyle='#a7a7a2';c.fillRect(0,251,512,7);c.fillRect(251,0,7,512)
 },true)
 const vidrio=label('hcVidrio',c=>{
  const g=c.createLinearGradient(0,0,60,512)
  g.addColorStop(0,'#1c2226');g.addColorStop(.24,'#546269');g.addColorStop(.58,'#41494b');g.addColorStop(1,'#202425')
  c.fillStyle=g;c.fillRect(0,0,512,512)
  for(let j=0;j<512;j+=9){c.fillStyle=j%3?'#d8cbb00b':'#0000000e';c.fillRect(j,0,6,512)}
  c.fillStyle='#ddd9ce';c.fillRect(242,0,15,512);c.fillRect(0,0,512,12)
 },true)
 const ladrillo=label('hcBrick',c=>{
  c.fillStyle='#b8a594';c.fillRect(0,0,512,512)
  for(let j=0;j<25;j++)for(let i=-1;i<9;i++){
   c.fillStyle='hsl('+(10+rand()*15)+',39%,'+(40+rand()*22)+'%)';c.fillRect(i*64+(j%2)*32,j*20.5,61,17)
  }
  noise(c,28000,512)
 },true)
 function ventana(b,u,y,v,w=1.09,h=1.19,bars=false){
  b(0x736e64,u,y,v+.033,w+.15,h+.14,.079,stone)
  b(blanco,u,y,v+.078,w+.032,h+.044,.06)
  b.pl(vidrio,u,y,v+.113,w-.06,h-.06,1,pickOne([0xffffff,0x838581,0xcfd4d9]))
  const f=pickOne([0,.09,.16,.44,.78,.97,.99])
  if(f)b.pl(persiana,u,y+(1-f)*(h-.05)/2,v+.126,w-.05,f*(h-.05),1,pickOne([0xffffff,0xeae3d5,0xf4f3ec]))
  b(0xd9d3c7,u,y-h/2-.075,v+.11,w+.22,.084,.23,stone,2)
  if(bars)b.pl(reja,u,y,v+.194,w+.14,h+.12)
 }
 function aire(b,u,y,v){
  b(0xc3bbab,u,y,v+.22,.8,.54,.39,stone,1)
  b.pl(fan,u-.102,y,v+.421,.46,.46,2)
  for(const i of [-1,1])b(acero,u+i*.28,y-.29,v+.23,.05,.058,.47,stone,2)
  b(0xbdb7a5,u+.39,y-.32,v+.06,.05,.72,.05,stone,2)
 }
 function tendedero(b,u,y,v,w){
  b(negro,u,y,v,w,.018,.018,stone,2)
  for(let i=0;i<5;i++){
   const x=u+(i-2)*w*.19,h=.38+rand()*.63,col=pickOne(ropa),W=w*(.12+rand()*.075)
   b(col,x,y-h/2,v,W,h,.043,stone,1,box,(rand()-.5)*.24,(rand()-.5)*.15)
   if(i%2)b(0xe4dace,x,y-h+.075,v+.03,W,.033,.024,stone,2)
   else b(col,x,y-.12,v,W*1.35,.17,.047,stone,2)
   b(0xd1ad71,x+.06,y,v+.03,.02,.08,.026,stone,2)
  }
 }
 function balcon(b,u,y,w){
  const metal=pickOne([0x343434,0x44463f,0x583f35,0x212b27]),r=rand()
  b(0x827b71,u,y+1.39,.039,w,2.76,.085,stone,1)
  ventana(b,u,y+1.15,.1,w*.69,2.27)
  b(0xebe4da,u,y,.53,w+.17,.18,1.14,pared,0)
  for(const k of [-1,1]){
   b(metal,u+k*w/2,y+.61,1.033,.043,1.05,.05)
   b(metal,u+k*w/2,y+1.09,.54,.04,.05,1.02)
   for(let j=1;j<6;j++)b(metal,u+k*w/2,y+.57,j*.17,.023,.99,.029,stone,2)
  }
  for(const h of [.16,1.08])b(metal,u,y+h,1.053,w,.054,.066)
  if(r<.19){
   b.pl(vidrio,u,y+1.48,.969,w,2.65)
   for(const dx of [-.47,-.25,0,.25,.47])b(blanco,u+dx*w,y+1.44,1,.046,2.67,.05)
   b(blanco,u,y+1.12,1,w,.067,.07)
  }else if(r<.36)b(pickOne([0x305846,0x844644,0xbaa798,0x756451]),u,y+.59,.987,w,.91,.06)
  const cage=r>.84
  for(let j=1,n=Math.ceil(w/.133);j<n;j++)b(metal,u+w*(j/n-.5),y+(cage?1.46:.61),1.05,.025,cage?2.75:.91,.026,stone,1)
  if(rand()<.34){
   const col=pickOne([0x206653,0x8c3931,0xc9ae88,0x467c72])
   for(let j=0;j<15;j++){
    const color=(j%2&&r<.61)?0xefe3c9:col,x=u+w*((j+.5)/15-.5)
    b(color,x,y+2.36,.79,w/15+.006,.04,1.56,stone,1,box,.44)
    b(color,x,y+1.93,1.489,w/15+.006,.22,.038)
   }
  }
  if(r>.23&&rand()<.52)tendedero(b,u,y+1.21,1.205,w)
  else if(r>.23)for(let i=0;i<3;i++){
   b(0xa65232,u-.68+.33*i,y+1.18,1,.26,.23,.26,stone,2,pot)
   b(pickOne([0x475a28,0x69823b,0x933b50]),u-.68+.33*i,y+1.38,1,.36,.33,.31,stone,2,sphere)
  }
 }

 const placas=new Map()
 function placa(b,n,x,y,v){
  if(!placas.has(n))placas.set(n,label('hc-'+n,c=>{
   c.fillStyle='#efe8d6';c.fillRect(0,0,512,128);c.strokeStyle='#184375';c.lineWidth=7;c.strokeRect(6,6,500,116)
   txt(c,n,256,86,59,'#17345d',463)
  }))
  b.pl(placas.get(n),x,y,v,1.05,.28)
 }
 const tonos=[0xf1ebdc,0xe3dbc9,0xeeeae3,0xe6d7bb,0xf1eee7]
 const bajos=[0xb69b87,0x9b5146,0xc0ad96,0xab9b9a,0xd3c6b7,0x96948f,0xbe906a,0xb9ada7]
 function antena(b,u,y,v){
  b(acero,u,y+.93,v,.032,2.1,.033)
  for(const h of [1.32,1.86]){
   b(acero,u,y+h,v,1.23,.024,.024)
   for(let j=0;j<7;j++)b(acero,u-.54+j*.16,y+h,v,.017,.024,.51-j*.04,stone,2)
  }
 }
 const desgaste=label('hcDesgaste',c=>{
  const r=seeded(245)
  for(let n=0;n<150;n++){
   const x=r()*512,y=127-110*r()**4,R=r()*11
   for(let j=0;j<68;j++){
    const t=r()*6.28,d=r()**1.5*R
    c.fillStyle=j%3?'#dfdbce93':'#655d4d69'
    c.fillRect(x+Math.cos(t)*d,y+Math.sin(t)*d*2,r()*2.2,r()*4.6)
   }
  }
  for(let j=0;j<160;j++){c.fillStyle='#66544337';c.fillRect(512*r(),0,r()*1.8,r()**3*91)}
 })
 Object.assign(desgaste,{transparent:true,opacity:.25,alphaTest:.03,depthWrite:false})
 const pintadas=Array.from({length:4},(_,j)=>label('hcTiza'+j,c=>{
  const r=seeded(432+j)
  for(let i=0;i<6;i++){
   c.save();c.translate(r()*411,r()*91+22);c.rotate(-.29+r()*.4)
   c.strokeStyle=['#473f32','#54554f','#696956','#497277'][i%4];c.lineWidth=1.5+r()
   c.beginPath();c.moveTo(0,0)
   for(let k=0;k<8;k++)c.bezierCurveTo(k*13+r()*38,40*r()-18,k*13+r()*21,-66*r(),k*13,14*r())
   c.stroke();c.restore()
  }
 }))
 for(const mat of pintadas)Object.assign(mat,{transparent:true,opacity:.72,alphaTest:.05,depthWrite:false})
 const zocalo=label('hcZocalo',c=>{
  c.fillStyle='#c2b097';c.fillRect(0,0,512,128)
  const r=seeded(638)
  for(let j=-1;j<5;j++)for(let i=-1;i<14;i++){
   const x=i*42+(j%2)*21,y=j*34
   c.fillStyle='hsl('+(18+r()*15)+',25%,'+(29+r()*22)+'%)'
   c.beginPath()
   for(let k=0;k<6;k++)c.lineTo(x+(21+r()*2)*Math.cos(k*pi/3),y+(17+r()*3)*Math.sin(k*pi/3))
   c.fill()
  }
  noise(c,11600)
 })
 function portal(b,w,name,back,pass,base){
  const half=w*.5,balW=Math.min(3.12,w*.158)
  const hue=back?0xc0a07e:base
  for(const k of [-1,1]){
   const x=k*(half/2+(pass?.92:0)),W=half-(pass?1.84:0)
   b(hue,x,.51,.01,W,5.15,.053,pared,0)
   b(back?0x967f6a:0x867b70,x,-.32,.06,W,1.75,.063,pared,1)
  }
  for(const k of [-1,1]){
   const x=k*(half*.5+(pass?.92:0)),W=half-(pass?1.84:0)
   b.pl(desgaste,x,1.52,.102,W,3,2)
   if(back)b.pl(pintadas[Math.abs(Math.round(b.y*5+k))%4],x,.99,.113,W*.82,1.12)
   if(base===0x9c463d||base===0xa84f42)b.pl(zocalo,x,.41,.109,W,.86)
   for(let j=0;j<5;j++){
    const L=half/5
    b(0x2a2926,k*(j+.5)*L,2.994-.148*Math.sin(pi*(j+.5)/5),.136,L+.026,.026,.023,stone,2,box,0,-k*.148*pi/half*Math.cos(pi*(j+.5)/5))
   }
  }
  for(const h of [3.06,3.126])b(negro,0,h,.079,w,.035,.038,stone,1)
  b(0xa6a098,half-.16,6.11,.079,.085,12.1,.091,stone,1)
  b(0xc9beaa,half-.53,3.29,.135,.26,.24,.14,stone,2)
  for(let f=0;f<=3;f++){
   const Y=3.1+(f-1)*2.97
   for(const k of [-1,1]){
    for(const j of [.278,.402]){
     const x=k*j*w
     if(!f&&pass&&Math.abs(x)<2.6)continue
     const y=f?Y+.99:b.suelo(x,.34)+1.55
     ventana(b,x,y+(f?.49:0),.036,j>.35?.94:1.16,f?1.22:1.06,f<2||rand()<.25)
     if(f&&rand()<.265)aire(b,x-k*.92,y-.03,.01)
    }
    if(f&&!back)balcon(b,k*(balW+.1)/2,Y,balW)
    if(f&&back){
     const u=k*w*.19
     b(pickOne([0xc3b39f,0xd6c9b8,0xddd8d1]),u,Y+1.49,.55,2.13,2.97,1.16,pared,0)
     if(rand()<.38)b.pl(ladrillo,u,Y+1.48,1.137,2.1,2.91)
     ventana(b,u,Y+1.56,1.15,1.22,1.26,f===1)
     b(0x858480,u,Y, .57,2.2,.135,1.25)
    }
   }
   if(f&&back)ventana(b,0,Y+1.59,0,1.14,1.22)
   if(f&&!back)b(blanco,0,Y+1.39,.51,.13,2.93,1.08,pared,0)
   if(f&&rand()<.56){
    b(0x878479,-half+.57,Y+1,.38,.08,.07,.75,stone,2)
    b(0xd3cbbd,-half+.57,Y+1.22,.64,.65,.1,.65,stone,1,cylinder,1.06)
   }
  }
  if(!pass){
   const h=b.suelo(0,.45)+.16
   b(0x716961,0,h+1.2,.07,2.45,2.42,.15)
   b(0x1f2222,0,h+1.18,.16,2.19,2.35,.052)
   b.pl(vidrio,0,h+1.52,.194,1.84,1.44,2)
   for(let j=-7;j<=7;j++)b(negro,j*.141,h+1.21,.23,.032,2.34,.04,stone,2)
   b(gris,.14,h+1.19,.265,.025,.35,.035,stone,2)
   b(0xcbbfb2,0,h-.09,.35,2.4,.21,.65)
   b(0x94877c,0,h+2.49,.41,2.61,.12,.87)
   if(!back)placa(b,name,1.97,h+2.32,.13)
  }
  if(back){
   const u=half*.62,h=b.suelo(u,1)
   b(hue,u,h+1.27,1.07,3.68,3.3,2.13,pared,0)
   b(negro,u,h+.96,2.16,1.03,1.96,.084)
   for(let j=0;j<23;j++)b(0xb16e52,u-1.9+j*.17,h+3.01,1.09,.185,2.47,.16,stone,1,oct,1.39)
   b.solid(u,1.04,3.68,2.13)
  }
 }
 // Eje de cada crujía, separación de portales y orientación de la fachada principal.
 function fila(A,B,n,d,name,trasera=false,passages=[],palette=[]){
  const axis=tramo(A,B),w=axis.L/n
  for(let j=0;j<n;j++){
   const [x,z]=axis.pt((j+.5-n/2)*w),a=axis.a
   const b=marco(x,z,a),y=b.y,base=palette[j]||pickOne(bajos),pass=passages.includes(j)
   const W=w+.035
   b(pickOne(tonos),0,7.56,0,W,9.07,d,pared,0)
   b(0xdcd6c8,0,12.16,0,W+.32,.31,d+.64,pared,0)
   b(0x99928a,0,12.335,0,w-.16,.058,d-.21,stone,0)
   for(const side of [-1,1]){
    const L=pass?w/2-1.84:w/2,dx=side*(w-L)/2
    b(base,dx,-.57,0,L+.022,7.25,d-.01,pared,0)
    b.solid(dx,0,L,d)
    const f=marco(...b.pt(0,side*d/2),side===1?a:a+pi,y)
    const calle=name==='CALLE APOLO'&&d>10&&side<0?'CALLE NEPTUNO':name==='CALLE URANO'&&d>10&&side<0?'CALLE SATURNO':name
    portal(f,w,calle,side<0&&trasera,pass,base)
    if(side<0&&j===0||side>0&&j===n-1){
     const g=marco(...b.pt(side*w/2,0),a+side*pi/2,y)
     placa(g,name,0,2.76,.08)
     g.pl(desgaste,0,1.04,.037,d,2.1,2)
     if(d<10)g.pl(pintadas[j%4],0,1.01,.041,d*.73,1.12)
     if(base===0x9c463d||base===0xa84f42)g.pl(zocalo,0,.37,.056,d,.86)
     if(d>10)for(let k=1;k<=3;k++)for(const r of [-1,1])ventana(g,r*d*.33,k*2.97+1.52,.02,1.06,1.22,k<2)
    }
    antena(b,side*w*.32,12.35,side*d*.24)
   }
   if(pass){
    for(const k of [-1,1]){
     const paredPaso=marco(...b.pt(k*1.84,0),b.a-k*pi/2,b.y)
     paredPaso.pl(pintadas[j%4],0,1.37,.024,Math.min(d,8),1.32)
     paredPaso.pl(desgaste,0,.83,.021,d,1.65)
    }
    b(0x70695e,0,3.045,0,3.69,.13,d-.04)
    for(const z of [-2,2])b(blanco,0,2.94,z,.7,.08,.23)
   }
   if(d>10){
    b(0xbfb8ab,0,12.95,0,3.72,1.2,3.29,pared,0)
    b(0xe5ddd2,0,13.63,0,4,.17,3.54,stone,0)
    b(0x554f43,0,12.93,1.67,1.14,1.13,.061)
   }
  }
 }
 fila([93.6,782.4],[113.8,829],2,20,'CALLE APOLO',false,[1])
 fila([113.8,829],[142.1,872.6],2,20,'CALLE APOLO',false,[1])
 fila([142.1,872.6],[185,917],3,19.5,'CALLE APOLO',false,[1])
 fila([152.3,932],[76.4,812.1],6,7.5,'CALLE APOLO',true,[2,4])
 fila([172.8,953],[270.5,922.5],5,20.1,'CALLE URANO',false,[2],[0x9c463d,0xc38f82,0xd7c8b3,0x989893,0xc8beac])
 fila([224.7,961.5],[175,977.1],2,8.35,'CALLE URANO',true,[0],[0xacaaa4,0xa84f42])
 fila([226.3,964],[235.5,993.2],2,8,'PLAZA DE VENUS',true,[],[0xc1b8ab,0xb88866])
 fila([302.5,975.7],[240.7,995],3,8.55,'PLAZA DE VENUS',true,[1],[0xad956d,0xc9a271,0xb18a61])
 fila([282.6,907.9],[301.8,970.8],3,8.62,'PLAZA DE VENUS',true,[1],[0xb7b9ba,0xbcd675,0xd1cdc3])

 // Centros escolares
 function colegio(x,z,a,w,d,h,n,col,cubierta=false){
  const b=marco(x,z,a)
  b.solid(0,0,w,d)
  b(col,0,h/2-2,0,w,h+4,d,pared,0)
  b(0xab9981,0,h-.3,0,w+.08,.094,d+.08,stone,0)
  b(0xbab5a8,0,h,0,w+.36,.28,d+.36,pared,0)
  for(let j=0;j<4;j++){
   const L=j%2?d:w,D=(j%2?w:d)/2,angle=a+j*pi/2
   const f=marco(x+D*Math.sin(angle),z+D*Math.cos(angle),angle,b.y)
   const m=Math.max(1,Math.floor(L/4.55)),span=L/m
   for(let k=0;k<m;k++){
    const u=(k+.5-m/2)*span
    f(0xa69883,u-span*.48,h/2, .03,.037,h,.043)
    for(let i=0;i<n;i++){
     if(!i&&k===Math.floor(m/2)&&j%2===0){
      f(negro,u,1.52,.092,2.87,3.04,.22)
      f.pl(vidrio,u,1.36,.213,2.57,2.69)
      f(0xe3ded3,u,3.2,.88,4,.21,1.81)
     }else{
      const Y=h-(i===n-1?2.16:(n-i-1)*3.25+2.16)
      const W=span*.72
      f(0x685749,u,Y,.061,W+.18,1.79,.16)
      f.pl(vidrio,u,Y,.154,W,1.59)
      if(rand()<.43)f.pl(persiana,u,Y,.175,W,1.62)
      f(blanco,u,Y-.91,.19,W+.17,.11,.43)
      for(let p=0;p<18;p++)f(blanco,u+W*(p/17-.5),Y,.214,.036,1.69,.048)
      f(blanco,u,Y,.229,W,.05,.043)
     }
    }
   }
   for(const H of [3.26,6.53,9.78])if(H<h)f(0xa69680,0,H,.05,L,.04,.055)
   if(!cubierta)f(gris,0,h+.25,0,L,.39,.2,stone,0)
  }
  if(cubierta){
   for(const r of [-1,1]){
    b(0xada99f,0,h+.86,r*d*.25,w+.64,.21,d*.51,stone,0,box,r*Math.atan(3.21/d))
    for(let i=-21;i<=21;i++)b(0x8e8d86,w*i/43,h+.985,r*d*.25,.039,.037,d*.51,stone,1,box,r*Math.atan(3.21/d))
   }
   for(let j=-Math.floor(w/9);j<=Math.floor(w/9);j++)b(j%3===0?0xbcc9c8:0xe9e5d7,j*3.93,h+1.66,0,3.47,.5,4.1,stone,0)
  }else{
   b(0x928e85,0,h+.15,0,w-.11,.05,d-.1,stone,0)
   for(let i=0;i<w/9;i++){
    b(0xece7da,i*8-w*.39,h+.52,1,1.46,.75,1.6,stone,0)
    b(0x4f5657,i*8-w*.39,h+.91,1,.77,.1,.77,stone,1,oct)
   }
  }
  return b
 }
 colegio(175.6,794.6,-1.185,43.9,24,10.48,3,0xe6d4ac,true)
 colegio(228.45,756.5,.4,20.18,10.99,4.52,1,0xcebd9c)
 const ies=colegio(209.8,839.9,.384,72.2,16.9,10.69,3,0xc0a580)
 for(const i of [-1,1]){
  ies(0xc3ac88,0,4,i*8,10.58,13.2,10.58,pared,0,cylinder)
  ies(blanco,0,10.67,i*8,10.87,.29,10.87,stone,0,cylinder)
  ies.solid(0,i*9,8.6,6)
  for(let k=-4;k<=4;k++){
   const a=k*.31+(i<0?pi:0)
   const b=marco(...ies.pt(5.26*Math.sin(a),i*8+5.26*Math.cos(a)),ies.a+a,ies.y)
   for(const h of [2.28,5.51,8.73])ventana(b,0,h,0,1.03,1.86)
  }
 }
 colegio(260.36,836.2,.373,17.8,13.21,7.92,2,0xc0a985)
 colegio(180.5,861.2,-1.194,23,9,4.2,1,0xceb894)
 colegio(258,873,.34,15.2,28,6.47,1,0xe0cfa8,true)
 // Malla de simple torsión, montantes, porterías y campos pintados.
 const red=label('hcMalla',c=>{
  c.lineWidth=1.65;c.strokeStyle='#454840'
  for(let j=-512;j<1024;j+=24)for(const d of [-1,1]){
   c.beginPath();c.moveTo(j,0);c.lineTo(j+512*d,512);c.stroke()
  }
 },true)
 function malla(f,L,h,y=0){
  const n=Math.ceil(L/3.5)
  for(let j=0;j<=n;j++){
   const u=L*(j/n-.5)
   f(0x576461,u,y+h/2,0,.074,h+.15,.074,stone,0)
   if(j<n)f.pl(red,u+L/n*.5,y+h/2,0,L/n,h)
   if(j%3===0)f(acero,u+.45,y+h/2,0,.055,h+.092,.053,stone,1,box,0,.23)
  }
  f(acero,0,y+h,0,L,.041,.041)
  f.solid(0,0,L,.099)
 }
 huerta.pistas.forEach(([x,z,a,w,d,y],j)=>{
  const b=marco(x,z,a,y),color=[0x55749a,0xcab994,0x778968,0xc2af8d][j]
  b(color,0,-.55,0,w,1.58,d,pared,0)
  b(color,0,.252,0,w,.04,d,stone,1)
  b(blanco,0,.282,0,.084,.013,d-1.6)
  for(let k=0;k<48;k++){
   const t=k*pi/24
   b(blanco,2.37*Math.sin(t),.283,2.37*Math.cos(t),.319,.013,.081,stone,1,box,0,0,t)
  }
  for(const i of [-1,1]){
   const W=w/2-.83
   b(blanco,0,.283,i*(d/2-.79),w-1.6,.013,.081)
   b(blanco,i*W,.283,0,.085,.015,d-1.6)
   b(blanco,i*(W-3.68),.284,0,.087,.013,8.3)
   for(const k of [-1,1]){
    b(blanco,i*(W-1.84),.284,4.13*k,3.7,.013,.076)
    for(let t=0;t<8;t++)b(t%2?0x185341:blanco,i*W,.411+t*.25,k*1.5,.098,.25,.097)
   }
   b(blanco,i*W,2.31,0,.1,.092,3.11)
   const goal=marco(...b.pt(i*(W+.55),0),a+pi/2,y)
   goal.pl(red,0,1.29,0,3,2)
   for(let side=0;side<2;side++){
    const D=side?w:d,L=side?d:w
    const f=marco(...b.pt(side?i*D/2:0,side?0:i*D/2),a+side*pi/2,y)
    f(0xb6ad97,0,.19,0,L,.71,.18,pared,0)
    malla(f,L,j===3?3.75:4.7,.52)
   }
  }
 })
 function arbol(x,z,h,tipo='copa'){
  const b=marco(x,z,rand()*pi)
  b(0x705038,0,h*.32,0,.34,h*.72,.34,stone,0,oct)
  b.solid(0,0,.34,.34)
  if(tipo==='palma'){
   b(0x694d31,0,h*.81,0,.41,h*.42,.41,stone,0,oct)
   for(let j=0;j<25;j++)b(pickOne([0x3e6125,0x577634,0x7d8c46]),0,h,0,1,1,1,green,0,frond,-1.04+j*.083,0,j*2.4)
   return
  }
  const alto=tipo==='cipres',H=h*(alto?.82:.61),W=h*(alto?.31:.72)
  for(let j=0;j<5;j++){
   const xj=Math.sin(j*2.4)*W*.19,zj=Math.cos(j*2.4)*W*.19,Y=h*.58+rand()*H*.21
   b(alto?0x263e22:0x3c5529,xj,Y,zj,W*.54,H*.7,W*.52,stone,0,sphere)
   for(let k=0;k<5;k++)b(0xf4ffd7,xj+W*.17*Math.cos(k*2.4),Y+.09*H*Math.cos(j+k),zj+W*.17*Math.sin(k*2.4),W*.83,H*.94,1,ivy,1,leafPlane,.6*Math.cos(j+k),.39*rand(),k*1.86+j*.54)
  }
 }
 for(const [x,z] of [[121,769],[138,775],[147,763],[166,750],[177,741],[144,792],[151,812]])arbol(x,z,6+rand()*4,'palma')
 for(const [x,z] of [[127,774],[134,779],[151,765],[161,754],[174,749],[193,764],[201,791],[203,803],[166,810],[158,817],[200,877],[245,903],[276,882],[225,908],[249,946],[274,962],[238,946],[184,921],[170,933]])arbol(x,z,5.1+rand()*2.2)
 for(let i=0;i<17;i++)arbol(151+i*6.37,844-i*2.59,6.2+rand()*3,i%4?'copa':'cipres')
 for(let i=0;i<7;i++)arbol(249+i*4.5,1014-i*2.91,8.4+rand()*2.64,'cipres')

 // Pintura mural sobre paños escalonados.
 const galaxia=(c,t,i)=>{
  c.fillStyle='#17181c';c.fillRect(0,0,512,128)
  const r=seeded(274+i)
  if(i>=4){
   for(let j=0;j<5000;j++){
    const x=r()*512,y=67+32*Math.sin((x+i*300)/156)+(r()+r()+r()-1.5)*47
    c.fillStyle=j%3?'#28599917':'#bde6ff14';c.fillRect(x,y,r()*8,r()*5)
   }
   for(let j=0;j<320;j++){c.fillStyle='#c9dcf9';c.fillRect(r()*512,r()*128,r()*1.7,r()*1.7)}
  }
  const colores=['#c06542','#d68742','#d3b666','#74a781','#8598c9','#adadbf']
  if(t){
   const g=c.createLinearGradient(0,0,496,0);g.addColorStop(0,colores[i]);g.addColorStop(1,colores[i+1])
   txt(c,t,256,86,67,g,481,'900')
  }else{
   c.strokeStyle='#c1c6d6';c.lineWidth=1.6;c.beginPath();c.ellipse(275,65,194,41,-.24,0,pi*2);c.stroke()
  }
  for(let j=0;j<8;j++){
   c.fillStyle='#928f8739';c.fillRect(0,j*16,512,1)
   for(let k=0;k<16;k++)c.fillRect(34*k+j%2*17,j*16,1,16)
  }
  noise(c,14200)
 }
 function arco(c,i){
  c.fillStyle='#183469';c.fillRect(0,0,512,128)
  const colores=['#ff5757','#ff9641','#e7d649','#77c288','#4995cc','#8360a2']
  for(let k=0;k<6;k++){
   c.strokeStyle=colores[k];c.lineWidth=12;c.beginPath()
   for(let j=0;j<=512;j+=2)c.lineTo(j,58+27*Math.sin((j+143*i)/96)+k*11)
   c.stroke()
  }
  for(let k=0;k<36;k++){
   c.fillStyle=colores[(k+i)%6];c.beginPath();c.arc(rand()*512,rand()*41,rand()*5,0,7);c.fill()
  }
  for(const x of [57,296,420]){
   const y=30+rand()*43
   for(let j=0;j<8;j++){c.fillStyle=colores[i%6];c.beginPath();c.arc(x+14*Math.sin(j*pi/4),y+14*Math.cos(j*pi/4),8,0,7);c.fill()}
   c.fillStyle='#fff4c2';c.beginPath();c.arc(x,y,10,0,7);c.fill()
  }
  noise(c,7600)
 }
 const azulejo=label('hcIES',c=>{
  c.fillStyle='#e3d6c1';c.fillRect(0,0,512,128)
  const color='#b95025'
  txt(c,'I. E. S.  J O S É  M A R T Í N',256,29,30,color,477,'normal')
  c.fillStyle=color;c.fillRect(19,34,474,67)
  txt(c,'RECUERDA',256,96,79,'#f1dfca',468,'normal')
  txt(c,'M      O      T      R      I      L',256,124,21,color,444,'normal')
  c.fillStyle='#554b3c58'
  for(let j=0;j<512;j+=24)c.fillRect(j,0,1,128)
  for(let j=0;j<129;j+=22)c.fillRect(0,j,512,1)
  noise(c,8500)
 })
 const cabecera=label('hcArco',c=>{
  c.fillStyle='#0d2b58';c.fillRect(0,0,512,128)
  for(let i=0;i<6;i++){
   c.beginPath();c.arc(64,84,54-i*5,pi,pi*2);c.lineWidth=5;c.strokeStyle=['#ec6160','#ec9e44','#f6d652','#65c577','#57a8d1','#7973c4'][i];c.stroke()
  }
  c.fillStyle='white';c.fillRect(29,79,71,22);c.fillRect(48,63,33,23)
  txt(c,'CENTRO BILINGÜE',310,27,19,'white')
  txt(c,'COLEGIO ARCO IRIS',310,77,38,'white',380)
  txt(c,'EDUCACIÓN INFANTIL   ·   EDUCACIÓN PRIMARIA   ·   EDUCACIÓN SECUNDARIA',310,105,12,'white',378)
 })
 function muro(A,B,H=1.45,F=1.68,color=0xc8b79e,arte=null){
  const t=tramo(A,B),n=arte==='ies'?6:Math.ceil(t.L/6),L=t.L/n
  for(let i=0;i<n;i++){
   const x=(i+.5-n/2)*L,b=marco(...t.pt(x),t.a),h=b.suelo(0,0)
   b(color,0,(H-2.6)/2,0,L+.03,H+2.6,.29,pared,0)
   b(color,0,H,0,L+.059,.155,.38,stone,0)
   b.solid(0,0,L,.32)
   if(arte){
    const ies=arte==='ies',m=label('hc'+arte+i,c=>ies?galaxia(c,['LO IMPORTANTE','ES NO DEJAR','DE','HACERSE','PREGUNTAS',''][i],i):arco(c,i))
    b.pl(m,0,H*.5,.158,L+.011,H-.09)
   }
   if(F){
    for(const j of [.14,F*.68])b(marron,0,H+j,0,L,.053,.041)
    for(let k=0;k<L/.15;k++)b(marron,k*.15-L/2,H+F*.51,0,.027,F,.033,stone,1)
    for(const k of [-.5,0,.5])b(marron,k*L,H+F*.5,0,.065,F+.1,.071,stone,0)
   }
  }
  return t
 }
 function puerta(A,B,esArco=false){
  const t=tramo(A,B),L=t.L
  t(negro,0,2.77,0,L,.14,.23,stone,0)
  for(const s of [-1,1]){
   t(0xd0c3ac,s*L*.5,1.3,0,.46,3.54,.56,pared,0)
   t(esArco?0x13284a:marron,s*L*.25,1.08,-.09,L*.5-.09,esArco?2.16:1.04,.082)
   t(negro,s*.07,1.35,0,.081,2.74,.092)
   t(0xbdb9ad,s*.23,1.19,.084,.057,.42,.055)
   if(esArco)t(blanco,s*.93,1.56,.014,.31,.415,.017)
  }
  for(let k=.22;k<L-.21;k+=.127)t(esArco?0x182b48:marron,k-L/2,1.29,-.13,.036,2.85,.042,stone,1)
  t.solid(0,0,L,.2)
  if(esArco){
   t(0x0c2442,0,3.31,.17,L+.25,1.24,.33,stone,0)
   t.pl(cabecera,0,3.32,.35,L+.22,1.21)
  }
 }
 muro([151.1,744.8],[111,764.9],1.29,1.95,0x203c64,'arco')
 puerta([156.8,741.95],[151.1,744.8],true)
 muro([194,723.4],[156.8,741.95],1.43,1.9,0x28365b,'arco')
 muro([221.3,709.7],[194,723.4],2.41,.63)
 muro([257.9,785.1],[221.3,709.7],2.71,1.2)
 muro([141.4,834.3],[257.9,785.1],1.82,1.59)
 muro([111,764.9],[118.5,782],1.45,1.73,0x25385e,'arco')
 puerta([118.5,782],[121,787.7],true)
 muro([121,787.7],[141.4,834.3],1.29,1.93,0x223859,'arco')
 muro([258.9,794.5],[146,842.1],1.21,1.72)
 muro([146,842.1],[165,870.6],1.75,1.52)
 muro([165,870.6],[208,911.3],1.31,1.78)
 puerta([208,911.3],[214,915.8])
 muro([214,915.8],[288,890.7],1.75,1.27)
 muro([288,890.7],[269.1,820.6],2.41,1.53,0x1d1c1b,'ies')
 const sign=marco(270.26,823.64,1.834)
 sign(0xa59376,0,3.23,0,5.75,1.87,.31,pared,0)
 sign.pl(azulejo,0,3.24,.187,5.47,1.63)
 muro([269.1,820.6],[265.8,821.4],2.4,0,blanco)
 puerta([265.8,821.4],[264.2,815.4])
 muro([264.2,815.4],[267.5,814.5],2.4,0,blanco)
 muro([267.5,814.5],[258.9,794.5],1.9,1.2)
 const bracteas=label('hcFlores',c=>{
  const r=seeded(535)
  for(let i=0;i<1850;i++){
   const a=r()*6.28,d=Math.sqrt(r())*239,x=256+d*Math.cos(a),y=256+d*Math.sin(a)
   c.fillStyle=i<1320?'hsl('+(82+r()*43)+',39%,'+(15+r()*19)+'%)':'hsl('+(315+r()*27)+',61%,'+(32+r()*32)+'%)'
   c.beginPath();c.ellipse(x,y,5+r()*7,4+r()*4,6*r(),0,7);c.fill()
  }
 },true)
 function flores(x,z,a,n){
  const f=marco(x,z,a)
  for(let j=0;j<n;j++){
   const u=(j-n/2)*.81,y=f.suelo(u,0)+3.19+rand()*.65
   f(0x324820,u,y,-.4,1.77,1.84,1.75,stone,0,sphere)
   for(let k=0;k<7;k++){
    const h=y+rand()*1.89-1.09
    f(0xd0ebaa,u,h,.42,2,1.87,1,ivy,1,leafPlane,0,.36*rand(),rand()*2-1)
    f(0xffffff,u+rand()-.5,h,1.1+rand()*.32,.45+rand()*.65,.82,1,bracteas,1,leafPlane,.39*rand(),rand()*2,rand()*2-1)
   }
  }
 }
 flores(265.65,809.9,1.975,15);flores(231,910,.324,24);flores(183,887,-2.36,17)

 // Coches aparcados. Los dos ejes apoyan sobre la pendiente local.
 flores(266.31,814.72,2.85,6)
 const coches=[0x30414d,0x972d32,0xc0c4c6,0xe5e2db,0x353639,0x687274,0xf4f3ea,0x334337,0x748e9c,0x183150]
 function coche(x,z,a,h=.063){
  const b=marco(x,z,a)
  for(const i of [-1.96,0,1.96])for(const j of [-.79,.79])if(huerta.choca(...b.pt(i,j)))return
  const pendiente=Math.atan((b.suelo(1.46,0)-b.suelo(-1.46,0))/2.92)
  const dy=(b.suelo(1.46,0)+b.suelo(-1.46,0))*.5
  const C=Math.cos(pendiente),S=Math.sin(pendiente)
  b.solid(0,0,4.14,1.74)
  huerta.sombras.push([x,z,a])
  vehicleBody((g,c,u,y,v,w,H,d,A=0,m=painted,rx=0,rz=0)=>{
   b(c,u*C-y*S,h+dy+y*C+u*S,v,w,H,d,m,g===autoBase||g===autoTop?0:1,g,rx,rz+pendiente,A)
  },pickOne(coches))
 }
 function aparcar(A,B,n,offset=0,perpendicular=false,skip=[]){
  const b=tramo(A,B)
  for(let i=0;i<n;i++)if(!skip.includes(i)){
   const p=b.pt((i+.5-n/2)*b.L/n,offset+rand()*.21)
   coche(...p,b.a+(perpendicular?pi/2:0)+(rand()<.4?pi:0)+rand()*.04)
  }
 }
 aparcar([176,967],[221,953.3],8,-1.7,false,[2,6])
 aparcar([176,967],[221,953.3],8,2,false,[3])
 aparcar([87,808],[98,835],5,2.52,false,[3])
 aparcar([98,835],[131,883],10,-2.61,false,[1,5,8])
 aparcar([131,883],[157,913],7,2.57,false,[1,3])
 aparcar([117,802],[138,838],7,2.87,false,[2,5])
 aparcar([145,853],[160,871],4,-2.86)
 aparcar([167,878],[202,913],8,2.88,false,[1,6])
 aparcar([180,931],[267,905],15,3,false,[2,5,8,11,12])
 aparcar([267,799],[289,884],15,-3.15,false,[2,3,7,8,9,10])
 aparcar([300,918],[310,967],9,2.67,false,[2,5])
 aparcar([106,759],[146,740],8,-2.9,false,[1,5])
 const venus=marco(261.6,955.2,.302)
 for(const i of [-1,1]){
  aparcar(venus.pt(-11.4,i*10.4),venus.pt(11.4,i*10.4),9,0,true,i>0?[2,6]:[3,5,6])
  aparcar(venus.pt(i*14,-7),venus.pt(i*14,7),5,0,true,[2])
 }
 function farola(x,z,h=5.1,doble=false){
  const b=marco(x,z,.3)
  b(0x656462,0,.4,0,.164,.8,.164,stone,1,oct)
  b(0x94948c,0,h*.5,0,.103,h,.103,stone,0,oct)
  b.solid(0,0,.14,.14)
  if(doble)b(acero,0,h,0,1.65,.085,.081)
  for(const k of doble?[-1,1]:[0]){
   b(0x484b4a,k*.73,h+.094,.09,.38,.15,.57,stone,0,box,-.32)
   b(0xeee9cf,k*.73,h+.02,.128,.33,.06,.47,stone,1,box,-.32)
  }
 }
 for(const p of [[132,755],[168,740],[215,712],[125,824],[155,866],[211,914],[276,845],[268,815],[291,883],[213,952],[184,988],[195,981],[270,997],[284,989],[247.6,950,7.3,true],[275,960,7.3,true]])farola(...p)
 function bolardos(A,B,n){
  const b=tramo(A,B)
  for(let j=0;j<=n;j++){
   const u=b.L*(j/n-.5),h=b.suelo(u,0)
   b(blanco,u,h+.38,0,.21,.56,.21)
   b(0xe4aa38,u,h+.65,0,.22,.084,.22)
   b.solid(u,0,.18,.18)
  }
 }
 bolardos([179.3,926.6],[193.8,922],7);bolardos([158,934.6],[165,932],4);bolardos([178.6,982],[182,996],8)
 const P=label('hcP',c=>{c.fillStyle='#134386';c.fillRect(0,0,512,512);txt(c,'P',256,438,497,'white')},true)
 for(const [x,z,a] of [[189,959,.3],[116,869,1.01],[175,892,2.37],[244,975,-2.84],[255,940,.29]]){
  const b=marco(x,z,a)
  b(acero,0,1.27,0,.066,2.56,.066,stone,1,oct);b.pl(P,0,2.51,.059,.57,.57)
 }
 function contenedor(x,z,c){
  const b=marco(x,z,.38)
  b(c,0,.71,0,1.5,1.23,1.14,stone,1)
  b(c,0,1.27,0,1.51,.71,1.15,stone,1,sphere)
  b(negro,0,1.18,.586,.8,.24,.051);b(blanco,0,.73,.583,.55,.31,.045)
  b.solid(0,0,1.47,1.1)
 }
 contenedor(77,799,0x286181);contenedor(212,918,0xc69e23);contenedor(213.9,917.4,0x686865);contenedor(287,892.8,0x3d7755)
 const esc=marco(80,789,-.381,72.2)
 for(let j=0;j<11;j++)esc(0xbcb6aa,0,1.69-j*.16,-2+j*.4,5.91,.73,.41,pared,0)
 for(const u of [-2.84,0,2.84]){
  for(let j=0;j<=5;j++)esc(negro,u,2.45-j*.35,-2.1+j*.84,.064,1.06,.062)
  for(const y of [2.12,1.7])esc(negro,u,y,0,.066,.059,5.4,stone,1,box,.394)
  esc.solid(u,0,.065,4.62)
 }
 for(const i of [-1,1]){
  for(let j=0;j<4;j++)esc(0xdacdb9,i*3.67,.02+j*.45,1.95-j*1.14,1.38,.99,1.21,pared,0)
  esc(0x9d6559,i*4.62,.86,0,.49,3.54,5.91,pared,0)
  esc.solid(i*3.85,0,1.6,4.48)
 }

 // Salida peatonal por el extremo sur de Centauro y pequeños hitos de calle
 function baranda(A,B){
  const b=tramo(A,B),n=Math.ceil(b.L/1.82),l=b.L/n
  for(let j=0;j<=n;j++){
   const u=l*(j-n/2),y=b.suelo(u,0)
   b(marron,u,y+.71,0,.056,1.08,.056)
   if(j===n)continue
   const dy=b.suelo(u+l,0)-y
   for(const H of [.69,1.22])b(marron,u+l/2,y+dy/2+H,0,Math.hypot(l,dy)+.042,.045,.045,stone,1,box,0,Math.atan2(dy,l))
   b(0xbbac91,u+l/2,y+dy/2+.24,0,l,.42,.23,pared,1,box,0,Math.atan2(dy,l))
  }
  b.solid(0,0,b.L,.13)
 }
 baranda([269,1007],[244,1023]);baranda([270.5,1009.5],[245.5,1025.5])
 baranda([293.6,973],[298.6,971.5])
 const kiosco=marco(162.6,927.6,2.24)
 kiosco.solid(0,0,3.8,2.34)
 kiosco(0xe4d2b9,0,1.13,0,3.8,3.04,2.34,pared,0)
 kiosco(0x443832,0,1.58,1.19,3.36,1.42,.09)
 kiosco(0x8e372e,0,.69,1.35,3.8,.21,.56)
 kiosco(0xb73625,0,2.56,0,4,.21,2.81)
 kiosco.pl(label('hcKiosco',c=>{
  c.fillStyle='#b5291a';c.fillRect(0,0,512,128);txt(c,'Kiosco Cataleya',256,86,57,'#fff5d4',468,'italic bold')
 }),0,2.58,1.43,3.91,.56)
 for(let j=0;j<14;j++)kiosco(pickOne(ropa),-1.42+j*.219,1.01,1.26,.152,.27,.12)
 const parasol=marco(166.4,928.5,.44)
 parasol(blanco,0,1.42,0,.063,2.83,.061,stone,1,oct)
 parasol(0xc94030,0,2.62,0,3,.54,3,stone,1,cone)
 parasol.solid(0,0,.11,.11)
 const caseta=marco(286.6,892.8,.32)
 caseta(blanco,0,1.21,0,3.26,2.88,1.85,pared,0)
 caseta(0x902d2e,0,.51,0,3.28,1.01,1.87)
 caseta.pl(persiana,0,1.7,.96,2.71,1.32)
 caseta(0x247975,0,2.7,.43,3.77,.16,3.14,stone,0,box,.08)
 caseta.solid(0,0,3.29,1.88)
 const balsa=marco(256.7,1000.9,.295)
 for(let i=0;i<35;i++)for(let j=0;j<8;j++){
  const u=(i-17)*.41,v=(j-4)*.41
  balsa(pickOne([0x937861,0x89715c,0x806950,0x90725b]),u,balsa.suelo(u,v)+.137,v,.44,.144,.44,stone,1)
 }
 for(const [x,z,a] of [[114,858,-1],[177,929,.28],[195,960,.304],[237,949,.3],[281,838,1.83]]){
  const b=marco(x,z,a)
  b(0x484746,0,.062,0,.62,.034,.62,stone,2,cylinder)
  for(let j=-4;j<=4;j++)b(acero,0,.083,j*.056,.55-Math.abs(j)*.04,.012,.014,stone,2)
 }

 for(const [id,x,z,u,v,h] of [
  ['P',118,864,101,848,.267],['B',194,766,176,791,.166],['D',219,864,208,840,.157],['K',169.7,924.7,162.6,927.6,.035],['F',200,815,174,827,.17],['E',84.9,799.1,81,788,.13],['N',193,928,218,908,.095],
  ['I',150.3,736.8,154,743.5,.1],['M',280.5,846,274,839,.072],['Z',276.3,819.1,269,821.4,.164],
  ['V',237.2,953.5,264,948,.142],['C',275.1,996.8,271.6,985.35,.156],['U',218,954,177,967,.14],['T',175,988,185,968,.21]
 ])$('hc'+id)?.addEventListener('click',()=>{enter(x,z,Math.atan2(x-u,z-v));pitch=h})
 $('hcA')?.addEventListener('click',()=>{pick.close();choose(false);foot(false);view(188,857,348);cam.position.set(306,369,1062);ctrl.update()})
 return (p,frustum)=>{
  root.visible=Math.hypot(p.x-190,p.z-857)<5300
  if(!root.visible)return
  for(const {g,b,lod} of sectores.values()){
   const d=b.distanceToPoint(p)
   g.visible=(lod===0||d<(lod===1?145:48))&&(d<38||frustum.intersectsBox(b))
  }
 }
}
