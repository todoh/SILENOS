const knownShortIds=new Set(["-984hXawfRM","-V9aKfm60x0","-VOCphMlnlY","-X7E-3ezUUI","-lr9vt4R1No","-rMyY59Z-lk","-xBGt-U4Mkw","0XFVq-iOhjQ","0tD4rof241g","14HMbN5paLQ","1YAAMitsrt4","1vM0i3yiqZk","2B0Xw-XrPAk","2ik_07V7J9Y","2r-7e-f-hOM","3hzVCGuUV1w","4HdBxWoYJ7M","4Kpbx8lYexw","4U3SjqHHn-0","4kHJebFniXo","4xPX9h8chTQ","5MUqdLPINfI","5PyO0XUu0Ks","5puP0AXM8-s","6RuJ5cVNSNg","6W8ctLlECk0","6p1O4G73DIw","7NmyWCUx1Ws","7dVEKoQpay8","88TnUkCkdrE","8fbsQUAbLLU","8jkgGAY7I4w","8ngZys833gc","9AOzLxBFGTQ","9H4YpTG-n4Q","9Lz1yMHOusY","9TvkXF9WWEY","9on0menQ-C0","A5Th4Uk8-44","AW6nFVKe9GI","Aym26L4IBFQ","BH-ki0xzKek","BcD-rJhe7zI","BdKqTgVD_ZI","Br0VBhjZDN8","BsoMsfIad6k","CMNIad374jU","CaeHOlwqPqU","D2cCo9Ugi9U","D9pjF0RsDpU","DEW2WRVIJUg","DGho7hs1bAY","DQ-T1E01nqQ","E-VzxIQL_wY","EjNrLeNTRkM","FFNOai_g22w","FLUsqQ1KBMA","FOaKctSMnqQ","FQFghAkEJ2s","FVSAwE7iXdc","Fmuhn45yaDs","FpGUE0KzPA8","FtuUduIsLTg","G0hSJWJGqis","G9Fx6qYaR1w","GAspY6qJWmo","GNUK-sbJeMw","GSAQm--bSEQ","GtzoAdKyEus","HOv7XYowXEM","ImuMltydSRo","J2rsWKqiutI","J6xtnYUk1sU","JKdP4fypmB0","Jk2y6vvnHkY","JuXn1SFhAD4","K-BeayQxvrA","K1FDj2Rvr78","Kv7Nzl1yTVo","L00UI_XVEHY","LFqASodipio","LoZdaB0dlZE","LqXvNActLRg","LtKsvbhg-Bs","Lzgz2ff-D_Q","MeGW_hn2Lvo","Ms8n9w5lBg0","N_nc8wAgFZc","Nwv8sT_gM8w","O5Yos9dG7qs","O63VMXeA6UM","OHBC4hB5tVg","OQK7g4-NwZU","OUU00aq-Spg","Og-H5jiilqA","P5gizwdt3rw","P6zO1hYF0E0","PM18Qphp2-Y","PdnBfHpf4dY","QH9xx0-QeYQ","QMXuN7IvIBE","QZqJHCrFBzE","QfycVw4gdVE","Qg2LUBGb5GM","R-u1nVO0_6c","RP3qKHv1ap4","Ra3m9pJ43vo","Rm7FpLfGjwg","RvVXeuzKA-E","S3PqxjeuGCI","SpBfTemK-to","TCZK-AWLJyk","TDZMaiwpDgs","Tj-0q6e8kyk","U8MVfTqf8FA","UZJg7-5qr04","Utnd4qXDhTs","V6tPMekGQ1k","Wd6-0cUh_90","WrJDSFfOyV0","XONsm34aXls","XS4UweSlB2Y","Xg5tsUq-fgw","XryJiHbjYkI","Y4v3MUxTork","YIJ5rhUCB6U","YQYzUz-BGns","YfUS-4USIn0","ZAtpv18foKU","ZVm--E0NLqc","ZnjJaTgz0o0","ZznCZQ3ti2k","_Id7KJyNXWc","_eS_qT_EZvE","_nEGGeG26p4","a1SNW4KeKes","aDoGgYytUrc","aEjoK0Uqvzw","aMuM9wXnq7U","aQMHF7xfvNQ","af84Ihgtxeg","bGMavnXX-4s","bGWz1MtDST4","bJEQf0aMPbw","bYKAv0h8E10","bbQLg5EBzaY","cMro9ZleB_k","cVsHdY0bmDk","cz62Dmtu_nA","dJgUjDWZjkE","dkKu88xZzu4","dm0vOu4SWYo","ds_8wTROKmY","dvPU-WR2yzo","eeXNDity2wE","f7CaYgwkUG0","fAL4Oc019fE","fOi0Mf5g_aM","fUUSeqquYFg","fYDjTYyGCc4","gUQrPUDUuRQ","gnoO1iJhxX4","gt9hxVXlw6M","h6BiLmAMoTc","h75qgFED-I0","iJc5O9XSA4w","iz5Zn5TJy-w","jJm1Om8kywQ","kO3h8FLvljM","kcZVWmOvaC4","kmkceNlcAFY","kusoSApINgI","lCXVIu5Fvf4","lIwBNjgwQl8","lKOWXfhxM5Q","lS4_SZwgJpQ","ldUx7p5Vvbk","lm9xinERosM","m0JZPvL576w","mlQR83CGBVc","mzKbkz4dJMw","nCVoHU9MLzw","nOHAvFbVVh4","nVLcV6uGO78","naZZtefJGPM","nc-CFVdE_dU","nvZ5rI6g3vQ","nyCSCoiUzik","nywll1tSQc0","oax_hcqgJvM","obgQc42CpRk","ooNQVoRMCKo","opFPZ5ytXLE","p2BcbylQfAU","plTmGkGXTQ4","pr2oF6xNw5s","qZ-LVJWWb0s","qhM62mSP6-4","r67FlUvMRNU","r94V6F4L9HI","rAH-HvcEXrc","rFBVMuNMDg8","rIHN7hXGUV4","rOLhpD1u2_Y","rSPTc0Z7R9o","rm9QOiRsnVA","s5TMAi-mRGY","sGDC3T3UwgY","sG_Z3h7wxyU","sNehD4k4VPc","sbWZNcFn6nQ","tOVdFMWXERE","thcAIVLzGxk","txJgSHeCWxk","uHjgdrfGoNQ","ufxtIDRBCns","uwlM78wYThY","ux5kpA2dnZE","v3IgZ0TXE4E","vrq_FHgfArQ","vvBGn-hqEOU","wKWSN5cMNm8","wy0p9ulXQPs","x08NqsDLJcI","xCduskc8qU8","xF8kwmejhuM","xS4N6xtbt5w","xga2CUVOmE0","xhlkK-4InNQ","xrC6UvLCRp8","xrkYNObnzLI","yNgXk_pRtGQ","ySnnDgnKCJQ","ypNQnJdShuk","zD6xjifudeU","zJhefxugfm0","zRIC2BZ73gc","zT15Zokwin4","zalGa62XlGg","zvS3dp2QRMc","zyTLLd-exGs"]);
function isShortThumbnail(v){return !!v&&(v.type==='short'||v.shortThumbnail===true||knownShortIds.has(v.id)||groups.some(g=>g.verticalThumbnail===true&&g.name===v.collection&&g.type===v.type))}
const KEY='silenos-catalog-v1'; let groups=[],playEditorial={portadas:[]}; let data; try{data=JSON.parse(localStorage.getItem(KEY))||structuredClone(SEED)}catch{data=structuredClone(SEED)} let view=document.body.dataset.editor==='true'?'editor':/^\/play\/shorts(?:\/index\.html)?\/?$/.test(location.pathname)?'shorts':'inicio',query='',editing=-1,feedObserver=null,shortOrder=new Map(); const content=document.querySelector('#content'); const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); const save=async()=>{const response=await fetch('/api/catalogo',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!response.ok)throw new Error('No se pudo guardar el catálogo');}; const thumb=id=>`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`; const typeName=t=>({video:'VÍDEO',short:'SHORT',serie:'SERIE',musica:'MÚSICA'}[t]||'VÍDEO'); const filtered=()=>data.filter(v=>(v.title+' '+v.collection+' '+v.description).toLowerCase().includes(query.toLowerCase()));
function card(v){let i=data.indexOf(v);return `<article class="card" data-play="${i}" tabindex="0" role="button"><div class="thumb ${isShortThumbnail(v)?'short-thumbnail':''}" style="background-image:url('${thumb(v.id)}')"><span class="tag">${typeName(v.type)}</span></div><h3>${esc(v.title)}</h3><p>${esc(v.collection||'Silenos Play')}</p></article>`}
function shuffleShorts(){let ids=[...new Set(data.filter(v=>v.type==='short').map(v=>v.id))];for(let i=ids.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}shortOrder=new Map(ids.map((id,i)=>[id,i]))}
function render() {
  if (feedObserver) {
    feedObserver.disconnect();
    feedObserver = null;
  }
  if (view === 'editor') return renderEditor();
  if (view !== 'shorts' || query.trim()) return renderPlay();
  document.querySelectorAll('.play-toolbar nav a').forEach(anchor => {
    if (anchor.pathname === '/play/shorts/') anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
  document.title = 'Shorts · SILENOS PLAY';
  const all = filtered();
  if(view==='shorts'){let shorts=all.filter(v=>v.type==='short').sort((a,b)=>(shortOrder.get(a.id)??Infinity)-(shortOrder.get(b.id)??Infinity));content.innerHTML=`${shorts.length?`<div class="feed">${shorts.map((v,i)=>`<div class="feeditem" data-id="${esc(v.id)}"><div class="feedframe"></div><div class="feedinfo"><div class="eyebrow">SHORT ${i+1} / ${shorts.length}</div><h2>${esc(v.title)}</h2><p>${esc(v.collection)}</p><p>↓ Desliza para ver más</p></div></div>`).join('')}</div>`:'<div class="empty">Todavía no hay shorts.</div>'}`;feedObserver=new IntersectionObserver(entries=>entries.forEach(e=>{let f=e.target.querySelector('.feedframe');if(e.isIntersecting&&e.intersectionRatio>=.7&&!document.hidden&&document.querySelector('#player-overlay').hidden){if(!f.firstElementChild)f.innerHTML=embed(e.target.dataset.id,true)}else f.innerHTML=''}),{root:document.querySelector('.feed'),threshold:[0,.7]});document.querySelectorAll('.feeditem').forEach(e=>feedObserver.observe(e));return}
}
function descriptionHTML(text){
  const pattern=/https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi;
  let result='',last=0,match;
  while((match=pattern.exec(text||''))){
    result+=esc(text.slice(last,match.index));
    let url=match[0],trailing='';
    while(/[.,!?;:)}\]]$/.test(url)){trailing=url.slice(-1)+trailing;url=url.slice(0,-1)}
    const href=/^www\./i.test(url)?'https://'+url:url;
    result+=`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>${esc(trailing)}`;
    last=match.index+match[0].length;
  }
  return result+esc((text||'').slice(last));
}
function embed(id, autoplay = false, api = false) {
  const params = new URLSearchParams({ rel: '0' });
  if (autoplay) {
    params.set('autoplay', '1');
    params.set('playsinline', '1');
  }
  if (api) {
    params.set('enablejsapi', '1');
    params.set('origin', location.origin);
  }
  return `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${esc(params.toString())}" title="Reproductor de YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
}

const playerOverlay = document.querySelector('#player-overlay');
const playerBody = document.querySelector('#playerbody');
let queue = [], queuePosition = -1;
let youtubeApi, youtubePlayer, youtubeReady = false, canAdvance = false;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (!youtubeApi) {
    youtubeApi = new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = resolve;
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => {
        script.remove();
        reject(new Error('No se pudo cargar la API de YouTube'));
      };
      document.head.append(script);
    }).catch(() => {
      youtubeApi = null;
    });
  }
  return youtubeApi;
}

function destroyYouTubePlayer() {
  youtubeReady = false;
  canAdvance = false;
  const previous = youtubePlayer;
  youtubePlayer = null;
  previous?.destroy();
}

function playSelection(trigger) {
  const item = data[Number(trigger.dataset.play)];
  if (!item) return;
  const scope = trigger.closest('[data-music-queue]');
  const episode = trigger.dataset.seriesQueue;
  let candidates = [item];
  if (episode) {
    candidates = PlayCatalog.create(data, groups, playEditorial).pages.get(episode)?.items || candidates;
  } else if (item.type === 'musica') {
    const tracks = scope
      ? Array.from(scope.querySelectorAll('[data-play]'), button => data[Number(button.dataset.play)])
      : data;
    candidates = tracks.filter(track => track?.type === 'musica');
  }
  queue = [...new Map(candidates.map(entry => [entry.id, entry])).values()];
  queuePosition = queue.findIndex(entry => entry.id === item.id);
  if (queuePosition < 0) {
    queue = [item];
    queuePosition = 0;
  }
  showVideo(item);
  setPlayerMinimized(false);
  document.querySelector('#player-minimize').focus({ preventScroll: true });
}

function showVideo(item) {
  if (!playerBody.firstElementChild) {
    playerBody.innerHTML = '<div class="player-queue-slot"></div><div class="playerframe"></div><div class="player-details"></div>';
  }
  playerBody.querySelector('.player-queue-slot').innerHTML = queue.length > 1 ? `<div class="play-queue" role="group" aria-label="Lista de reproducción">
    <button type="button" data-track-step="-1" aria-label="Anterior" title="Anterior" ${queuePosition === 0 ? 'disabled' : ''}>⏮</button>
    <span aria-live="polite">${queuePosition + 1} / ${queue.length}</span>
    <button type="button" data-track-step="1" aria-label="Siguiente" title="Siguiente" ${queuePosition === queue.length - 1 ? 'disabled' : ''}>⏭</button>
  </div>` : '';
  playerBody.querySelector('.player-details').innerHTML = `<h2>${esc(item.title)}</h2><p>${descriptionHTML(item.description)}</p>`;
  playerOverlay.hidden = false;
  document.querySelectorAll('.feedframe').forEach(frame => frame.innerHTML = '');

  canAdvance = false;
  if (youtubeReady) {
    youtubePlayer.loadVideoById(item.id);
    return;
  }
  destroyYouTubePlayer();
  const frame = playerBody.querySelector('.playerframe');
  frame.innerHTML = embed(item.id, true, true);
  const iframe = frame.firstElementChild;
  iframe.style.cssText = 'width:100%;height:100%;border:0';
  loadYouTubeApi().then(() => {
    if (!iframe.isConnected || !window.YT?.Player) return;
    youtubePlayer = new window.YT.Player(iframe, {
      events: {
        onReady(event) {
          if (event.target !== youtubePlayer) return;
          youtubeReady = true;
          canAdvance = event.target.getPlayerState() === window.YT.PlayerState.PLAYING;
        },
        onStateChange(event) {
          if (event.target !== youtubePlayer) return;
          if (event.data === window.YT.PlayerState.PLAYING) canAdvance = true;
          if (event.data === window.YT.PlayerState.ENDED && canAdvance) {
            canAdvance = false;
            stepQueue(1);
          }
        }
      }
    });
  });
}

function stepQueue(step) {
  const position = queuePosition + step;
  const item = queue[position];
  if (!item) return;
  queuePosition = position;
  showVideo(item);
}

playerBody.addEventListener('click', event => {
  const control = event.target.closest('[data-track-step]');
  if (!control) return;
  const { trackStep } = control.dataset;
  stepQueue(Number(trackStep));
  const sameDirection = playerBody.querySelector(`[data-track-step="${trackStep}"]:enabled`);
  (sameDirection || playerBody.querySelector('[data-track-step]:enabled'))?.focus({ preventScroll: true });
});

function renderEditor(){let v=data[editing]||{id:'',title:'',type:'video',collection:'',description:''};content.innerHTML=`<div class="pagehead"><div class="eyebrow">TU ESPACIO CREATIVO</div><h1>Editor de contenido <span style="color:var(--lime)">✳</span></h1><p>Añade vídeos y organízalos en colecciones.</p></div><div class="editorgrid"><form class="panel" id="form"><h2>${editing<0?'Añadir contenido':'Editar contenido'}</h2><label>Enlace de YouTube o ID</label><input name="url" required value="${esc(v.id)}" placeholder="https://youtube.com/watch?v=..."><label>Título</label><input name="title" required value="${esc(v.title)}" placeholder="Nombre del vídeo"><label>Tipo de contenido</label><select name="type">${['video','short','serie','musica'].map(t=>`<option value="${t}" ${t===v.type?'selected':''}>${typeName(t)}</option>`).join('')}</select><label>Colección o serie</label><input name="collection" list="collections" value="${esc(v.collection)}" placeholder="Ej. Arandela colocada"><datalist id="collections">${[...new Set(data.map(x=>x.collection).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist><label>Descripción</label><textarea name="description">${esc(v.description)}</textarea><div class="actions"><button class="btn primary">Guardar contenido</button><button class="btn" type="button" id="cancel">Limpiar</button></div><p class="help">Los cambios se guardan en el catálogo compartido en cuanto pulsas Guardar y aparecen en Silenos Play automáticamente.</p></form><div class="panel"><h2>Tu catálogo <span style="color:var(--lime)">${data.length}</span></h2><input id="editsearch" placeholder="Buscar por título o colección"><div class="actions"><button class="btn" id="export">↓ Exportar JSON</button><button class="btn" id="import">↑ Importar JSON</button><input class="hidden" type="file" id="file" accept="application/json"></div><p class="help">Importar sustituye el catálogo actual. Exporta una copia antes si quieres conservarlo.</p><div class="editorlist" id="editorlist"></div></div></div>`;editList('');document.querySelector('#form').onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),raw=f.get('url').trim(),m=raw.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/)||raw.match(/^([\w-]{11})$/);if(!m){alert('Introduce un enlace o ID válido de YouTube.');return}let item={id:m[1],title:f.get('title').trim(),type:f.get('type'),collection:f.get('collection').trim(),description:f.get('description').trim()};if(editing<0)data.unshift(item);else data[editing]=item;try{await save();editing=-1;render()}catch(err){alert('No se pudo guardar. Comprueba que el servidor está funcionando.');await loadCatalog()}};document.querySelector('#cancel').onclick=()=>{editing=-1;render()};document.querySelector('#editsearch').oninput=e=>editList(e.target.value);document.querySelector('#export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='silenos-catalogo.json';a.click();URL.revokeObjectURL(a.href)};document.querySelector('#import').onclick=()=>document.querySelector('#file').click();document.querySelector('#file').onchange=async e=>{try{let d=JSON.parse(await e.target.files[0].text());if(!Array.isArray(d)||!d.every(v=>v&&/^[\w-]{11}$/.test(v.id)&&typeof v.title==='string'&&['video','short','serie','musica'].includes(v.type)))throw Error();if(confirm('¿Sustituir el catálogo actual por el archivo importado?')){data=d;await save();render()}}catch{alert('El archivo no contiene un catálogo válido.')}}}
function editList(q){document.querySelector('#editorlist').innerHTML=data.map((v,i)=>({v,i})).filter(({v})=>(v.title+' '+v.collection).toLowerCase().includes(q.toLowerCase())).slice(0,100).map(({v,i})=>`<div class="edititem"><span>${esc(v.title)} <small>· ${typeName(v.type)}</small></span><button data-edit="${i}">Editar</button><button data-delete="${i}" aria-label="Eliminar ${esc(v.title)}">×</button></div>`).join('')+'<p class="help">Se muestran hasta 100 resultados. Usa el buscador para encontrar más.</p>'}
const searchInput = document.querySelector('#search');
const isShortsPath = path => /^\/play\/shorts(?:\/index\.html)?\/?$/.test(path);
let renderedPath = location.pathname;
let catalogReady = false;

function renderPlayRoute() {
  const path = location.pathname;
  const nextView = isShortsPath(path) ? 'shorts' : 'inicio';
  if (nextView === 'shorts' && view !== 'shorts') shuffleShorts();
  renderedPath = path;
  view = nextView;
  searchInput.value = query = '';
  if (!playerOverlay.hidden) setPlayerMinimized(true);
  render();
  content.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

document.addEventListener('click', event => {
  if (!catalogReady || view === 'editor' || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(PlayCatalog.base) ||
      url.search || url.hash) return;
  event.preventDefault();
  if (url.href !== location.href) history.pushState(null, '', url.href);
  renderPlayRoute();
});

window.addEventListener('popstate', () => {
  if (catalogReady && view !== 'editor' && location.pathname !== renderedPath) renderPlayRoute();
});

document.addEventListener('click',async e=>{
  let p=e.target.closest('[data-play]');if(p){playSelection(p);return}let ed=e.target.closest('[data-edit]');if(ed){editing=+ed.dataset.edit;render();window.scrollTo(0,0);return}let del=e.target.closest('[data-delete]');if(del&&confirm('¿Eliminar este contenido?')){data.splice(+del.dataset.delete,1);try{await save();render()}catch(err){alert('No se pudo guardar. Comprueba que el servidor está funcionando.');await loadCatalog();render()}}});document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();document.querySelector('#search').focus()}if(e.key==='Enter'&&e.target.matches('[data-play]:not(button)'))playSelection(e.target)});document.querySelector('#search').oninput=e=>{query=e.target.value;if(view==='editor')return;render()};function setPlayerMinimized(minimized){let overlay=document.querySelector('#player-overlay'),player=document.querySelector('#player');overlay.classList.toggle('minimized',minimized);player.setAttribute('aria-modal',String(!minimized));document.querySelector('#player-minimize').hidden=minimized;document.querySelector('#player-expand').hidden=!minimized}
function closePlayer() {
  playerOverlay.hidden = true;
  destroyYouTubePlayer();
  playerBody.innerHTML = '';
  queue = [];
  queuePosition = -1;
  if (view === 'shorts' && feedObserver && !document.hidden) {
    feedObserver.disconnect();
    document.querySelectorAll('.feeditem').forEach(item => feedObserver.observe(item));
  }
}
document.querySelector('.close').onclick=closePlayer;document.querySelector('#player-minimize').onclick=()=>setPlayerMinimized(true);document.querySelector('#player-expand').onclick=()=>setPlayerMinimized(false);document.querySelector('#player-overlay').addEventListener('click',e=>{if(e.target===e.currentTarget&&!e.currentTarget.classList.contains('minimized'))setPlayerMinimized(true)});document.addEventListener('keydown',e=>{let overlay=document.querySelector('#player-overlay');if(e.key==='Escape'&&!overlay.hidden&&!overlay.classList.contains('minimized')){e.preventDefault();setPlayerMinimized(true)}});async function loadCatalog(){async function read(url){const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('Sin conexión');const value=await response.json();if(!Array.isArray(value))throw Error('Datos no válidos');return value}try{const values=await Promise.all([read('/api/catalogo'),read('/api/grupos')]);[data,groups]=values}catch{const values=await Promise.all([read('/play/catalogo.json'),read('/play/grupos.json')]);[data,groups]=values}}
document.addEventListener('visibilitychange',()=>{if(view!=='shorts'||!feedObserver)return;if(document.hidden)document.querySelectorAll('.feedframe').forEach(f=>f.innerHTML='');else{feedObserver.disconnect();document.querySelectorAll('.feeditem').forEach(e=>feedObserver.observe(e))}});
async function start(){try{if(view!=='editor'){const response=await fetch('/play/editorial.json');if(!response.ok)throw Error('Configuración editorial no disponible');playEditorial=await response.json()}await loadCatalog();if(view==='shorts')shuffleShorts();render();catalogReady=true;if(view!=='editor')setInterval(async()=>{try{let old=JSON.stringify([data,groups]);await loadCatalog();if(JSON.stringify([data,groups])!==old)render()}catch{}},3000)}catch{content.innerHTML='<div class="empty">No se ha podido cargar el catálogo. Comprueba que catalogo.json y grupos.json están junto a la web.</div>'}}
start();
