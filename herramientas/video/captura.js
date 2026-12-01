"use strict";

function vCaptureError(e){
  if(e.name==="NotAllowedError")return Error("El navegador no recibió permiso. Vuelve a elegir la fuente y acepta el diálogo.");
  if(e.name==="NotFoundError"||e.name==="OverconstrainedError")return Error("No se encontró una cámara o un micrófono compatible con estos ajustes.");
  if(e.name==="NotReadableError")return Error("El dispositivo está ocupado o el sistema bloqueó el acceso.");
  return e;
}
function vCaptureRelease(ctx){
  const capture=ctx.state.capture;
  if(!capture)return;
  clearInterval(capture.timer);
  capture.closed=true;
  vStop(capture.main);vStop(capture.mic);vStop(capture.mix?.stream);
  if(capture.audio&&capture.audio.state!=="closed")capture.audio.close().catch(()=>{});
  if(ctx.media.srcObject===capture.main)vDisposeMedia(ctx.media);
  if(ctx.state.capture===capture)ctx.state.capture=null;
  ctx.sync();
}
function vCaptureDuration(c){
  return (c.elapsed+(c.rec?.state==="recording"?performance.now()-c.started:0))/1000;
}
async function vListDevices(ctx){
  if(!navigator.mediaDevices?.enumerateDevices)return;
  const list=await navigator.mediaDevices.enumerateDevices();
  for(const [key,kind,title] of [["camera","videoinput","Cámara"],["microphone","audioinput","Micrófono"]]){
    const input=ctx.inputs[key];if(!input)continue;
    const current=ctx.values[key],items=list.filter(d=>d.kind===kind&&d.deviceId);
    input.replaceChildren(new Option("Predeterminado","Predeterminado"));
    items.forEach((d,i)=>input.add(new Option(d.label||title+" "+(i+1),d.deviceId)));
    ctx.set(key,items.some(d=>d.deviceId===current)?current:"Predeterminado");
  }
}
function vCaptureTool(screen){
  async function open(ctx){
    if(ctx.state.capture||ctx.state.opening)return;
    const devices=navigator.mediaDevices,v=ctx.values;
    if(!devices||screen&&!devices.getDisplayMedia||!screen&&!devices.getUserMedia)throw Error(screen?"Abre la herramienta desde HTTPS o localhost en un navegador con captura de pantalla.":"La captura de cámara requiere HTTPS o localhost.");
    const video={width:{ideal:Number(v.width)},height:{ideal:Math.round(Number(v.width)*9/16)},frameRate:{ideal:v.fps}};
    if(!screen&&v.camera!=="Predeterminado")video.deviceId={exact:v.camera};
    const audio=!screen&&v.microphone!=="Predeterminado"?{deviceId:{exact:v.microphone}}:true;
    const transaction={};ctx.state.opening=transaction;ctx.say("Esperando permiso del navegador…");ctx.sync();
    let main,mic,context,mix;
    try{
      main=screen?await devices.getDisplayMedia({video,audio:v.system}):await devices.getUserMedia({video,audio:v.mic?audio:false});
      if(ctx.state.opening!==transaction){vStop(main);return;}
      if(screen&&v.mic)mic=await devices.getUserMedia({audio:true,video:false});
      if(ctx.state.opening!==transaction){vStop(main);vStop(mic);return;}
      const tracks=[...main.getAudioTracks(),...(mic?.getAudioTracks()||[])];
      let audioTracks=tracks;
      if(tracks.length>1){
        context=new AudioContext();await context.resume();mix=context.createMediaStreamDestination();
        for(const track of tracks){
          const source=context.createMediaStreamSource(new MediaStream([track])),gain=context.createGain();
          gain.gain.value=.5;source.connect(gain);gain.connect(mix);
        }
        audioTracks=mix.stream.getAudioTracks();
      }
      if(ctx.state.opening!==transaction){vStop(main);vStop(mic);vStop(mix?.stream);await context?.close();return;}
      const stream=new MediaStream([...main.getVideoTracks(),...audioTracks]);
      const capture={main,mic,audio:context,mix,stream,elapsed:0,closed:false};ctx.state.capture=capture;
      ctx.media.srcObject=main;ctx.media.muted=true;ctx.media.controls=false;ctx.show("media");await ctx.media.play();
      for(const track of main.getVideoTracks())track.addEventListener("ended",()=>{
        if(capture.rec?.state!=="inactive"&&capture.rec){capture.rec.stop();}
        else vCaptureRelease(ctx);
      },{once:true});
      if(!screen)try{await vListDevices(ctx);}catch{/* La vista sigue activa. */}
      ctx.info.replaceChildren(vEl("p",tracks.length?"Audio disponible en la toma.":"La fuente no ha entregado una pista de audio."));
      ctx.say("Vista previa activa. Pulsa Iniciar grabación.");
    }catch(e){
      vStop(main);vStop(mic);vStop(mix?.stream);if(context&&context.state!=="closed")await context.close();
      vCaptureRelease(ctx);throw vCaptureError(e);
    }finally{if(ctx.state.opening===transaction)ctx.state.opening=null;ctx.sync();}
  }
  function start(ctx){
    const capture=ctx.state.capture;
    if(!capture||capture.rec)return;
    const {rec,result}=vRecorder(capture.stream,vFormat(ctx.values.format));
    capture.rec=rec;capture.started=performance.now();capture.elapsed=0;
    const update=()=>{
      const duration=vCaptureDuration(capture);
      ctx.say((rec.state==="paused"?"Grabación en pausa · ":"Grabando · ")+vClock(duration,false));
      if(duration>=300&&rec.state!=="inactive")rec.stop();
    };
    rec.start(500);capture.timer=setInterval(update,300);update();
    result.then(blob=>{
      if(capture.closed)return;
      vCaptureRelease(ctx);ctx.state.lastCapture=blob;
      const filename=(screen?"pantalla":"camara")+"."+vExtension(blob);
      ctx.output(blob,filename,{download:false});
      ctx.say("Toma lista · "+vFmt.format(blob.size/1048576)+" MB. Revísala antes de descargar.");
      ctx.sync();
    }).catch(e=>{if(!capture.closed){vCaptureRelease(ctx);ctx.say(e.message,true);}});
    ctx.sync();
  }
  function pause(ctx){
    const c=ctx.state.capture,r=c?.rec;
    if(r?.state==="recording"){c.elapsed+=performance.now()-c.started;r.pause();ctx.say("Grabación en pausa · "+vClock(c.elapsed/1000,false));}
    else if(r?.state==="paused"){c.started=performance.now();r.resume();ctx.say("Grabación reanudada.");}
    ctx.sync();
  }
  return {
    help:screen?"Elige la pantalla desde el diálogo del navegador. Para capturar el sonido de la superficie, activa Compartir audio en ese diálogo cuando aparezca.":"Abre la cámara, comprueba el encuadre y pulsa Iniciar grabación. La cámara y el micrófono se liberan al terminar.",
    empty:screen?"La superficie elegida aparecerá aquí.":"El encuadre de la cámara aparecerá aquí.",
    fields:[...(screen?[vCheck("system","Solicitar audio de pantalla",true),vCheck("mic","Añadir micrófono")]:
      [vSelect("camera","Cámara",["Predeterminado"]),vSelect("microphone","Micrófono",["Predeterminado"]),vCheck("mic","Grabar micrófono",true)]),
      vSelect("width","Resolución solicitada",["640","1280","1920"],"1280"),vNumber("fps","Fotogramas por segundo",30,5,60),vFormatField(),
      ...(screen?[]:[vButton("Actualizar lista de dispositivos",vListDevices)])],
    mount(ctx){if(!screen)vListDevices(ctx).catch(()=>{});},
    preview(ctx){
      if(ctx.state.capture&&ctx.state.view!=="media"&&ctx.state.view!=="video")ctx.show("media");
    },
    close(ctx){
      ctx.state.opening=null;
      if(ctx.state.capture?.rec?.state&&ctx.state.capture.rec.state!=="inactive")ctx.state.capture.rec.stop();
      vCaptureRelease(ctx);
    },
    actions:[
      vButton(screen?"Elegir superficie":"Abrir cámara",open,{primary:true,when:ctx=>!ctx.state.opening&&!ctx.state.capture}),
      vButton("Iniciar grabación",start,{when:ctx=>!!ctx.state.capture&&!ctx.state.capture.rec}),
      vButton("Pausar o reanudar",pause,{when:ctx=>["paused","recording"].includes(ctx.state.capture?.rec?.state)}),
      vButton("Detener grabación",ctx=>{const c=ctx.state.capture;if(c?.rec&&c.rec.state!=="inactive")c.rec.stop();},{when:ctx=>["paused","recording"].includes(ctx.state.capture?.rec?.state)}),
      vButton("Cerrar vista previa",ctx=>{vCaptureRelease(ctx);ctx.show("empty");ctx.say("Fuente cerrada.");},{when:ctx=>!!ctx.state.capture&&!ctx.state.capture.rec}),
      vButton("Descargar toma",ctx=>{
        const blob=ctx.state.lastCapture;vSave((screen?"pantalla":"camara")+"."+vExtension(blob),blob);
      },{when:ctx=>!!ctx.state.lastCapture})
    ]
  };
}
VI["grabar-pantalla"]=vCaptureTool(true);
VI["grabar-camara"]=vCaptureTool(false);
