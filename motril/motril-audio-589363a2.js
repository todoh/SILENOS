(() => {
  const volume=$('gameVolume'), toggle=$('soundToggle'), level=$('soundLevel');
  let context, master, engine, engineFilter, engineGain, intake, intakeGain, road, roadGain, brake, brakeGain, noise, muted=false, ready=false;
  let wasDriving=false, lastGear=0, stepDistance=0, lastImpact=-Infinity;
  function gain(dest,value=0) { const g=context.createGain();g.gain.value=value;g.connect(dest);return g; }
  function filter(dest,type,frequency,q=1) {const f=context.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(dest);return f;}
  function oscillator(dest,type='sine') {const o=context.createOscillator();o.type=type;o.connect(dest);o.start();return o;}
  function noiseLoop(dest) {const n=context.createBufferSource();n.buffer=noise;n.loop=true;n.connect(dest);n.start();return n;}
  function setValue(param,value,tc=.055) {param.setTargetAtTime(value,context.currentTime,tc);}
  function init() {
    if(context)return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    context=new Audio();
    const limiter=context.createDynamicsCompressor();limiter.threshold.value=-16;limiter.ratio.value=5;limiter.attack.value=.008;limiter.release.value=.12;limiter.connect(context.destination);
    master=gain(limiter,0);
    noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
    const data=noise.getChannelData(0);let brown=0;
    for(let i=0;i<data.length;i++){brown=.94*brown+.06*(Math.random()*2-1);data[i]=.6*(Math.random()*2-1)+brown;}
    engineGain=gain(master);engineFilter=filter(engineGain,'lowpass',650,.8);
    const exhaust=filter(engineFilter,'peaking',150,1.3);exhaust.gain.value=5;
    const real=new Float32Array(20),imag=new Float32Array(20);
    for(let h=1;h<real.length;h++){real[h]=(h%2===0?.8:1)*(h===1?1:.5/Math.pow(h,.62));imag[h]=Math.sin(h*1.6)*.18/h;}
    engine=oscillator(exhaust);engine.setPeriodicWave(context.createPeriodicWave(real,imag));
    intakeGain=gain(master);intake=filter(intakeGain,'bandpass',540,1.1);noiseLoop(intake);
    roadGain=gain(master);road=filter(roadGain,'bandpass',250,.75);noiseLoop(road);
    brakeGain=gain(master);brake=filter(brakeGain,'bandpass',1700,3.8);noiseLoop(brake);
  }
  function applyVolume() {
    const value=Number(volume.value)/100;
    level.textContent=`${Math.round(value*100)}%`;
    if(master)setValue(master.gain,muted?0:value*.75,.06);
    $('volume').value=muted?'0':String(Math.round(value*34));
  }
  function unlock(e) {
    if(!walking||flight||e&&!e.isTrusted)return;
    if(ready){if(context?.state==='suspended'&&!document.hidden)context.resume().catch(()=>{});return;}
    try{init();if(!context)return;ready=true;window.motrilGameAudioReady=true;context.resume().catch(()=>{});applyVolume();simulation.audioStart();}catch(error){console.warn('Sonido de Motril:',error);}
  }
  for(const name of ['pointerdown','keydown','touchstart','wheel'])window.addEventListener(name,unlock,{passive:true});
  volume.oninput=applyVolume;
  toggle.onclick=()=>{muted=!muted;toggle.textContent=muted?'Activar sonido':'Silenciar sonido';toggle.setAttribute('aria-pressed',String(muted));applyVolume();};
  document.addEventListener('visibilitychange',()=>{if(!context)return;if(document.hidden)context.suspend().catch(()=>{});else if(ready&&walking&&!flight)context.resume().catch(()=>{});});
  function burst(frequency,duration,amount,q=.65,type='lowpass') {
    const now=context.currentTime,g=gain(master),f=filter(g,type,frequency,q),n=context.createBufferSource();n.buffer=noise;n.connect(f);
    g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(Math.max(.0002,amount),now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
    n.start(now,Math.random()*2);n.stop(now+duration+.01);n.onended=()=>{n.disconnect();f.disconnect();g.disconnect();};
  }
  function thump(frequency,duration,amount) {
    const now=context.currentTime,g=gain(master),osc=context.createOscillator();osc.frequency.setValueAtTime(frequency,now);osc.frequency.exponentialRampToValueAtTime(frequency*.42,now+duration);osc.connect(g);
    g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(amount,now+.009);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.start(now);osc.stop(now+duration+.01);osc.onended=()=>{osc.disconnect();g.disconnect();};
  }
  function update(s,dt) {
    if(!ready||context.state!=='running')return;
    const speed=Math.abs(s.speed||0),rpm=s.rpm||850,load=s.load||0,drive=s.driving;
    if(drive&&!wasDriving){burst(700,.22,.11,.8,'bandpass');thump(85,.24,.055);}
    if(!drive&&wasDriving){burst(240,.23,.055);thump(48,.17,.04);}
    if(drive&&wasDriving&&s.gear!==lastGear&&s.gear>0&&lastGear>0){burst(950,.075,.08,.8,'bandpass');thump(95,.065,.035);}
    // Four-cylinder, four-stroke exhaust has two combustion pulses per revolution.
    setValue(engine.frequency,Math.max(20,rpm/30),.075);
    setValue(engineFilter.frequency,330+rpm*.17+load*680,.11);
    setValue(engineGain.gain,drive?(.075+load*.105+speed*.0018):.0001,drive?.07:.25);
    setValue(intake.frequency,450+rpm*.24,.12);setValue(intakeGain.gain,drive?(.008+load*.063):.0001,.10);
    setValue(road.frequency,180+speed*27,.11);setValue(roadGain.gain,drive?Math.min(.10,speed*.0038):.0001,.15);
    const tire=drive?Math.min(.14,((s.braking?1:0)*speed*.003+Math.abs(s.steer||0)*Math.max(0,speed-9)*.004)):0;
    setValue(brake.frequency,1300+speed*23,.12);setValue(brakeGain.gain,tire,.08);
    if(drive&&s.impact>.7&&context.currentTime-lastImpact>.23){lastImpact=context.currentTime;burst(340,.17,Math.min(.22,s.impact*.024));thump(75,.16,Math.min(.18,s.impact*.014));}
    if(!drive&&s.grounded&&s.footSpeed>.25){stepDistance+=s.footSpeed*dt;if(stepDistance>(s.footSpeed>6?.9:.73)){stepDistance=0;burst(s.footSpeed>6?620:450,.12,s.footSpeed>6?.12:.08);thump(65,.08,.027);}}
    else if(drive)stepDistance=0;
    if(!drive&&s.landed){burst(330,.16,.13);thump(70,.14,.08);}
    wasDriving=drive;lastGear=s.gear;
  }
  applyVolume();
  window.motrilGameAudio={pause(){context?.suspend().catch(()=>{});},update,pedestrianHit(){if(ready&&context.state==='running'){burst(420,.22,.12);thump(78,.16,.09);}},get ready(){return ready;},get state(){return context?.state||'inactive';}};
})();
