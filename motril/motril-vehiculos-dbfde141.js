(() => {
  const cars = new Map(), remoteCars = new Set();
  const colors = [0x1669e5,0x0895ac,0xe09529,0x4168b7,0x277fbd,0x3784a3];
  const materials = new Map();
  let driven = null, jumpHeight = 0, jumpVelocity = 0, lookOffset = 0;
  let footVX = 0, footVZ = 0, lastYaw = 0;
  const clamp = T.MathUtils.clamp;
  const approach = (value,target,amount) => value < target ? Math.min(value+amount,target) : Math.max(value-amount,target);
  function material(color,base) {
    const key = `${color}:${base.id}`;
    if (!materials.has(key)) {
      const mat = base.clone(); mat.color.setHex(color); materials.set(key,mat);
    }
    return materials.get(key);
  }
  function part(parent,g,color,x,y,z,sx,sy,sz,a=0,base=painted,tilt=0,roll=0) {
    const mesh = new T.Mesh(g,material(color,base));
    mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); mesh.rotation.set(tilt,a,roll,'YXZ');
    mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
  }
  const glassMaterial=new T.MeshPhysicalMaterial({color:0x9caeb7,metalness:.1,roughness:.08,transparent:true,opacity:.055,side:T.DoubleSide,depthWrite:false});
  const grainCanvas=document.createElement('canvas');grainCanvas.width=grainCanvas.height=128;
  const grainContext=grainCanvas.getContext('2d'),grainPixels=grainContext.createImageData(128,128);
  for(let i=0;i<grainPixels.data.length;i+=4){const n=214+Math.random()*40;grainPixels.data[i]=grainPixels.data[i+1]=grainPixels.data[i+2]=n;grainPixels.data[i+3]=255;}
  grainContext.putImageData(grainPixels,0,0);const grain=new T.CanvasTexture(grainCanvas);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(3,3);
  const leather=new T.MeshStandardMaterial({roughness:.82,map:grain});
  const satin=new T.MeshStandardMaterial({roughness:.37,metalness:.48});
  const lightMaterial=new T.MeshStandardMaterial({roughness:.28,emissive:0xfff0cc,emissiveIntensity:.3});
  const rearLight=new T.MeshStandardMaterial({roughness:.25,emissive:0xaa170c,emissiveIntensity:.35});
  const wheelGeometry=new T.TorusGeometry(.164,.027,16,40);
  function loft(sections) {
    const positions=[],indices=[];
    for(const [x,w,low,top] of sections){
      const rise=top-low,shoulder=top-Math.min(.10,rise*.23),lower=low+Math.min(.09,rise*.21),edge=top-Math.min(.015,rise*.10);
      const ring=[[-w*.78,low],[-w,lower],[-w,shoulder],[-w*.82,edge],[-w*.43,top],[0,top+.018],[w*.43,top],[w*.82,edge],[w,shoulder],[w,lower],[w*.78,low]];
      for(const [z,y] of ring)positions.push(x,y,z);
    }
    const n=11;
    for(let i=0;i<sections.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=(i+1)*n+j,d=(i+1)*n+(j+1)%n;indices.push(a,b,c,b,d,c);}
    for(let j=1;j<n-1;j++){indices.push(0,j+1,j);const a=(sections.length-1)*n;indices.push(a,a+j,a+j+1);}
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
  }
  const shell=loft([[-2.15,.62,.40,.65],[-2.06,.79,.37,.77],[-1.88,.86,.39,.86],[-1.45,.89,.53,.90],[-1.10,.88,.53,.92],[-.65,.88,.34,.92],[0,.87,.32,.92],[.65,.88,.34,.91],[1.10,.89,.52,.88],[1.42,.89,.53,.84],[1.87,.85,.39,.79],[2.06,.77,.36,.72],[2.16,.62,.40,.61]]);
  const roofShell=loft([[-1.33,.68,.85,.94],[-.96,.68,1.12,1.39],[-.67,.66,1.30,1.48],[-.10,.65,1.33,1.50],[.35,.64,1.29,1.47],[.95,.69,.88,1.00]]);
  function surface(points) {
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();return g;
  }
  const roofCap=loft([[-.81,.50,1.385,1.405],[-.65,.60,1.43,1.48],[-.12,.62,1.44,1.50],[.29,.58,1.42,1.47],[.46,.49,1.38,1.40]]);
  const exteriorGlass=new T.MeshPhysicalMaterial({color:0x263e49,metalness:.18,roughness:.18,clearcoat:1,clearcoatRoughness:.09,side:T.DoubleSide});
  const tireGeometry=new T.TorusGeometry(.252,.087,16,36),rimGeometry=new T.CylinderGeometry(.225,.225,.025,32),hubGeometry=new T.CylinderGeometry(.075,.075,.042,20);
  const paintMaterial=new T.MeshPhysicalMaterial({roughness:.25,metalness:.53,clearcoat:1,clearcoatRoughness:.14,side:T.DoubleSide});
  const trafficTireGeometry=new T.TorusGeometry(.252,.087,8,18),trafficRimGeometry=new T.CylinderGeometry(.225,.225,.025,16);
  function trafficBody(part,color) {
    // Same body proportions for ambient traffic, using the atlas's existing instanced batches.
    part(shell,color,0,0,0,1,1,1,0,enamel);
    part(roofShell,0x263e49,0,0,0,1,1,1,0,enamel);
    part(roofCap,color,0,.041,0,1,1,1,0,enamel);
    for(const side of [-1,1]){
      for(const x of [-1.34,1.33]){
        part(trafficTireGeometry,0x181b1e,x,.34,side*.80,1,1,1,0,painted);
        part(trafficRimGeometry,0xbec5c8,x,.34,side*.90,1,1,1,0,enamel,Math.PI/2);
        for(let i=0;i<5;i++){const angle=i*Math.PI*2/5;part(box,0x424e53,x+Math.cos(angle)*.10,.34+Math.sin(angle)*.10,side*.95,.18,.024,.014,0,painted,0,angle);}
      }
      part(box,0x243139,-.16,1.23,side*.688,.055,.36,.027);
      part(sphere,color,.78,1.12,side*.91,.28,.135,.22,0,enamel);
      part(box,0xfff6d7,2.14,.72,side*.56,.048,.075,.36);
      part(box,0xb4211c,-2.116,.72,side*.56,.055,.08,.42);
    }
    part(box,0x192329,2.157,.59,0,.062,.17,.79);
    part(box,0xe3e5e3,2.20,.49,0,.024,.10,.39);
    part(box,0xe3e5e3,-2.169,.59,0,.035,.09,.38);
  }
  window.motrilTrafficBody=trafficBody;
  function model(color) {
    const root=new T.Group(), body=new T.Group(), wheels=[],resources=[];
    root.add(body);body.rotation.order='YXZ';body.rotation.y=Math.PI/2;
    part(body,shell,color,0,0,0,1,1,1,0,paintMaterial);
    part(body,roofShell,0x263c48,0,0,0,1,1,1,0,exteriorGlass);
    part(body,roofCap,color,0,.041,0,1,1,1,0,paintMaterial);
    part(body,box,0x151719,0,.26,0,3.8,.14,1.42,0,leather);
    for(const x of [-1.34,1.33])for(const side of [-1,1]){
      const steerPivot=new T.Group(),spin=new T.Group();steerPivot.position.set(x,.34,side*.80);steerPivot.add(spin);body.add(steerPivot);wheels.push({steerPivot,spin,x,side});
      part(spin,tireGeometry,0x171b1c,0,0,0,1,1,1,0,leather);
      part(spin,rimGeometry,0x869196,0,0,side*.075,1,1,1,0,satin,Math.PI/2);
      part(spin,rimGeometry,0x303a40,0,0,side*.092,.83,1,.83,0,satin,Math.PI/2);
      for(let i=0;i<10;i++){const a=i*Math.PI/5;const spoke=part(spin,box,0xcbcdd0,Math.cos(a)*.12,Math.sin(a)*.12,side*.11,.17,.025,.023,0,satin);spoke.rotation.z=a;}
      part(spin,hubGeometry,0xc0c7ca,0,0,side*.117,1,1,1,0,satin,Math.PI/2);
      for(let i=0;i<5;i++){const a=i*Math.PI*2/5;part(spin,sphere,0x2a3033,Math.cos(a)*.045,Math.sin(a)*.045,side*.143,.025,.025,.018,0,satin);}
    }
    const frontGlass=surface([[.47,1.425,-.55],[.95,1.035,-.66],[.95,1.035,.66],[.47,1.425,.55]]);
    const rearGlass=surface([[-1.29,.94,-.65],[-.96,1.36,-.56],[-.96,1.36,.56],[-1.29,.94,.65]]);
    body.add(new T.Mesh(frontGlass,exteriorGlass),new T.Mesh(rearGlass,exteriorGlass));resources.push(frontGlass,rearGlass);
    const lamps=[];
    for(const side of [-1,1]){
      const z=side;
      const sideFront=surface([[.42,1.43,.646*z],[.86,1.055,.687*z],[-.13,1.055,.688*z],[-.13,1.45,.656*z]]);
      const sideRear=surface([[-.20,1.45,.657*z],[-.20,1.055,.688*z],[-1.22,1.055,.685*z],[-.93,1.36,.673*z]]);
      body.add(new T.Mesh(sideFront,exteriorGlass),new T.Mesh(sideRear,exteriorGlass));resources.push(sideFront,sideRear);
      part(body,box,0x1d282c,-.16,1.245,.694*z,.062,.395,.035,0,satin);
      part(body,box,0x21292d,-.14,.68,.885*z,.018,.39,.012,0,satin);
      for(const [a,b] of [[[.42,1.43,.646*z],[.86,1.055,.687*z]],[[-.93,1.36,.673*z],[-1.22,1.055,.685*z]]]){const direction=new V(...b).sub(new V(...a));const frame=part(body,box,color,...new V(...a).add(new V(...b)).multiplyScalar(.5).toArray(),.048,direction.length(),.044,0,paintMaterial);frame.quaternion.setFromUnitVectors(new V(0,1,0),direction.normalize());}
      part(body,box,0x21292d,.86,.68,.881*z,.018,.34,.012,0,satin);
      part(body,box,0x333e43,-.14,.46,.88*z,1.73,.062,.027,0,leather);
      part(body,box,color,-.66,.84,.891*z,.19,.035,.035,0,paintMaterial);
      part(body,box,color,.42,.84,.891*z,.19,.035,.035,0,paintMaterial);
      part(body,sphere,color,.78,1.12,.91*z,.28,.135,.22,0,paintMaterial);
      part(body,box,0xa0b0b4,.78,1.115,1.008*z,.20,.076,.02,0,satin);
      part(body,box,0x20272c,2.095,.69,.57*z,.095,.15,.43,0,satin);
      part(body,box,0xf5ebd6,2.148,.724,.57*z,.048,.045,.36,0,lightMaterial);
      part(body,box,0xe5f0f3,2.146,.671,.67*z,.055,.064,.13,0,lightMaterial);
      const lamp=part(body,box,0xff3f29,-2.116,.72,.56*z,.055,.08,.42,0,rearLight);lamp.material=lamp.material.clone();lamps.push(lamp);resources.push(lamp.material);
      part(body,box,0xffcc6b,-2.145,.664,.66*z,.021,.027,.17,0,rearLight);
      part(body,box,0x1a2328,1.98,.43,.63*z,.14,.12,.32,0,satin);
    }
    part(body,box,0x192329,2.157,.59,0,.062,.19,.79,0,satin);
    for(let i=0;i<4;i++)part(body,box,0x626e74,2.195,.524+i*.039,0,.018,.012,.74,0,satin);
    part(body,box,0xe3e5e3,2.201,.49,0,.024,.10,.39,0,satin);
    part(body,box,0xe3e5e3,-2.169,.59,0,.035,.09,.38,0,satin);
    part(body,box,0x182024,-2.12,.43,0,.14,.10,1.3,0,satin);
    part(body,cylinder,0x90999e,-2.11,.34,-.53,.125,.23,.125,0,satin,0,Math.PI/2);
    const marker=part(root,cone,color,0,2.1,0,.32,.27,.32);marker.rotation.z=Math.PI;
    scene.add(root);
    return {root,body,marker,wheels,lamps,resources,spinAngle:0};
  }
  function animateWheels(car,dt,steering=0) {
    car.spinAngle=(car.spinAngle-(car.speed||0)*dt/.33)%(Math.PI*2);
    for(const w of car.wheels){w.spin.rotation.z=car.spinAngle*w.side;w.steerPivot.rotation.y=w.x>0?steering:0;
      const c=Math.cos(car.heading),s=Math.sin(car.heading),x=car.x+c*w.side*.8-s*w.x,z=car.z-s*w.side*.8-c*w.x;
      const target=.34+clamp(floor(x,z)-floor(car.x,car.z),-.13,.13);w.steerPivot.position.y+=(target-w.steerPivot.position.y)*(1-Math.exp(-dt*12));}
    const c=Math.cos(car.heading),s=Math.sin(car.heading),front=floor(car.x-s*1.35,car.z-c*1.35),rear=floor(car.x+s*1.35,car.z+c*1.35);
    const left=floor(car.x-c*.8,car.z+s*.8),right=floor(car.x+c*.8,car.z-s*.8);
    const alpha=1-Math.exp(-dt*7);car.body.rotation.z+=(clamp(Math.atan2(front-rear,2.7),-.2,.2)-car.body.rotation.z)*alpha;
    car.body.rotation.x+=(clamp(Math.atan2(left-right,1.6)+steering*Math.min(.10,Math.abs(car.speed||0)*.006),-.16,.16)-car.body.rotation.x)*alpha;
    for(const lamp of car.lamps)lamp.material.emissiveIntensity=car===driven&&braking?1.8:.35;
  }
  // Full-scale interior, anchored to the car rather than glued to the camera.
  const cockpit=new T.Group(); cockpit.visible=false;scene.add(cockpit);
  const headlightRig=new T.Group();headlightRig.visible=false;scene.add(headlightRig);
  for(const side of [-1,1]){
    const beam=new T.SpotLight(0xffe6bc,1.8,43,.32,.55,1.6);beam.position.set(side*.55,.72,-2.14);
    beam.target.position.set(side*.9,.05,-23);headlightRig.add(beam,beam.target);
  }
  function panel(w,h,depth,radius,color,x,y,z,rotation=0,base=leather) {
    const shape=new T.Shape(),a=w/2,b=h/2,r=Math.min(radius,a,b);
    shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r);shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);shape.lineTo(-a+r,b);shape.quadraticCurveTo(-a,b,-a,b-r);shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);
    const geometry=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.014,bevelThickness:.014,bevelSegments:2,steps:1,curveSegments:8});
    return part(cockpit,geometry,color,x,y,z,1,1,1,0,base,rotation);
  }
  panel(1.62,.24,.31,.10,0x0d1114,0,.91,-.76,-.10);
  panel(1.58,.075,.17,.035,0x171d20,0,1.025,-.67,-.06);
  panel(1.53,.022,.035,.01,0x606a6e,0,.895,-.44,0,satin);
  panel(.44,.07,.025,.018,0x101619,.42,.94,-.422,0,leather);
  for(let i=0;i<4;i++)part(cockpit,box,0x626e71,.42,.917+i*.016,-.382,.37,.006,.008,0,satin);
  panel(.34,.10,.018,.018,0x131a1e,.43,.785,-.423,0,leather);
  panel(.44,.21,.10,.095,0x0b1115,-.37,1.16,-.79,-.09);
  const interiorDisplay=document.createElement('canvas');interiorDisplay.width=512;interiorDisplay.height=200;
  const displayTexture=new T.CanvasTexture(interiorDisplay);displayTexture.encoding=T.sRGBEncoding;
  const display=new T.Mesh(new T.PlaneGeometry(.397,.155),new T.MeshBasicMaterial({map:displayTexture}));display.position.set(-.37,1.16,-.664);display.rotation.x=-.09;cockpit.add(display);
  panel(.30,.23,.09,.028,0x12191e,.20,.975,-.47,-.15);
  const screen=document.createElement('canvas');screen.width=256;screen.height=180;const sx=screen.getContext('2d');sx.fillStyle='#182a31';sx.fillRect(0,0,256,180);sx.strokeStyle='#40545a';sx.lineWidth=7;for(let i=-1;i<6;i++){sx.beginPath();sx.moveTo(i*56,0);sx.lineTo(i*56+80,180);sx.stroke();}sx.strokeStyle='#729586';sx.lineWidth=5;sx.beginPath();sx.moveTo(20,25);sx.lineTo(120,90);sx.lineTo(195,70);sx.stroke();sx.fillStyle='#a7f5d6';sx.beginPath();sx.arc(120,90,9,0,Math.PI*2);sx.fill();sx.font='bold 24px sans-serif';sx.fillStyle='#e2f5ec';sx.fillText('MOTRIL',15,160);
  const displayMap=new T.CanvasTexture(screen);displayMap.encoding=T.sRGBEncoding;const navScreen=new T.Mesh(new T.PlaneGeometry(.263,.165),new T.MeshBasicMaterial({map:displayMap}));navScreen.position.set(.20,.991,-.365);navScreen.rotation.x=-.15;cockpit.add(navScreen);
  for(const x of [-.67,.61]){
    panel(.19,.09,.04,.025,0x0e1518,x,1.0,-.52,0,satin);
    for(let i=0;i<4;i++)part(cockpit,box,0x656e70,x,.972+i*.017,-.465,.14,.006,.009,0,satin);
  }
  panel(.20,.38,.22,.07,0x20272a,.04,.64,-.40,-.22);
  for(const side of [-1,1]){
    // Door cards, windshield frame and narrow A-pillars leave a wide sight line.
    part(cockpit,box,0x1b2227,side*.84,.74,.05,.10,.48,1.15,0,leather);
    part(cockpit,box,0x181d21,side*.81,.984,.15,.12,.064,1.1,0,leather);
    const pillarA=new V(side*.80,1.03,-.89),pillarB=new V(side*.70,1.64,-.30);
    const axis=pillarB.clone().sub(pillarA);const pillar=part(cockpit,box,0x242c31,...pillarA.clone().add(pillarB).multiplyScalar(.5).toArray(),.045,axis.length(),.042,0,leather);pillar.quaternion.setFromUnitVectors(new V(0,1,0),axis.normalize());
    part(cockpit,box,0x182226,side*.86,1.08,-.24,.15,.095,.23,0,satin);
  }
  const windscreen=new T.Mesh(new T.PlaneGeometry(1.47,.72),glassMaterial);windscreen.position.set(0,1.275,-.60);windscreen.rotation.x=.88;cockpit.add(windscreen);
  panel(1.45,.042,.035,.01,0x22292c,0,1.64,-.30,0,leather);
  const hood=part(cockpit,box,0x1669e5,0,.80,-1.45,1.58,.11,1.13,0,enamel,-.035);hood.material=hood.material.clone();
  part(cockpit,box,0x1e2b30,0,.81,-.92,1.58,.035,.08,0,satin);
  const wheelMount=new T.Group();wheelMount.position.set(-.38,.965,-.43);wheelMount.rotation.x=-.34;cockpit.add(wheelMount);
  const wheel=new T.Group();wheelMount.add(wheel);
  const rim=new T.Mesh(wheelGeometry,material(0x151b1e,leather));wheel.add(rim);
  for(const angle of [2.8,-.25,-Math.PI/2]){
    const spoke=part(wheel,box,0x727d80,Math.cos(angle)*.095,Math.sin(angle)*.095,-.005,.13,.033,.026,0,satin);spoke.rotation.z=angle;
  }
  part(wheel,sphere,0x273238,0,0,.013,.148,.115,.049,0,leather);part(wheel,sphere,0xb7c1bd,0,0,.038,.045,.041,.012,0,satin);
  cockpit.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  const gauges=$('speedGauge').getContext('2d'),rpmTrack=$('rpmTrack');
  for(let i=0;i<18;i++){const tick=document.createElement('i');if(i>=14)tick.className='hot';rpmTrack.append(tick);}
  let displayStamp=-1, thirdPerson=false, chasePosition=null, steering=0, throttleLevel=0,lateralSpeed=0,rpm=850,gear=1,shiftTime=0,impact=0,braking=false,footDistance=0,landed=false;
  function drawSpeed(speed) {
    const kph=Math.round(Math.abs(speed)*3.6),g=gauges;g.clearRect(0,0,368,306);g.save();g.translate(184,147);
    const start=Math.PI*.76,end=Math.PI*2.24,range=end-start,radius=126,value=clamp(kph/110,0,1);
    g.lineWidth=13;g.lineCap='round';g.strokeStyle='#ffffff18';g.beginPath();g.arc(0,0,radius,start,end);g.stroke();
    if(value>.001){g.strokeStyle='#a7f5d6';g.beginPath();g.arc(0,0,radius,start,start+range*value);g.stroke();}
    for(let i=0;i<=22;i++){const a=start+range*i/22,major=i%2===0;g.strokeStyle=major?'#d2e0de':'#7b8b8b';g.lineWidth=major?2.1:1.2;g.beginPath();g.moveTo(Math.cos(a)*105,Math.sin(a)*105);g.lineTo(Math.cos(a)*(major?91:98),Math.sin(a)*(major?91:98));g.stroke();if(major&&i%4===0){g.fillStyle='#b8c5c6';g.font='17px ui-monospace,monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(String(i*5),Math.cos(a)*77,Math.sin(a)*77);}}
    const angle=start+range*value;g.strokeStyle='#a7f5d6';g.lineWidth=3.5;g.beginPath();g.moveTo(Math.cos(angle)*83,Math.sin(angle)*83);g.lineTo(Math.cos(angle)*115,Math.sin(angle)*115);g.stroke();
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f0f7f4';g.font='600 88px ui-monospace,monospace';g.fillText(String(kph),0,3);g.font='16px sans-serif';g.fillStyle='#b7c8c8';g.fillText('km/h',0,51);g.restore();
    const ictx=interiorDisplay.getContext('2d');ictx.fillStyle='#101719';ictx.fillRect(0,0,512,200);ictx.strokeStyle='#3f7772';ictx.lineWidth=8;ictx.beginPath();ictx.arc(112,114,83,Math.PI*.78,Math.PI*2.22);ictx.stroke();ictx.strokeStyle='#83edcb';ictx.beginPath();ictx.arc(112,114,83,Math.PI*.78,Math.PI*.78+Math.PI*1.44*Math.max(.001,kph/110));ictx.stroke();ictx.font='bold 55px monospace';ictx.fillStyle='#d5fff2';ictx.textAlign='center';ictx.fillText(String(kph),112,124);ictx.font='22px sans-serif';ictx.fillText('km/h',112,155);ictx.font='bold 47px monospace';ictx.fillText(gear===-1?'R':String(gear),365,85);ictx.font='25px monospace';ictx.fillText(Math.round(rpm)+' RPM',365,132);displayTexture.needsUpdate=true;
  }
  function updateDash() {
    const stamp=Math.round(Math.abs(driven.speed)*3.6)*100+Math.round(rpm/100);
    if(stamp!==displayStamp){drawSpeed(driven.speed);displayStamp=stamp;}
    $('gearNumber').textContent=gear<0?'R':gear===0?'N':String(gear);$('rpmValue').textContent=String(Math.round(rpm/50)*50);
    $('parkFlag').classList.toggle('active',driven.parked);$('brakeFlag').classList.toggle('active',braking);
    const segments=Math.round(clamp((rpm-650)/5900,0,1)*18);[...rpmTrack.children].forEach((tick,i)=>tick.classList.toggle('lit',i<segments));
  }
  function floor(x,z) { return height(x,z); }
  const physics=window.motrilTrafficPhysics;
  let respawnRemaining=0,protectionRemaining=0,hitOrigin=null,safeFoot=null,pendingImpact=0;
  function pointClear(x,z,traffic=true) {
    return physics.pointClear(x,z)&&(!traffic||!simulation.collision(x,z));
  }
  function collisionBodies() {return [...cars.values(),...[...remoteCars].filter(car=>car.root.visible)];}
  function otherCarAt(x,z,except,padding=.12) {return physics.carAt(x,z,except,padding);}
  function carClear(car,x,z,heading,traffic=true) {
    return physics.staticClear(x,z,heading)&&!physics.contact(car,x,z,heading,traffic?.035:0,false);
  }
  function resetLife() {respawnRemaining=0;protectionRemaining=0;hitOrigin=null;safeFoot=null;$('respawnOverlay').hidden=true;document.body.classList.remove('respawning');}
  function hitPlayer() {
    if(driven||respawnRemaining>0||protectionRemaining>0||!walking)return false;
    hitOrigin=cam.position.clone();respawnRemaining=.90;resetMotion();keys.clear();drag=null;
    $('respawnOverlay').hidden=false;document.body.classList.add('respawning');window.motrilGameAudio?.pedestrianHit();
    return true;
  }
  function checkPlayerHit(body) {
    if(!driven&&walking&&jumpHeight<1.55&&Math.abs(cam.position.y-height(body.x,body.z))<4&&physics.contains(body,cam.position.x,cam.position.z,.23))hitPlayer();
  }
  function safePosition(x,z) {
    return physics.pointClear(x,z)&&!physics.carAt(x,z,null,1.15)&&!simulation.collision(x,z);
  }
  function findRespawn(origin) {
    let fallback=null;
    for(let distance=3.5;distance<=30;distance+=1.75)for(let i=0;i<24;i++){
      const a=i*Math.PI/12,x=origin.x+Math.cos(a)*distance,z=origin.z+Math.sin(a)*distance;
      if(!safePosition(x,z)||Math.abs(height(x,z)-height(origin.x,origin.z))>4)continue;
      const point=new V(x,height(x,z)+1.7,z);
      if(codeAt(x,z)>=200)return point;
      if(!fallback)fallback=point;
    }
    if(safeFoot&&safePosition(safeFoot.x,safeFoot.z))return safeFoot.clone();
    return fallback;
  }
  function finishRespawn(p) {
    const origin=hitOrigin||p;let point=findRespawn(origin);
    if(!point){enter(502,1272,-1.38);point=findRespawn(cam.position);}
    if(point)p.copy(point);
    resetMotion();keys.clear();respawnRemaining=0;protectionRemaining=3;hitOrigin=null;
    $('respawnOverlay').hidden=true;document.body.classList.remove('respawning');
  }
  function velocityOf(car) {const c=Math.cos(car.heading),s=Math.sin(car.heading);return {vx:-s*car.speed+c*lateralSpeed,vz:-c*car.speed-s*lateralSpeed};}
  function setVelocity(car,vx,vz) {const c=Math.cos(car.heading),s=Math.sin(car.heading);car.speed=clamp(-vx*s-vz*c,-7.8,27.8);lateralSpeed=clamp(vx*c-vz*s,-5,5);}
  function receiveImpact(car,hit,strength) {
    if(car!==driven)return;
    if(car.contactCooldown>0)return;
    const {vx,vz}=velocityOf(car),response=physics.response(vx,vz,hit);
    const recoil=Math.min(2.4,Math.max(.7,strength*.19));
    setVelocity(car,response.vx+hit.nx*recoil,response.vz+hit.nz*recoil);
    physics.separate(car,hit,car.heading,.24);car.contactCooldown=.38;car.contactNormal=hit;car.contactHold=1.1;
    pendingImpact=Math.max(pendingImpact,strength);
  }
  function placeCar(id,p,mobile=false) {
    const existing=cars.get(id);
    if(existing&&(!mobile||Math.hypot(existing.x-p.x,existing.z-p.z)<45))return;
    if(mobile&&nearest())return;
    const candidates=[];
    for(const [kind,width,,line,area] of roadIndex.query(p.x,p.z,70)) {
      if(area||kind===2||width<3.6)continue;
      for(let j=1;j<line.length;j++) {
        const [ax,az]=line[j-1],[bx,bz]=line[j], dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
        if(len<5)continue;
        const ux=dx/len,uz=dz/len,near=clamp((p.x-ax)*ux+(p.z-az)*uz,2.5,len-2.5);
        for(const offset of [0,5,-5,10,-10,20,-20,30,-30]) {
          const d=near+offset; if(d<2.5||d>len-2.5)continue;
          for(const side of [1,-1,0]) {
            const x=ax+ux*d-uz*side*width*.24,z=az+uz*d+ux*side*width*.24;
            const distance=Math.hypot(x-p.x,z-p.z); if(distance<7||distance>68)continue;
            candidates.push({x,z,heading:Math.atan2(-ux,-uz),score:distance+(side===0?8:0)});
          }
        }
      }
    }
    // The regional relief sometimes lacks road geometry (for example Salobreña).
    for(let distance=10;distance<=42;distance+=4)for(let i=0;i<16;i++) {
      const heading=i*Math.PI/8,x=p.x+Math.sin(heading)*distance,z=p.z+Math.cos(heading)*distance;
      candidates.push({x,z,heading,score:distance+90});
    }
    candidates.sort((a,b)=>a.score-b.score);
    const spot=candidates.find(c=>carClear(null,c.x,c.z,c.heading,false)&&[2.2,-2.2].some(side=>pointClear(c.x+Math.cos(c.heading)*side,c.z-Math.sin(c.heading)*side,false)));
    if(!spot)return false;
    if(existing){
      Object.assign(existing,spot,{speed:0,parked:true,used:false});
      renderCar(existing);return true;
    }
    const visual=model(colors[id%colors.length]);
    const car={id,...spot,...visual,speed:0,parked:true,used:false};
    car.root.userData.drivable=id; cars.set(id,car); renderCar(car); return true;
  }
  function renderCar(car) {
    car.root.position.set(car.x,floor(car.x,car.z),car.z); car.root.rotation.y=car.heading;
    car.root.visible=car!==driven||thirdPerson; car.marker.visible=car!==driven&&!car.used;
  }
  function nearest() {
    let candidate=null, distance=4.8;
    for(const car of cars.values()) {
      const d=Math.hypot(car.x-cam.position.x,car.z-cam.position.z);
      if(d<distance&&Math.abs(cam.position.y-floor(car.x,car.z))<3.5) {candidate=car;distance=d;}
    }
    return candidate;
  }
  function park() {
    if(!driven)return;
    driven.speed=0; driven.parked=true; const previous=driven; driven=null;
    thirdPerson=false; chasePosition=null; renderCar(previous); cockpit.visible=false; headlightRig.visible=false; lookOffset=0; steering=throttleLevel=lateralSpeed=0; rpm=850;gear=1;shiftTime=0;cam.fov=65; cam.updateProjectionMatrix();
  }
  function resetMotion() { jumpHeight=jumpVelocity=footVX=footVZ=0; }
  function toggle() {
    if(!walking||respawnRemaining>0)return;
    if(driven) {
      if(Math.abs(driven.speed)>1.2) { $('vehicleStatus').textContent='Detén el coche antes de salir'; return; }
      const car=driven,c=Math.cos(car.heading),s=Math.sin(car.heading);
      let exit=null;
      for(const [side,end] of [[-1.6,0],[1.6,0],[-2.2,0],[2.2,0],[0,2.9],[0,-2.9]]) {
        const x=car.x+c*side+s*end,z=car.z-s*side+c*end;
        if(pointClear(x,z)&&!otherCarAt(x,z,null,.25)&&Math.abs(floor(x,z)-floor(car.x,car.z))<1.5) {exit={x,z};break;}
      }
      if(!exit) { $('vehicleStatus').textContent='No hay espacio para salir. Mueve el coche.'; return; }
      park(); resetMotion(); yaw=car.heading; pitch=0; cam.position.set(exit.x,floor(exit.x,exit.z)+1.7,exit.z);protectionRemaining=1.5; return;
    }
    const car=nearest();
    if(!car)return;
    if(jumpHeight>.08)return;
    resetMotion(); driven=car; car.used=true; car.parked=false; car.speed=0;car.contactCooldown=0;car.contactNormal=null;car.contactHold=0;thirdPerson=false;chasePosition=null;steering=throttleLevel=lateralSpeed=0;rpm=850;gear=1;shiftTime=0;displayStamp=-1;hood.material.color.setHex(colors[car.id%colors.length]);
    lookOffset=0; yaw=lastYaw=car.heading; pitch=0; cam.fov=76; cam.updateProjectionMatrix();
    cam.position.set(car.x,floor(car.x,car.z)+1.33,car.z); cockpit.visible=true; renderCar(car);
  }
  function jumpOrBrake() {
    if(!driven&&respawnRemaining<=0&&jumpHeight===0)jumpVelocity=6.1;
  }
  function parkingBrake() {
    if(!driven)return;
    driven.parked=!driven.parked;
  }
  function viewChange() {
    if(!driven)return;
    thirdPerson=!thirdPerson;chasePosition=null;lookOffset=0;pitch=0;lastYaw=yaw=driven.heading;
    cam.fov=thirdPerson?69:76;cam.updateProjectionMatrix();renderCar(driven);cockpit.visible=!thirdPerson;
    $('cameraToggle').textContent=thirdPerson?'V · Exterior':'V · Cabina';
  }
  function drive(p,dt) {
    const car=driven, input=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const steerInput=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),speed=Math.abs(car.speed);
    // Smooth steering at low speeds, progressively reduce maximum lock at speed.
    const steerTarget=steerInput*(.64/(1+speed*.048));
    steering=approach(steering,steerTarget,dt*(steerInput?3.1:4.7));
    const opposite=input!==0&&car.speed*input<-.28;
    braking=keys.has('Space')||car.parked||opposite;
    const desired=braking?0:input;
    throttleLevel=approach(throttleLevel,desired,dt*(desired===0?5.0:3.2));
    const forwardLimit=27.8,reverseLimit=7.8;
    const ratios=[0,5.0,9.3,14.4,20.2,27.8];
    if(car.speed<-.25||desired<0&&speed<.28)gear=-1;
    else if(gear<1)gear=1;
    shiftTime=Math.max(0,shiftTime-dt);
    if(gear>0&&shiftTime===0){
      if(gear<5&&speed>ratios[gear]*(.83+.10*Math.max(0,throttleLevel))){gear++;shiftTime=.14;}
      else if(gear>1&&speed<ratios[gear-1]*.70){gear--;shiftTime=.10;}
    }
    const ratio=gear<0?reverseLimit:ratios[gear],motorRpm=850+5200*speed/ratio;
    const targetRpm=clamp(motorRpm+Math.abs(throttleLevel)*350,850,6500);
    rpm+= (targetRpm-rpm)*(1-Math.exp(-dt*(shiftTime?16:6)));
    const grade=(floor(car.x-Math.sin(car.heading)*1.6,car.z-Math.cos(car.heading)*1.6)-floor(car.x+Math.sin(car.heading)*1.6,car.z+Math.cos(car.heading)*1.6))/3.2;
    const drag=.65+speed*.045+speed*speed*.0021;
    const power=(gear<0?5.9:[0,8.2,6.7,5.4,4.35,3.8][gear])*(shiftTime?.47:1);
    if(braking)car.speed=approach(car.speed,0,dt*(car.parked?15:keys.has('Space')?13.5:9.6));
    else {
      if(Math.abs(throttleLevel)>.03)car.speed+=dt*(throttleLevel*power-clamp(grade,-.6,.6)*3.2);
      if(speed>.015)car.speed=approach(car.speed,0,dt*drag);
      car.speed=clamp(car.speed,-reverseLimit,forwardLimit);
    }
    if(car.parked&&Math.abs(car.speed)<.10)car.speed=0;
    // Bicycle steering model gives coherent forward/reverse turning.
    const lateralForce=Math.tan(steering)*car.speed*car.speed/2.63;
    const slipTarget=clamp(-lateralForce*.036,-2.0,2.0)*Math.min(1,speed/5);
    lateralSpeed+=(slipTarget-lateralSpeed)*(1-Math.exp(-dt*(braking?12:5.5)));
    if(speed<.15)lateralSpeed=0;
    const turn=-Math.tan(steering)*car.speed/2.63/(1+Math.abs(lateralForce)*.017);
    car.contactCooldown=Math.max(0,(car.contactCooldown||0)-dt);
    car.contactHold=Math.max(0,(car.contactHold||0)-dt);
    if(car.contactHold&&car.contactNormal){
      const v=velocityOf(car),n=car.contactNormal,dot=v.vx*n.nx+v.vz*n.nz;
      if(dot<0){const speed=Math.hypot(v.vx,v.vz);if(speed>.02&&physics.canMove(car,car.x+v.vx/speed*.75,car.z+v.vz/speed*.75,car.heading)){car.contactHold=0;}
        else setVelocity(car,v.vx-dot*n.nx,v.vz-dot*n.nz);}
    }
    const steps=Math.max(1,Math.ceil(Math.hypot(car.speed,lateralSpeed)*dt/.19)),step=dt/steps;
    impact=pendingImpact;pendingImpact=0;
    for(let i=0;i<steps;i++) {
      const heading=physics.angle(car.heading+turn*step),vx=-Math.sin(heading)*car.speed+Math.cos(heading)*lateralSpeed,vz=-Math.cos(heading)*car.speed-Math.sin(heading)*lateralSpeed;
      const x=car.x+vx*step,z=car.z+vz*step,hit=physics.contact(car,x,z,heading);
      if(hit){
        const result=physics.response(vx,vz,hit);
        if(!car.contactCooldown){impact=Math.max(impact,result.strength);physics.notifyOther(hit.other,hit,result.strength);car.contactCooldown=.38;car.contactHold=1.1;car.contactNormal=hit;}
        setVelocity(car,result.vx,result.vz);physics.separate(car,hit,car.heading,.18);break;
      }
      if(!physics.staticClear(x,z,heading)) {
        // Keep the part of the movement parallel to a wall when there is room.
        const straightX=car.x-Math.sin(car.heading)*car.speed*step,straightZ=car.z-Math.cos(car.heading)*car.speed*step;
        if(turn&&physics.canMove(car,straightX,straightZ,car.heading)){car.x=straightX;car.z=straightZ;car.speed*=.85;lateralSpeed*=.4;continue;}
        const slideX=physics.canMove(car,x,car.z,car.heading),slideZ=physics.canMove(car,car.x,z,car.heading);
        if(slideX&&Math.abs(vx)>.12){car.x=x;setVelocity(car,vx*.78,0);}
        else if(slideZ&&Math.abs(vz)>.12){car.z=z;setVelocity(car,0,vz*.78);}
        else {
          const strength=Math.hypot(vx,vz),nx=strength? -vx/strength:0,nz=strength? -vz/strength:0;
          if(!car.contactCooldown){impact=Math.max(impact,strength);car.contactCooldown=.32;car.contactHold=.8;car.contactNormal={nx,nz};}
          const rebound=Math.min(1.7,strength*.18);setVelocity(car,nx*rebound,nz*rebound);
          const bx=car.x+nx*.13,bz=car.z+nz*.13;if(physics.canMove(car,bx,bz,car.heading)){car.x=bx;car.z=bz;}
        }
        break;
      }
      car.x=x;car.z=z;car.heading=heading;physics.hitPedestrians(car);
    }
    lookOffset=clamp(lookOffset,-1.30,1.30);yaw=car.heading+lookOffset;
    pitch=clamp(pitch,-.62,.50);wheel.rotation.z=-steering*2.7;
    p.set(car.x,floor(car.x,car.z)+1.33,car.z);
    renderCar(car);animateWheels(car,dt,-steering);
    cockpit.position.copy(car.root.position);cockpit.rotation.y=car.heading;cockpit.visible=!thirdPerson;
    headlightRig.position.copy(car.root.position);headlightRig.rotation.y=car.heading;headlightRig.visible=cycle.daylight.value<.42;
  }
  function renderView(dt) {
    if(!driven)return;
    const original=cam.position.clone(),quaternion=cam.quaternion.clone(),car=driven;
    const center=car.root.position,angle=car.heading, c=Math.cos(angle),s=Math.sin(angle);
    if(thirdPerson){
      const heading=angle+lookOffset*.7,distance=5.1,dx=Math.sin(heading),dz=Math.cos(heading);
      let desired=new V(center.x+dx*distance,center.y+2.35,center.z+dz*distance);
      for(let d=.8;d<distance;d+=.3){const x=center.x+dx*d,z=center.z+dz*d;if(blocked(x,z)||floor(x,z)>center.y+1.6){desired=new V(center.x+dx*Math.max(.7,d-.4),Math.max(center.y+1.65,floor(x,z)+.9),center.z+dz*Math.max(.7,d-.4));break;}}
      if(!chasePosition||chasePosition.distanceTo(desired)>7)chasePosition=desired.clone();else chasePosition.lerp(desired,1-Math.exp(-dt*8));
      cam.position.copy(chasePosition);cam.lookAt(center.x-s*.8,center.y+1.03,center.z-c*.8);
    }else{
      // Driver sits on the left, above the dashboard, facing the real windshield.
      cam.position.set(center.x-c*.36+s*.245,center.y+1.36,center.z+s*.36+c*.245);
      cam.rotation.set(pitch,yaw,0,'YXZ');
    }
    cam.updateMatrixWorld(true);
    return ()=>{cam.position.copy(original);cam.quaternion.copy(quaternion);cam.updateMatrixWorld(true);};
  }
  function walkFast(p,dt) {
    if(respawnRemaining>0){respawnRemaining-=dt;if(respawnRemaining<=0)finishRespawn(p);footDistance=0;return;}
    const oldX=p.x,oldZ=p.z;landed=false;
    if(physics.carAt(p.x,p.z,null,.19)&&hitPlayer())return;
    if(safePosition(p.x,p.z)&&codeAt(p.x,p.z)>=200)safeFoot=p.clone();
    const speed=keys.has('ShiftLeft')?9.5:4.2;
    const a=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),b=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const norm=a&&b?Math.SQRT1_2:1,acceleration=jumpHeight>0?16:42;
    footVX=approach(footVX,(b*Math.cos(yaw)-a*Math.sin(yaw))*norm*speed,acceleration*dt);
    footVZ=approach(footVZ,-(a*Math.cos(yaw)+b*Math.sin(yaw))*norm*speed,acceleration*dt);
    const steps=Math.max(1,Math.ceil(Math.hypot(footVX,footVZ)*dt/.18));
    for(let i=0;i<steps;i++) {
      const x=p.x+footVX*dt/steps,z=p.z+footVZ*dt/steps;
      if(physics.carAt(x,p.z,null,.21)){if(hitPlayer())return;}else move(p,footVX*dt/steps,0);
      if(physics.carAt(p.x,z,null,.21)){if(hitPlayer())return;}else move(p,0,footVZ*dt/steps);
    }
    if(jumpVelocity!==0||jumpHeight>0) {
      jumpHeight+=jumpVelocity*dt; jumpVelocity-=17*dt;
      if(jumpHeight<=0){landed=jumpVelocity< -2;jumpHeight=0;jumpVelocity=0;}
    }
    clampPoint(p); p.y+=1.7+jumpHeight;footDistance=dt>0?Math.hypot(p.x-oldX,p.z-oldZ)/dt:0;
  }
  function motion(p,dt) {
    protectionRemaining=Math.max(0,protectionRemaining-dt);
    if(driven) {
      // Account for pointer drag as well as pointer lock, without steering the car.
      lookOffset+=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
      drive(p,dt);
    } else walkFast(p,dt);
    lastYaw=yaw;
    window.motrilGameAudio?.update({driving:!!driven,speed:driven?.speed||0,rpm,gear,load:Math.abs(throttleLevel),steer:steering,braking,impact,footSpeed:footDistance,grounded:jumpHeight===0,landed},dt);
  }
  let lastHud='';
  function frame() {
    if(!walking)return;
    const mode=$('gameMode'), action=$('vehicleAction'), status=$('vehicleStatus');
    const car=driven||nearest();
    mode.textContent=driven?'MOTRIL / CONDUCCIÓN':'MOTRIL / A PIE';
    document.body.classList.toggle('driving',!!driven);$('dashCluster').hidden=!driven;
    if(driven)updateDash();
    action.disabled=!car||respawnRemaining>0; action.textContent=driven?'E · Salir':'E · Entrar';
    let guide='Coche no disponible en esta zona';
    if(!car) {
      let closest=null,distance=Infinity;
      for(const candidate of cars.values()) {
        const d=Math.hypot(candidate.x-cam.position.x,candidate.z-cam.position.z);
        if(d<distance){closest=candidate;distance=d;}
      }
      if(closest) {
        const angle=Math.atan2(-(closest.x-cam.position.x),-(closest.z-cam.position.z))-yaw;
        const arrows=['↑','↖','←','↙','↓','↘','→','↗'];
        const sector=(Math.round(angle/(Math.PI/4))%8+8)%8;
        guide=`${arrows[sector]} Coche a ${Math.round(distance)} m`;
      }
    }
    const text=respawnRemaining>0?'Reapareciendo':protectionRemaining>0?`Protección · ${Math.ceil(protectionRemaining)} s`:driven?driven.parked?'Freno de estacionamiento':'En conducción':car?'Coche disponible':guide;
    if(text!==lastHud){status.textContent=text;lastHud=text;}
    if($('gameHelp').dataset.mode!==String(!!driven)){
      $('gameHelp').dataset.mode=String(!!driven);
      const hints=driven?[['W/S','Acelerar/frenar'],['A/D','Girar'],['Espacio','Freno'],['P','Estacionar'],['V','Cámara'],['Esc','Cursor'],['Rueda ↑↓','Mapa']]:[['WASD','Mover'],['Mayús','Correr'],['Espacio','Saltar'],['Ratón','Mirar'],['Esc','Cursor'],['Rueda ↑↓','Mapa']];
      $('gameHelp').replaceChildren(...hints.map(([key,label])=>{const span=document.createElement('span'),kbd=document.createElement('kbd');kbd.textContent=key;span.append(kbd,document.createTextNode(label));return span;}));
    }
  }
  function snapshot() {
    return [driven?.id??-1,[...cars.values()].filter(c=>c.used).map(c=>[c.id,c.x,c.root.position.y,c.z,c.heading,c.speed,Number(c.parked)]),Number(respawnRemaining<=0)];
  }
  function removeRemoteModel(car){scene.remove(car.root);remoteCars.delete(car);for(const resource of car.resources)resource.dispose();}
  function remoteFleet() {
    const fleet=new Map();
    return {
      update(states) {
        for(const state of states) {
          const [id,x,y,z,heading,speed,parked]=state;
          let car=fleet.get(id);
          if(!car) {car={id,...model(colors[id%colors.length]),x,z,heading}; car.marker.visible=false; fleet.set(id,car); remoteCars.add(car); car.root.position.set(x,y,z);car.root.rotation.y=heading;}
          car.x=x;car.z=z;car.heading=heading;car.speed=speed;car.target=[x,y,z,heading];car.root.visible=true;
        }
        for(const [id,car] of fleet)if(!states.some(s=>s[0]===id)){removeRemoteModel(car);fleet.delete(id);}
      },
      frame(dt,visible) {
        for(const car of fleet.values()) {
          car.root.visible=visible;
          if(!visible)continue;
          const [x,y,z,heading]=car.target, target=new V(x,y,z);
          if(car.root.position.distanceTo(target)>20)car.root.position.copy(target);else car.root.position.lerp(target,1-Math.exp(-14*dt));
          const diff=heading-car.root.rotation.y;car.root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-14*dt));animateWheels(car,dt);
        }
      },
      close(){for(const car of fleet.values())removeRemoteModel(car);fleet.clear();}
    };
  }
  window.motrilVehicles={placeCar,park,resetMotion,resetLife,collisionBodies,receiveImpact,checkPlayerHit,toggle,jumpOrBrake,parkingBrake,viewChange,motion,frame,snapshot,remoteFleet,get telemetry(){return {speed:driven?.speed||0,rpm,gear,steering,lateralSpeed,braking,impact,thirdPerson,respawnRemaining,protectionRemaining};},get driving(){return !!driven;}};
  window.motrilGameMotion=motion;
  window.motrilGameRender=renderView;
})();
