function construirSantaAna(){
 const recinto=new T.Group()
 recinto.name='Hospital Santa Ana'
 scene.add(recinto)
 const lotes=new Map(), caja=new T.BoxGeometry(), cilindro=new T.CylinderGeometry(.5,.5,1,16)
 const matriz=new T.Object3D()
 function textura(tipo){
  const lienzo=document.createElement('canvas')
  lienzo.width=lienzo.height=512
  const ctx=lienzo.getContext('2d')
  ctx.fillStyle=tipo==='vidrio'?'#395065':tipo==='techo'?'#b0a99c':'#f6f5f0'
  ctx.fillRect(0,0,512,512)
  let semilla=243
  function azar(){semilla=semilla*16807%2147483647;return semilla/2147483647}
  for(let i=0;i<32000;i++){
   ctx.fillStyle=azar()<.5?'#0000000c':'#ffffff15'
   ctx.fillRect(azar()*512,azar()*512,2,2)
  }
  if(tipo==='vidrio'){
   const reflejo=ctx.createLinearGradient(0,0,0,512)
   ;['#95b3ca','#647d91','#263645','#485456','#20323b'].forEach((c,i)=>reflejo.addColorStop(i/4,c))
   ctx.fillStyle=reflejo
   ctx.fillRect(0,0,512,512)
   for(let i=0;i<512;i+=8){ctx.fillStyle='#ffffff12';ctx.fillRect(0,i,512,2)}
  }else{
   ctx.fillStyle=tipo==='techo'?'#40382b50':'#756f6419'
   for(let i=0;i<512;i+=128){ctx.fillRect(i,0,1,512);ctx.fillRect(0,i,512,1)}
  }
  const mapa=new T.CanvasTexture(lienzo)
  mapa.encoding=T.sRGBEncoding
  mapa.wrapS=mapa.wrapT=T.RepeatWrapping
  mapa.anisotropy=4
  return mapa
 }
 const blanco=new T.MeshStandardMaterial({map:textura('pared'),roughness:.89,side:T.DoubleSide})
 const cubierta=new T.MeshStandardMaterial({map:textura('techo'),roughness:.85,side:T.DoubleSide})
 const cristal=new T.MeshStandardMaterial({map:textura('vidrio'),roughness:.26,metalness:.18})
 const mate=new T.MeshStandardMaterial({roughness:.79})
 function pieza(x,y,z,w,h,d,angulo,color,material=mate,forma=caja){
  const clave=material.id+'-'+forma.id
  if(!lotes.has(clave))lotes.set(clave,{material,forma,lista:[]})
  matriz.position.set(x,y,z)
  matriz.rotation.set(0,angulo,0)
  matriz.scale.set(w,h,d)
  matriz.updateMatrix()
  lotes.get(clave).lista.push([matriz.matrix.clone(),new T.Color(color)])
 }
 const cotas=[99,99,104,95,101,101,104,112,101,101,112,91,91,91,92,92,95,92,98,90]
 for(let id=25247;id<=25266;id++){
  const [pisos,aros]=casas[id],techo=cotas[id-25247]
  const forma=new T.Shape(aros[0].map(([x,z])=>new T.Vector2(x,-z)))
  forma.holes=aros.slice(1).map(a=>new T.Path(a.map(([x,z])=>new T.Vector2(x,-z))))
  const geo=new T.ExtrudeGeometry(forma,{depth:techo-76,bevelEnabled:false})
  geo.rotateX(-Math.PI/2)
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/6,uv.getY(i)/6)
  const cuerpo=new T.Mesh(geo,[cubierta,blanco])
  cuerpo.position.y=76
  cuerpo.receiveShadow=cuerpo.castShadow=true
  recinto.add(cuerpo)
  for(const aro of aros){
   const signo=Math.sign(T.ShapeUtils.area(aro.map(([x,z])=>new T.Vector2(x,z))))
   for(let j=0;j<aro.length;j++){
    const [x,z]=aro[j],[u,v]=aro[(j+1)%aro.length]
    const largo=Math.hypot(u-x,v-z)
    if(largo<.1)continue
    const a=(u-x)/largo,b=(v-z)/largo,ang=Math.atan2(-b,a)
    function tramo(t,y,s,w,h,d,color,material){
     pieza(x+a*t+b*s*signo,y,z+b*t-a*s*signo,w,h,d,ang,color,material)
    }
    tramo(largo/2,techo+.23,0,largo,.46,.2,0xe4e3df)
    tramo(largo/2,techo+.49,0,largo,.065,.28,0x939597)
    if(largo<2.8)continue
    const modulos=Math.max(1,Math.floor(largo/3.15)),paso=largo/modulos
    for(let k=0;k<modulos;k++){
     const t=(k+.5)*paso
     const suelo=height(x+a*t,z+b*t)
     const cortina=id===25254||id===25256
     const estrecha=largo<8
     const w=cortina?paso-.05:estrecha?.89:Math.min(2.15,paso*.7)
     const h=cortina?3.65:estrecha?2.16:1.55
     for(let f=0;f<pisos;f++){
      const y=techo-2.25-f*3.78
      if(y-h/2<suelo+.15)continue
      tramo(t,y,.04,w+.16,h+.16,.1,0x343b42)
      tramo(t,y,.103,w,h,.032,0xffffff,cristal)
      tramo(t,y,.14,.054,h,.065,0x939b9d)
      tramo(t,y+h*.28,.14,w,.056,.065,0x818b93)
      tramo(t,y-h/2-.055,.16,w+.24,.105,.36,0xdedbd4)
      if(!cortina){
       tramo(t,y+h/2+.065,.12,w+.27,.14,.28,0xf5f3ed)
       if((k+3*f+j)%5===0)tramo(t,y+h*.31,.18,w,.38*h,.045,0xb7b9b5)
      }
     }
    }
   }
  }
 }
 for(const [x,z] of [[510,197],[530,195],[554,197],[567,212],[573,198]]){
  pieza(x,113.25,z,7,2.5,4,-.04,0xd3d2cb)
  pieza(x,114.57,z,7.3,.16,4.3,-.04,0x828580)
  for(let i=-2;i<=2;i++)pieza(x+i,113.3,z+2.15,.78,1.18,.18,-.04,0x48525b)
  for(let i=-1;i<=1;i++)pieza(x+i*2,114.82,z,1.55,.42,1.55,0,0x566268,mate,cilindro)
 }
 const y=height(529,220)
 for(const x of [523,535])for(const z of [219,224])pieza(x,y+1.95,z,.32,4,.32,0,0xabb4b6,mate,cilindro)
 pieza(529,y+4,221,15,.47,7.6,0,0xe8e5de)
 pieza(529,y+3.72,221,14.8,.12,7.4,0,0x364448)
 pieza(529,y+1.8,218.55,10,3.6,.24,0,0xffffff,cristal)
 for(let i=-3;i<=3;i++)pieza(529+i*1.6,y+1.8,218.72,.085,3.6,.1,0,0xbec6c6)
 const cartel=document.createElement('canvas')
 cartel.width=1024
 cartel.height=96
 const ctx=cartel.getContext('2d')
 ctx.fillStyle='#006b54'
 ctx.fillRect(0,0,1024,96)
 ctx.fillStyle='white'
 ctx.font='600 55px Arial'
 ctx.textAlign='center'
 ctx.fillText('Hospital Santa Ana',512,67)
 const rotulo=new T.CanvasTexture(cartel)
 rotulo.encoding=T.sRGBEncoding
 const panel=new T.Mesh(new T.PlaneGeometry(10,.94),new T.MeshBasicMaterial({map:rotulo}))
 panel.position.set(529,y+4,224.85)
 recinto.add(panel)
 for(const {material,forma,lista} of lotes.values()){
  const m=new T.InstancedMesh(forma,material,lista.length)
  lista.forEach(([transform,color],i)=>{m.setMatrixAt(i,transform);m.setColorAt(i,color)})
  m.castShadow=m.receiveShadow=true
  m.frustumCulled=false
  recinto.add(m)
 }
 return recinto
}
