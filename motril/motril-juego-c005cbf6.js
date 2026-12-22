(() => {
  const destinations = [
    ['Ayuntamiento · Plaza de España', () => $('plaza').click()],
    ['Parque de los Pueblos de América', () => $('lago7').click()],
    ['Puerto · Paseo del Puerto', () => enter(164,3610,Math.PI)],
    ['Cerro del Toro · Camino', () => enter(1720,-679,0)],
    ['Salobreña', () => enter(-5350,1450,0)],
    ['Playa Granada', () => enter(-2742,4335,Math.PI)],
    ['Santuario de la Virgen de la Cabeza', () => $('templo7').click()],
    ['Mirador del santuario', () => $('vista7').click()],
    ['Skatepark', () => $('skate7').click()],
    ['Playa de Poniente', () => enter(-629,3694,Math.PI)]
  ];
  destinations.push(['Hospital Santa Ana', () => $('santaPie').click()])
  for (const button of document.querySelectorAll('#hcMenu button:not(#hcA)')) {
    destinations.push(['Huerta Carrasco · ' + button.textContent, () => button.click()]);
  }
  const vehicles = window.motrilVehicles;
  const select = $('teleport');
  destinations.forEach(([name], i) => select.add(new Option(name,i)));
  const current = new Option('Ubicación del mapa', '');
  current.disabled = true;
  select.add(current);
  let destination = null;
  function teleport(index) {
    destination = index;
    vehicles.park(); vehicles.resetMotion();vehicles.resetLife();
    keys.clear(); drag = null; pitch = 0;
    destinations[index][1]();
    if (!walking) {
      $('msg').textContent = 'Destino no transitable. Regresando al Ayuntamiento.';
      destinations[0][1](); select.value = '0'; index=0;
    }
    destination = null;
    if(walking)vehicles.placeCar(index,cam.position);
  }
  select.onchange = () => { teleport(Number(select.value)); select.blur(); };
  if(location.hash==='#juego')window.addEventListener('motril-ready',()=>teleport(0),{once:true});
  $('backMap').onclick=()=>zoom(1.4);
  window.motrilStreetMode = active => {
    if(document.body.classList.contains('game')===active)return;
    document.body.classList.toggle('game',active);
    keys.clear(); drag=null;
    if(active){
      $('photoSlot').append($('district'));
      if(destination===null){
        select.value='';
        vehicles.placeCar(destinations.length,cam.position,true);
      }
    }else{
      $('pos').before($('district'));
      $('soundMenu').open=false;
      if(document.pointerLockElement)document.exitPointerLock();
      vehicles.park();vehicles.resetLife();vehicles.resetMotion();
      document.body.classList.remove('driving');
      window.motrilGameAudio.pause();
      window.motrilOnline?.leave();
    }
  };
  const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space']);
  function action(code) {
    if(code==='KeyE')vehicles.toggle();
    if(code==='KeyP')vehicles.parkingBrake();
    if(code==='KeyV')vehicles.viewChange();
    if(code==='Space')vehicles.jumpOrBrake();
  }
  $('cameraToggle').onclick=()=>{vehicles.viewChange(); $('cameraToggle').blur();};
  $('vehicleAction').onclick=()=>{vehicles.toggle(); $('vehicleAction').blur();};

  document.addEventListener('keydown', e => {
    if(!walking||flight)return;
    if(e.target.closest?.('select,input,textarea,[contenteditable=true]'))return;
    if(e.code==='Space'&&e.target.closest?.('button,a,summary'))return;
    if(movement.has(e.code)||e.code==='KeyE'||e.code==='KeyP'||e.code==='KeyV') {
      e.preventDefault();if(!e.repeat)action(e.code);
      if(movement.has(e.code))keys.add(e.code==='ShiftRight'?'ShiftLeft':e.code);
    }
  },true);
  document.addEventListener('keyup', e=>keys.delete(e.code==='ShiftRight'?'ShiftLeft':e.code),true);
  const canvas = r.domElement; canvas.tabIndex = 0;
  canvas.addEventListener('click', () => {
    if(!walking||flight)return;
    canvas.focus({preventScroll:true});
    if (!matchMedia('(pointer:coarse)').matches && !document.pointerLockElement) {
      try { canvas.requestPointerLock()?.catch(() => {}); } catch {}
    }
  });
  document.addEventListener('pointerlockchange', () => { drag = null; keys.clear(); });
  document.addEventListener('mousemove', e => {
    if (!walking||flight||document.pointerLockElement !== canvas) return;
    yaw -= e.movementX * .0025;
    pitch = T.MathUtils.clamp(pitch-e.movementY*.0025,-1.45,1.45);
    dirty = true;
  });
  document.querySelectorAll('#touchPad button').forEach(button => {
    const key = button.dataset.key;
    button.onpointerdown = e => { e.preventDefault(); button.setPointerCapture(e.pointerId); action(key); keys.add(key); };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = () => keys.delete(key);
  });
  window.motrilGameFrame=(now,dt)=>{if(!walking||flight)return;vehicles.frame();window.motrilOnline?.frame(now,dt);};
})();

