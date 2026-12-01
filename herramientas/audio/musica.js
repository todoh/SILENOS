"use strict";

const oscKinds=["Senoidal","Cuadrada","Triangular","Diente de sierra"];
const oscNative={Senoidal:"sine",Cuadrada:"square",Triangular:"triangle","Diente de sierra":"sawtooth"};
function beep(audio,at,freq,gain,length,type="sine"){
  const tone=audio.createOscillator(),volume=audio.createGain();
  tone.type=type;tone.frequency.value=freq;
  volume.gain.setValueAtTime(.0001,at);
  volume.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),at+.008);
  volume.gain.exponentialRampToValueAtTime(.0001,at+length);
  tone.connect(volume);volume.connect(audio.destination);tone.start(at);tone.stop(at+length+.018);
  tone.onended=()=>{tone.disconnect();volume.disconnect();};
  return tone;
}
AU.metronomo={
  help:"Ajusta los pulsos por minuto y el compás. Cambia las subdivisiones para oír cómo se reparte cada pulso.",
  heading:"Pulso",
  fields:[slide("bpm","Tempo (BPM)",100,30,300),numeric("beats","Pulsos por compás",4,1,12),choice("sub","Subdivisiones",["1","2","3","4"]),tick("accent","Acentuar primer pulso",true),slide("gain","Volumen (%)",35,0,100)],
  mount(ctx,add){
    const {state,values:v,stage,say}=ctx,display=el("div","—","au-meter");
    stage.append(display);
    const paintTimers=new Set(),voices=new Set();
    let next=0,beat=0;
    const stop=()=>{
      clearInterval(state.timer);state.timer=null;
      for(const timer of paintTimers)clearTimeout(timer);paintTimers.clear();
      for(const voice of voices){try{voice.stop();}catch{/* Ya terminó. */}}voices.clear();
      toggle.textContent="Iniciar metrónomo";display.textContent="—";say("Metrónomo detenido.");
    };
    const toggle=add("Iniciar metrónomo",async()=>{
      if(state.timer){stop();return;}
      const a=audioContext();await a.resume();
      if(state.closed||state.timer)return;
      beat=0;next=a.currentTime+.05;
      function queue(){
        const sub=Number(v.sub),beats=Math.round(v.beats),interval=60/v.bpm/sub;
        if(next<a.currentTime-.1)next=a.currentTime+.02;
        while(next<a.currentTime+.12){
          const index=beat%(beats*sub),strong=index===0&&v.accent,onbeat=index%sub===0,at=next;
          if(v.gain){
            const voice=beep(a,at,strong?1250:onbeat?850:550,v.gain/100*(strong?.27:onbeat?.18:.09),.052);
            voices.add(voice);voice.addEventListener("ended",()=>voices.delete(voice),{once:true});
          }
          const timer=setTimeout(()=>{
            paintTimers.delete(timer);display.textContent=`${Math.floor(index/sub)+1} / ${beats}`;
          },Math.max(0,1000*(at-a.currentTime)));
          paintTimers.add(timer);beat++;next+=interval;
        }
      }
      state.timer=setInterval(queue,25);queue();toggle.textContent="Detener metrónomo";say("Metrónomo en marcha.");
    },true);
    state.stop=stop;
  },
  suspend({state}){state.stop?.();},
  close({state}){state.closed=true;state.stop?.();}
};
AU.bpm={
  help:"Pulsa al ritmo de la música o usa la barra espaciadora. El cálculo se actualiza con tus últimas pulsaciones.",
  heading:"Tempo detectado",
  fields:[],
  mount({state,stage,say},add){
    const display=el("div","— BPM","au-meter");
    stage.append(display);state.taps=[];
    const reset=()=>{state.taps=[];display.textContent="— BPM";say("Pulsa para marcar un ritmo nuevo.");};
    function tap(){
      const now=performance.now(),t=state.taps;
      if(t.length&&now-t.at(-1)<120)return;
      if(t.length&&now-t.at(-1)>3000)t.length=0;
      t.push(now);if(t.length>9)t.shift();
      if(t.length<2){display.textContent="— BPM";say("Marca otro pulso.");return;}
      const intervals=t.slice(1).map((x,i)=>x-t[i]).sort((a,b)=>a-b);
      const n=intervals.length,m=n%2?intervals[(n-1)/2]:(intervals[n/2-1]+intervals[n/2])/2;
      display.textContent=(60000/m).toFixed(1)+" BPM";say(n===1?"1 intervalo medido.":n+" intervalos medidos.");
    }
    add("Marcar pulso",tap,true);add("Reiniciar",reset);
    state.key=e=>{
      if(e.code==="Space"&&!e.repeat&&!e.target.closest("input,select,textarea,button,a,summary,[contenteditable]")){e.preventDefault();tap();}
    };
    addEventListener("keydown",state.key);reset();
  },
  close({state}){removeEventListener("keydown",state.key);}
};
AU.tonos={
  help:"Selecciona la forma de onda, la frecuencia y la duración. El nivel por defecto es moderado.",
  fields:[choice("kind","Forma de onda",oscKinds),numeric("hz","Frecuencia (Hz)",440,20,18000,1),numeric("seconds","Duración (segundos)",2,.05,60,.05),slide("gain","Nivel (%)",22,0,100)],
  render(_,v){
    const a=buffer(1,44100*v.seconds,44100),d=a.getChannelData(0),step=2*Math.PI*v.hz/a.sampleRate;
    for(let i=0;i<d.length;i++)d[i]=oscTone(v.kind,i*step)*v.gain/100*edgeFade(i,d.length,220,220);
    return {audio:a,message:`${v.hz} Hz · ${v.kind} · ${time(a.duration)}.`};
  }
};
AU.teclado={
  help:"Toca las teclas en pantalla o usa A, W, S, E, D, F, T, G, Y, H, U y J. Cambia de octava en los ajustes.",
  heading:"Teclado",
  fields:[numeric("octave","Octava",4,1,7),choice("kind","Timbre",oscKinds),slide("gain","Nivel (%)",25,0,100)],
  mount(ctx){
    const {state,stage,values}=ctx,keys=el("div",null,"au-keys"),pressed=new Map(),bindings=["a","w","s","e","d","f","t","g","y","h","u","j"];
    stage.append(keys);
    async function press(i,key){
      if(pressed.has(key)||state.closed)return;
      const item={};pressed.set(key,item);const a=audioContext();
      await a.resume();
      if(!pressed.has(key)||pressed.get(key)!==item||state.closed)return;
      const now=a.currentTime,osc=a.createOscillator(),amp=a.createGain();
      osc.type=oscNative[values.kind];osc.frequency.value=midiHz((Math.round(values.octave)+1)*12+i);
      amp.gain.setValueAtTime(0,now);amp.gain.linearRampToValueAtTime(values.gain/100*.17,now+.012);
      osc.connect(amp);amp.connect(a.destination);osc.start();
      Object.assign(item,{osc,amp,i});keys.children[i].setAttribute("aria-pressed","true");
    }
    const start=(i,key)=>press(i,key).catch(e=>{release(key);ctx.say(e.message,true);});
    function release(key){
      const item=pressed.get(key);pressed.delete(key);
      if(!item?.osc)return;
      const {osc,amp,i}=item,now=audioContext().currentTime;
      amp.gain.cancelAndHoldAtTime(now);amp.gain.linearRampToValueAtTime(0,now+.045);osc.stop(now+.055);
      osc.onended=()=>{osc.disconnect();amp.disconnect();};
      keys.children[i].setAttribute("aria-pressed",String([...pressed.values()].some(o=>o.i===i)));
    }
    NOTES.forEach((name,i)=>{
      const key=el("button",name+" · "+bindings[i].toUpperCase());
      key.type="button";key.setAttribute("aria-pressed","false");key.setAttribute("aria-label",name+" ("+bindings[i].toUpperCase()+")");
      if(name.includes("♯"))key.dataset.sharp="";
      key.onpointerdown=e=>{if(e.button!==0)return;key.setPointerCapture(e.pointerId);start(i,"pointer-"+e.pointerId);};
      key.onpointerup=key.onpointercancel=e=>release("pointer-"+e.pointerId);
      key.onclick=e=>{if(e.detail===0){const id=Symbol();start(i,id);setTimeout(()=>release(id),220);}};
      keys.append(key);
    });
    function down(e){
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest("input,select,textarea,[contenteditable]"))return;
      const k=e.key.toLowerCase(),i=bindings.indexOf(k);if(i>=0){e.preventDefault();start(i,k);}
    }
    const up=e=>release(e.key.toLowerCase()),blur=()=>{for(const key of pressed.keys())release(key);};
    addEventListener("keydown",down);addEventListener("keyup",up);addEventListener("blur",blur);
    state.releaseKeys=blur;
    state.stop=()=>{state.closed=true;blur();removeEventListener("keydown",down);removeEventListener("keyup",up);removeEventListener("blur",blur);};
  },
  suspend({state}){state.releaseKeys?.();},
  close({state}){state.stop?.();}
};
function prng(seed=937621){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1;};
}
AU.ruido={
  help:"Elige un tipo de ruido y ajusta su nivel. Los fundidos ayudan a suavizar el comienzo y el final.",
  fields:[choice("kind","Tipo de ruido",["Blanco","Rosa","Marrón"]),numeric("seconds","Duración (segundos)",8,.1,120,.1),slide("gain","Pico de salida (%)",24,0,100),numeric("fade","Fundidos (segundos por lado)",.2,0,10,.05),numeric("seed","Semilla",42,1,999999)],
  render(_,v){
    const audio=buffer(1,v.seconds*44100,44100),d=audio.getChannelData(0),random=prng(Math.round(v.seed)),fade=Math.min(d.length/2,v.fade*44100);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,brown=0,peak=0;
    for(let i=0;i<d.length;i++){
      const white=random();let value=white;
      if(v.kind==="Rosa"){
        b0=.99886*b0+.0555179*white;b1=.99332*b1+.0750759*white;b2=.969*b2+.153852*white;
        b3=.8665*b3+.3104856*white;b4=.55*b4+.5329522*white;b5=-.7616*b5-.016898*white;
        value=b0+b1+b2+b3+b4+b5+b6+.5362*white;b6=white*.115926;
      }else if(v.kind==="Marrón"){brown=(brown+.02*white)/1.02;value=brown;}
      d[i]=value*edgeFade(i,d.length,fade,fade);peak=Math.max(peak,Math.abs(d[i]));
    }
    if(peak)for(let i=0;i<d.length;i++)d[i]*=v.gain/(100*peak);
    return {audio,message:`Ruido ${v.kind.toLowerCase()} · ${time(audio.duration)}.`};
  }
};
const chords={
  Mayor:[0,4,7],Menor:[0,3,7],Disminuido:[0,3,6],Aumentado:[0,4,8],"Séptima dominante":[0,4,7,10],"Séptima mayor":[0,4,7,11],"Séptima menor":[0,3,7,10],Sus2:[0,2,7],Sus4:[0,5,7]
};
AU.acordes={
  help:"Elige una raíz y un tipo. Cada inversión sube una nota grave una octava. Pulsa reproducir para escuchar el resultado.",
  fields:[choice("root","Nota raíz",NOTES),choice("kind","Tipo de acorde",Object.keys(chords)),numeric("octave","Octava de la raíz",4,2,6),choice("inv","Inversión",["0","1","2","3"]),choice("mode","Interpretación",["Simultáneo","Arpegio"]),choice("voice","Timbre",oscKinds)],
  render(_,v){
    const mid=(Math.round(v.octave)+1)*12+NOTES.indexOf(v.root),notes=chords[v.kind].map(n=>mid+n);
    const inversion=Math.min(Number(v.inv),notes.length-1);
    for(let n=0;n<inversion;n++)notes.push(notes.shift()+12);
    const audio=buffer(1,44100*2,44100),d=audio.getChannelData(0);
    for(const [i,n] of notes.entries()){
      const pos=Math.round((v.mode==="Arpegio"?i*.21:0)*44100);
      const step=2*Math.PI*midiHz(n)/44100,duration=Math.min(d.length-pos,Math.round(1.25*44100));
      for(let j=0;j<duration;j++)d[pos+j]+=oscTone(v.voice,j*step)*.45/notes.length*edgeFade(j,duration,300,11000);
    }
    return {audio,message:notes.map(noteName).join(" · "),info:notes.map(n=>`${noteName(n)} · ${midiHz(n).toFixed(2)} Hz`)};
  }
};
const drumRows=["Bombo","Caja","Charles","Palma"];
const melodyRows=[72,71,69,67,65,64,62,60];
const patternKey=(r,c)=>r+":"+c;
function initialPattern(drums){
  return new Set((drums?[[0,0],[0,8],[1,4],[1,12],[2,0],[2,2],[2,4],[2,6],[2,8],[2,10],[2,12],[2,14]]:[[7,0],[5,4],[3,8],[0,12]]).map(([r,c])=>patternKey(r,c)));
}
function drumHit(row,t,random){
  if(row===0)return Math.sin(2*Math.PI*(51*t+45*(1-Math.exp(-t*29))/29))*Math.exp(-t*15);
  const noise=random();
  if(row===1)return (noise*.7+Math.sin(t*2*Math.PI*185)*.3)*Math.exp(-t*22);
  if(row===2)return noise*(Math.sin(t*2*Math.PI*3433)>.18?1:-1)*Math.exp(-t*72)*.55;
  return noise*Math.exp(-t*26)*(.45+.55*Math.max(0,Math.cos(2*Math.PI*44*t)));
}
function patternTool(drums){
  const labels=drums?drumRows:melodyRows.map(noteName);
  return {
    help:drums?"Pulsa una celda para activar un golpe. Escucha el patrón o descarga el bucle en WAV.":"Pulsa una celda para colocar o quitar una nota. Ajusta el tempo, la octava y el timbre.",
    fields:[slide("bpm","Tempo (BPM)",110,40,250),choice("steps","Pasos",["8","16","32"],"16"),choice("length","Subdivisión",["Semicorcheas","Corcheas"]),slide("gain","Nivel (%)",52,0,100),
      ...(drums?[]:[choice("voice","Timbre",oscKinds),numeric("octave","Cambio de octava",0,-2,2)]),
      cmd("Limpiar patrón",({state})=>state.pattern=new Set()),cmd("Cargar ejemplo",({state})=>state.pattern=initialPattern(drums))],
    render(_,v,{state}){
      state.pattern ||= initialPattern(drums);
      const steps=Number(v.steps),duration=60/v.bpm/(v.length==="Semicorcheas"?4:2),audio=buffer(1,44100*duration*steps,44100);
      const d=audio.getChannelData(0),random=prng();
      for(let row=0;row<labels.length;row++)for(let i=0;i<steps;i++)if(state.pattern.has(patternKey(row,i))){
        const start=Math.round(i*duration*44100),end=Math.min(d.length-start,Math.round(44100*(drums?.35:duration*.9)));
        for(let j=0;j<end;j++){
          const t=j/44100,signal=drums?drumHit(row,t,random):oscTone(v.voice,2*Math.PI*midiHz(melodyRows[row]+12*Math.round(v.octave))*t);
          d[start+j]+=signal*(drums?.67:.38)*edgeFade(j,end,100,Math.min(end/2,760))*v.gain/100;
        }
      }
      return {audio:normalizeClip(audio),message:`${steps} pasos · ${v.bpm} BPM · ${time(audio.duration)}.`,extra(node,{schedule}){
        const scroll=el("div",null,"au-stage"),grid=el("div",null,"au-pattern");
        grid.style.setProperty("--steps",steps);
        grid.append(el("span","Paso"));
        for(let i=0;i<steps;i++)grid.append(el("span",String(i+1)));
        labels.forEach((name,r)=>{
          grid.append(el("span",name));
          for(let i=0;i<steps;i++){
            const key=patternKey(r,i),active=state.pattern.has(key),button=el("button",active?"●":"·");
            button.type="button";button.setAttribute("aria-pressed",String(active));button.setAttribute("aria-label",`${name}, paso ${i+1}`);
            button.onclick=()=>{state.pattern.has(key)?state.pattern.delete(key):state.pattern.add(key);state.focus=key;schedule();};
            button.dataset.step=key;grid.append(button);
          }
        });
        grid.addEventListener("focusin",e=>{if(e.target.dataset.step)state.focus=e.target.dataset.step;});
        scroll.append(grid);node.append(scroll);
        scroll.scrollLeft=state.scroll||0;
        scroll.onscroll=()=>{state.scroll=scroll.scrollLeft;};
        if(state.focus)grid.querySelector(`[data-step="${state.focus}"]`)?.focus({preventScroll:true});
      }};
    }
  };
}
AU["caja-ritmos"]=patternTool(true);
AU.secuenciador=patternTool(false);
