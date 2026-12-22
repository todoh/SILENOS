function crearLitoral(){
 const costa=litoralDatos.filter(([k,p])=>k==='coastline'&&p[0][0]!==p.at(-1)[0])
   .sort((a,b)=>a[1][0][0]-b[1][0][0]).flatMap(([,p])=>p)
 const tipos={beach:2,park:3,pitch:4,fairway:5,tee:6,green:7,bunker:8,water:9,water_hazard:9,swimming_pool:10,path:11,pier:12,breakwater:13}
 function mapa(x,z,escala){
  const canvas=document.createElement('canvas')
  canvas.width=4096
  canvas.height=2048
  const ctx=canvas.getContext('2d')
  ctx.scale(escala,escala)
  ctx.translate(-x,-z)
  function dibujar(p,id,ancho=0){
   ctx.beginPath()
   for(const [a,b] of p)ctx.lineTo(a,b)
   ctx.fillStyle=ctx.strokeStyle='rgb('+id*16+',0,0)'
   if(ancho){ctx.lineWidth=ancho;ctx.stroke()}
   else ctx.fill()
  }
  for(const [k,p] of litoralDatos)if(tipos[k]&&tipos[k]<11)dibujar(p,tipos[k])
  for(const [k,w,,p,area,acera] of roads){
   if(!p.length||p[0][1]<1700)continue
   if(k===1&&acera)dibujar(p,11,w+2*acera)
   dibujar(p,k===2?11:14,area?0:w)
  }
  dibujar([...costa,[15000,11000],[-4700,11000]],1)
  for(const [k,p] of litoralDatos)if(tipos[k]>=11)dibujar(p,tipos[k],k==='breakwater'?7:k==='pier'?3:2)
  const pixels=ctx.getImageData(0,0,4096,2048).data
  const bytes=new Uint8Array(4096*2048)
  for(let i=0;i<bytes.length;i++)bytes[i]=pixels[i*4+3]>120?pixels[i*4]:0
  const tex=new T.DataTexture(bytes,4096,2048,r.capabilities.isWebGL2?T.RedFormat:T.LuminanceFormat)
  tex.needsUpdate=true
  return tex
 }
 const lotes=new Map(),obj=new T.Object3D()
 const caja=new T.BoxGeometry(),poste=new T.CylinderGeometry(.5,.5,1,8)
 function pieza(geo,x,y,z,w,h,d,ang,color){
  if(!lotes.has(geo))lotes.set(geo,[])
  obj.position.set(x,y,z)
  obj.rotation.y=ang
  obj.scale.set(w,h,d)
  obj.updateMatrix()
  lotes.get(geo).push([obj.matrix.clone(),new T.Color(color)])
 }
 for(const [k,p] of litoralDatos){
  if(k==='green'){
   const [x,z]=[0,1].map(i=>p.reduce((s,v)=>s+v[i],0)/p.length)
   const y=height(x,z)
   pieza(poste,x,y+1.15,z,.055,2.3,.055,0,0xffffff)
   pieza(caja,x+.29,y+2.1,z,.58,.36,.025,0,0xd53529)
  }
  if(k!=='pier'&&k!=='breakwater')continue
  const dique=k==='breakwater'
  for(let i=1;i<p.length;i++){
   const [a,b]=p[i-1],[u,v]=p[i],l=Math.hypot(u-a,v-b)
   const ang=Math.atan2(b-v,u-a)
   pieza(caja,(a+u)/2,dique?.55:.48,(b+v)/2,l+.2,dique?2:.58,dique?7:2.7,ang,dique?0x948e80:0xc2b59b)
   if(dique)continue
   for(let j=3;j<l;j+=9){
    const x=a+(u-a)*j/l,z=b+(v-b)*j/l
    pieza(poste,x,1,z,.2,1.65,.2,0,0x354956)
    if(l<35||Math.abs(u-a)>l*.45)continue
    for(const lado of [-1,1]){
     const cx=x+lado*6*Math.sin(ang),cz=z+lado*6*Math.cos(ang)
     pieza(caja,cx,.45,cz,2.7,.95,7.6,ang,0xeaece5)
     pieza(caja,cx,1.21,cz,2,.75,3.8,ang,0x597587)
     pieza(poste,cx,4.7,cz,.09,9,.09,0,0xcececd)
    }
   }
  }
 }
 const grupo=new T.Group()
 for(const [geo,lista] of lotes){
  const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.78}),lista.length)
  lista.forEach(([a,c],i)=>{m.setMatrixAt(i,a);m.setColorAt(i,c)})
  m.frustumCulled=false
  grupo.add(m)
 }
 scene.add(grupo)
 return {costaOeste:{value:mapa(-4096,2400,.5)},costaEste:{value:mapa(4096,4000,.5)}}
}
