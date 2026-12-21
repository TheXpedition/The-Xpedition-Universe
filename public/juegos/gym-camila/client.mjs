import {worldSocketPath} from '../world-api-path.mjs';
import {worldIcon} from '../world-icons.mjs';
import {LoopingMusic} from '../world-music.mjs';
import {mountMariaVoice} from '../world-maria-voice-ui.mjs';
import {bindWorldTouch} from '../world-touch.mjs';
import {GUIDE_SECONDS,START_DELAY,STAGES,STEP,ladderBlocksJump,projectRunner,readSegmentFrame,spawn,standings,stepRunner,timeLabel,totalProgress} from './course.mjs';
import {OXYGEN,SECTION_DETAILS} from './segments.mjs';
import {createGymScene} from './scene.mjs';

const $=id=>document.getElementById(id);
const el=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const scene=createGymScene($('course'));
const asset=path=>new URL('../'+path,import.meta.url).href;
const portrait=id=>asset('cast-apocalypse/'+id+(['luciano','nacho'].includes(id)?'-portrait-f4e4bc.webp':'-portrait.webp'));
const label={closed:'Lobby cerrado',lobby:'Lobby abierto',playing:'En carrera',finished:'Reto terminado',cancelled:'Reto cancelado'};
const focusField=target=>target?.closest?.('input,textarea,select,[contenteditable],dialog');
const artUsable=()=>typeof requestAnimationFrame==='function';
const PAINT_INTERVAL=1000/60;
const mobilePortrait=matchMedia('(max-width: 600px) and (orientation: portrait) and (any-pointer: coarse)');
const stageOffsets=$('progress').querySelectorAll('.race-track b');
for(let index=0;index<STAGES.length-1;index++){
 stageOffsets[index].style.left=(100*totalProgress({...spawn(),stage:index,x:STAGES[index].finish}))+'%';
}
const fullRoot=document.documentElement;
const fullControl=$('full-view');
const fullElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
const supportsFull=()=>!!(fullRoot.requestFullscreen&&document.fullscreenEnabled||fullRoot.webkitRequestFullscreen&&document.webkitFullscreenEnabled);
let game,socket,connected=false,muted=false,pending=false,attempts=0;
let reconnectTimer,rejoining=false,blockedSession=false;
let latest,history=[],predicted,predictedTime=0,predictionTarget=0,visualX=0,visualY=0,jumpQueued=false,seq=0,ack=0,rtt=.07;
let previous=0,nextPaint=0,frameRequest=0,lastHUD=0,lastSection=-1,announceTimer,noticeTimer,renderedResults=null,lastNotice='';
const motionLog=[],keys=new Set(),bubbles=new Map();
let touchX=0,touchY=0;
const resetTouch=bindWorldTouch({joystick:$('world-joystick'),jump:$('touch-jump'),
 change:({x,y})=>{if(x===touchX&&y===touchY)return;touchX=x;touchY=y;sendMotion();},
 onJump:()=>sendMotion(true)
});

const music=new LoopingMusic({tracks:{race:asset('last-grip/media/before-the-last-bell.mp3')}});
const voice=mountMariaVoice({container:$('arena-notices'),onError:()=>{},onPlayback:syncSound});
function syncSound(){music.update(game?.phase==='playing'&&!game.paused?'race':null,{enabled:!muted&&connected,speaking:voice.speaking,visible:!document.hidden});}
function toggleSound(){
 $('sound').innerHTML=worldIcon(muted?'muted':'volume');
 $('sound').setAttribute('aria-label',muted?'Activar sonido':'Silenciar sonido');
 $('sound').setAttribute('aria-pressed',String(!muted));
 voice.setEnabled(!muted);
 syncSound();
 if(!muted)music.retry();
}
$('sound').onclick=()=>{muted=!muted;toggleSound();};
$('staff').innerHTML=worldIcon('shield');
$('rank-icon').innerHTML=worldIcon('trophy');
$('touch-jump').firstElementChild.innerHTML=worldIcon('world-leap');
$('ranking-toggle').onclick=()=>{
 const b=$('ranking-toggle'),open=b.getAttribute('aria-expanded')!=='true';
 b.setAttribute('aria-expanded',String(open));lastHUD=0;
};
mobilePortrait.addEventListener('change',()=>{release();renderState();});
function refreshFullscreen(){
 const active=!!fullElement();
 fullControl.setAttribute('aria-label',active?'Salir de pantalla completa':'Pantalla completa');
 fullControl.setAttribute('aria-pressed',String(active));
}
for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,refreshFullscreen);
fullControl.onclick=async()=>{
 try{
  if(fullElement())await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document);
  else if(fullRoot.requestFullscreen&&document.fullscreenEnabled)await fullRoot.requestFullscreen({navigationUI:'hide'});
  else await fullRoot.webkitRequestFullscreen?.();
 }catch{notice('El navegador no pudo activar la pantalla completa.');}
 refreshFullscreen();
};
for(const name of ['contextmenu','selectstart','dragstart'])document.addEventListener(name,event=>{
 const target=event.target;
 if(game?.phase==='playing'&&target.closest?.('#race,.top,footer')&&!target.closest('input,textarea,select,[contenteditable]'))event.preventDefault();
});
function stopArenaZoom(event){
 if(game?.phase==='playing'&&event.target.closest?.('#course,#touch-controls,.top,footer')&&
   (event.type.startsWith('gesture')||event.touches?.length>1||event.ctrlKey))event.preventDefault();
}
for(const type of ['gesturestart','gesturechange','touchstart','touchmove','wheel'])document.addEventListener(type,stopArenaZoom,{passive:false});
$('rules-button').onclick=()=>{$('rules').showModal();release();};
document.addEventListener('pointerdown',()=>{if(!muted&&music.blocked)music.retry();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else renderState();syncSound();});
toggleSound();

function notice(text){
 $('notice').textContent=text;clearTimeout(noticeTimer);
 if(text)noticeTimer=setTimeout(()=>{$('notice').textContent='';},6000);
}
function panel(id,open){
 $(id).hidden=!open;
 $(id==='chat'?'chat-button':'staff').setAttribute('aria-expanded',String(open));
 if(open)release();
}
$('staff').onclick=()=>{panel('chat',false);panel('direction',$('direction').hidden);};
function chat(focus=false){
 if($('chat-button').hidden)return;
 panel('direction',false);panel('chat',$('chat').hidden);
 if(focus&&!$('chat').hidden)$('chat-text').focus();
}
$('chat-button').onclick=()=>chat();
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>panel(button.dataset.close,false);
function wire(action,extra={}){
 if(socket?.readyState!==WebSocket.OPEN)return false;
 socket.send(JSON.stringify({type:'gym',action,gameId:game?.id,...extra}));return true;
}
function action(a,args){
 if(pending||!wire(a,args))return;
 pending=true;renderMenus();
}
function controls(id,rows){
 const root=$(id),signature=JSON.stringify(rows);
 if(root.dataset.signature!==signature){
  root.dataset.signature=signature;
  root.replaceChildren(...rows.map(([name,title,blocked,extra,primary])=>{
   const b=el('button',title,primary?'primary':'');b.type='button';b.dataset.action=name;
   b.onclick=()=>{if(name==='cancel'&&game.phase==='playing'){$('cancel').returnValue='';$('cancel').showModal();}
    else action(name,extra);};
   return b;
  }));
 }
 Array.from(root.children).forEach((button,i)=>{button.disabled=!connected||pending||!!rows[i][2];});
}
function image(id){const im=new Image();im.alt='';im.decoding='async';im.src=portrait(id);return im;}
function renderMenus(){
 if(!game)return;
 const {players,staff,phase,self,capacity,canJoin,watching}=game,open=phase==='lobby',mine=players.find(p=>p.id===self);
 players.forEach(player=>scene.prepare(player.characterId));
 const actions=[];
 if(staff&&['closed','cancelled','finished'].includes(phase))actions.push(['open','ABRIR LOBBY',false,{},true]);
 if(!staff&&open){
  if(mine)actions.push(['leave','SALIR DEL LOBBY']);
  else{
   if(canJoin&&!players.some(p=>!p.bot&&p.characterId===game.characterId))actions.push(['join','ENTRAR AL LOBBY',false,{},true]);
   if(!watching)actions.push(['visit','ENTRAR COMO ESPECTADOR']);
  }
 }
 controls('actions',actions);
 controls('lobby-controls',staff&&open?[
  ['fillUsers','Completar con usuarios'],['fillBots','Completar con bots'],['removeBots','Retirar bots',!players.some(p=>p.bot)],
  ['start','Iniciar Gym Camila',players.length<capacity||players.some(p=>!p.ready||!p.connected),{},true]
 ]:[]);
 controls('staff-actions',!staff?[]:open?[['cancel','Cerrar lobby']]:phase==='playing'?[
  [game.paused?'resume':'pause',game.paused?'Reanudar reto':'Pausar reto',false,{},true],['cancel','Cancelar reto']
 ]:[['open','Abrir lobby',false,{},true]]);
 $('lobby-note').textContent=open?(staff?'Completa las plazas e inicia cuando estén conectados.':mine?'Estás listo. Espera a que Dirección inicie.':watching?'Estás como espectador.':canJoin?'Hay una plaza por personaje.':'Puedes acompañar la carrera como espectador.'):'El lobby está cerrado hasta que Dirección lo abra.';
 $('seats').replaceChildren(players.length+' ',el('small','/ '+capacity));
 const slots=$('slots'),key=JSON.stringify([players,open,staff,self]);
 if(slots.dataset.key!==key){
  slots.dataset.key=key;
  slots.replaceChildren(...Array.from({length:capacity},(_,i)=>{
   const p=players[i],slot=el('article','','slot');
   if(!p){slot.classList.add('empty');slot.append(el('span',String(i+1).padStart(2,'0')),el('small','PLAZA DISPONIBLE'));return slot;}
   slot.classList.add('occupied');if(p.ready)slot.classList.add('ready');if(p.id===self)slot.classList.add('self');
   slot.append(image(p.characterId),el('strong',p.name),el('small',(p.bot?'BOT':p.id===self?'TÚ':p.connected?'PARTICIPANTE':'SIN CONEXIÓN')+(p.ready?' · LISTO':'')));
   if(staff&&open){const b=el('button','','slot-remove');b.type='button';b.innerHTML=worldIcon('close');b.setAttribute('aria-label','Quitar a '+p.name);b.onclick=()=>action('remove',{target:p.id});slot.append(b);}
   return slot;
  }));
 }
 for(const slot of slots.querySelectorAll('.slot-remove'))slot.disabled=pending||!connected;
 $('staff').hidden=!staff;$('announce-form').hidden=!staff||!['lobby','playing','finished'].includes(phase);
 $('chat-button').hidden=!(mine||watching||staff&&open);
}
function updateCourseGuide(){
 const seconds=game?.phase==='playing'?Math.min(GUIDE_SECONDS,Math.max(0,-(latest?.time??game.time)-START_DELAY)):0;
 const guide=$('course-guide'),visible=seconds>.001,changed=guide.hidden===visible;
 if(changed){
  guide.hidden=!visible;
  $('race').classList.toggle('show-guide',visible);
 }
 if(visible){
  const clock=$('guide-clock'),text=timeLabel(Math.ceil(seconds-.001));
  if(clock.textContent!==text){
   clock.textContent=text;
   guide.style.setProperty('--guide-left',String(seconds/GUIDE_SECONDS));
  }
 }
 return changed;
}
function renderState(){
 if(!game)return;
 updateCourseGuide();
 const playing=game.phase==='playing',done=game.phase==='finished',racing=canControl(),guide=!$('course-guide').hidden;
 document.body.classList.toggle('is-playing',playing);
 fullControl.hidden=!playing||!supportsFull();
 $('phase').textContent=game.paused?'En pausa':guide?'Cómo jugar':label[game.phase];
 $('lobby').hidden=playing||done;$('race').hidden=!playing;$('results').hidden=!done;
 $('progress').hidden=!playing||guide;$('race-clock').hidden=!playing||guide;
 const activeRacer=game.players.some(p=>p.id===game.self&&!p.bot)&&latest?.mapped.get(game.self)?.finishedAt==null;
 $('spectator').hidden=!playing||activeRacer||guide;
 $('touch-controls').hidden=!racing||game.paused;
 $('rotate-notice').setAttribute('aria-hidden',String(!playing||guide||!mobilePortrait.matches));
 if(!racing)release();
 if(playing){
  const select=$('follow'),key=game.players.map(p=>p.id).join('|');
  if(select.dataset.key!==key){
   select.dataset.key=key;
   select.replaceChildren(el('option','Líder'),...game.players.map(p=>Object.assign(el('option',p.name),{value:p.id})));
   select.options[0].value='';
  }
 }
 renderMenus();syncSound();
 if(playing&&!guide&&!document.hidden&&!mobilePortrait.matches&&!frameRequest&&artUsable())frameRequest=requestAnimationFrame(draw);
 if(done)renderResults();
}
function pushChat(message){
 const root=$('messages');
 if([...root.children].some(row=>row.dataset.id===message.id))return;
 const row=el('li');row.dataset.id=message.id;row.append(el('strong',message.name),el('p',message.text));
 root.append(row);while(root.children.length>40)root.firstChild.remove();root.scrollTop=root.scrollHeight;
 bubbles.set(message.userId,{text:message.text,until:performance.now()+5500});
 if(message.announcement){
  const box=$('announcement');box.querySelector('strong').textContent=message.name;box.querySelector('p').textContent=message.text;
  box.hidden=false;clearTimeout(announceTimer);announceTimer=setTimeout(()=>{box.hidden=true;},7000);
 }
}
for(const a of ['chat','announce']){
 $(a+'-form').onsubmit=e=>{
  e.preventDefault();const control=$(a+'-text');
  if(control.value.trim()&&wire(a,{text:control.value.trim()}))control.value='';
 };
}
$('cancel').onclose=()=>{if($('cancel').returnValue==='cancel')action('cancel');};

function canControl(){return $('course-guide').hidden&&!mobilePortrait.matches&&connected&&!rejoining&&game?.phase==='playing'&&game.players.some(p=>!p.bot&&p.id===game.self)&&latest?.mapped.get(game.self)?.finishedAt==null;}
const direction=()=>(Number(keys.has('right'))-Number(keys.has('left')))||touchX;
const vertical=()=>(Number(keys.has('duck'))-Number(keys.has('up')))||touchY;
const inputFrame=(jump=false)=>({dir:direction(),vertical:vertical(),duck:vertical()>0,jump});
function sendMotion(jump=false){
 if(!canControl()||game.paused||jump&&ladderBlocksJump(predicted))return;
 const msg={...inputFrame(jump),seq:++seq};
 if(wire('motion',msg)){motionLog.push({...msg,at:performance.now()});if(motionLog.length>70)motionLog.shift();}
 if(jump)jumpQueued=true;
}
function release(){
 if(!keys.size&&!touchX&&!touchY&&!jumpQueued)return;
 keys.clear();touchX=touchY=0;resetTouch();jumpQueued=false;
 if(game?.phase==='playing'&&!game.paused)wire('motion',{dir:0,vertical:0,duck:false,jump:false,seq:++seq});
}
window.addEventListener('blur',release);
const commands={ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyD:'right',ArrowUp:'up',KeyW:'up',Space:'jump',ArrowDown:'duck',KeyS:'duck'};
window.addEventListener('keydown',event=>{
 if(event.key.toLowerCase()==='t'&&!event.repeat&&!focusField(event.target)&&!document.querySelector('dialog[open]')){event.preventDefault();chat(true);return;}
 const name=commands[event.code];
 if(!name||!canControl()||focusField(event.target)||document.querySelector('dialog[open]')||event.ctrlKey||event.altKey||event.metaKey)return;
 event.preventDefault();
 if(event.repeat||keys.has(name))return;
 keys.add(name);
 const verticalSection=predicted?.section==='escape'||predicted?.section==='swim';
 sendMotion(name==='jump'||event.code==='ArrowUp'&&!verticalSection);
});
window.addEventListener('keyup',event=>{const name=commands[event.code];if(name&&keys.delete(name))sendMotion();});
setInterval(()=>{if(canControl()&&(keys.size||touchX||touchY))sendMotion();},230);

function predictStep(r,input,time){
 const next=projectRunner(r,input,time,STEP);
 if(next!==r)Object.assign(r,next);
}
function sampleRunner(r,jump,from,to){
 const dt=Math.min(STEP,to-from);
 return projectRunner(r,inputFrame(jump),from+dt,dt);
}
function acceptFrame(packet){
 const resumed=rejoining&&packet.id===game?.id;
 if(resumed){rejoining=false;latest=null;history=[];predicted=null;}
 if(packet.id!==game?.id||latest&&packet.time<latest.time)return;
 const t=performance.now();
 const mapped=new Map(packet.players.map(([id,stage,x,y,vx,vy,ground,face,checkpoint,falls,recovery,finishedAt,n,coyote,buffer,duck,section])=>
  [id,{stage,x,y,vx,vy,ground,face,checkpoint,falls,recovery,finishedAt,n,coyote,buffer,duck,splits:[],...readSegmentFrame(section)}]));
 latest={time:packet.time,at:t,mapped};
 history.push(latest);if(history.length>8)history.shift();
 const mine=mapped.get(game.self);
 if(mine){
  if(mine.n>ack){
   const match=motionLog.find(m=>m.seq===mine.n);
   if(match)rtt=rtt*.75+Math.min(.35,(t-match.at)/1000)*.25;
   ack=mine.n;
  }
  const arrived=predicted?.finishedAt==null&&mine.finishedAt!==null;
  const transition=!predicted||predicted.stage!==mine.stage||predicted.falls!==mine.falls||arrived;
  const old=predicted,oldTime=predictedTime,oldJump=jumpQueued;
  predicted={...mine};predictedTime=packet.time;
  if(!packet.paused&&!transition){
   const stillPending=motionLog.some(m=>m.seq>ack&&m.jump&&t-m.at<230);
   const end=Math.max(predictionTarget,packet.time+Math.min(.13,rtt*.5+.026));
   predictionTarget=end;
   let replayJump=stillPending;
   while(predictedTime+STEP<=end){
    predictedTime+=STEP;
    predictStep(predicted,inputFrame(replayJump),predictedTime);
    replayJump=false;
   }
   if(stillPending&&!replayJump)jumpQueued=false;
   const before=sampleRunner(old,oldJump,oldTime,end);
   const after=sampleRunner(predicted,jumpQueued,predictedTime,end);
   const errorX=before.x-after.x,errorY=before.y-after.y;
   if(Math.abs(errorX)>.65)visualX=clamp(visualX+errorX,-46,46);
   if(Math.abs(errorY)>.65)visualY=clamp(visualY+errorY,-32,32);
  }else{predictionTarget=packet.time;visualX=visualY=0;}
  if(arrived||resumed)renderState();
 }
 else if(resumed)renderState();
 if(updateCourseGuide())renderState();
 if(game.phase==='finished')renderResults();
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function racers(t,local=predicted){
 const a=history.findLast(f=>f.time<=t)??history[0],b=history.find(f=>f.time>=t)??latest;
 return game.players.flatMap(p=>{
  const from=a?.mapped.get(p.id),to=b?.mapped.get(p.id);
  if(!from&&!to)return [];
  if(p.id===game.self&&predicted)return [{...p,runner:{...predicted,x:local.x+visualX,y:local.y+visualY}}];
  if(!from||!to||from.stage!==to.stage||from.falls!==to.falls)return [{...p,runner:to??from}];
  const blend=a.time===b.time?0:clamp((t-a.time)/(b.time-a.time),0,1);
  return [{...p,runner:{...to,x:from.x+(to.x-from.x)*blend,y:from.y+(to.y-from.y)*blend}}];
 });
}
function ranked(t,fresh=false){
 const rows=fresh?game.players.flatMap(p=>{const runner=latest?.mapped.get(p.id);return runner?[{...p,runner}]:[];}):racers(t);
 return standings(rows);
}
function raceHUD(clock,order,target){
 const jumpBlocked=ladderBlocksJump(predicted);
 const jumpButton=$('touch-jump');
 if(jumpButton.disabled!==jumpBlocked){
  jumpButton.disabled=jumpBlocked;
  jumpButton.setAttribute('aria-label',jumpBlocked?'Salto desactivado en la escalera':'Saltar');
 }
 const r=target?.runner,stage=r?.stage??0,level=STAGES[stage],section=SECTION_DETAILS[r?.section];
 const sectionKey=stage+':'+r?.section;
 $('race-clock').querySelector('strong').textContent=timeLabel(Math.max(0,clock));
 if(lastSection!==sectionKey){
  lastSection=sectionKey;
  $('race').style.setProperty('--stage-tint',level.accent);
  const banner=$('race-label');
  banner.classList.toggle('special-section',!!section);
  banner.querySelector('span').textContent=(stage+1)+' / '+STAGES.length;
  banner.querySelector('strong').textContent=section?.[0]??level.title;
  banner.querySelector('small').textContent=section?.[1]??level.description;
  for(const [index,stop] of Array.from($('progress').querySelectorAll('.race-stops span')).entries()){
   stop.dataset.state=index===stage?'current':index<stage?'complete':'next';
  }
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   banner.animate([{transform:'translateX(-10px)',opacity:.15},{transform:'translateX(0)',opacity:1}],{duration:240,easing:'ease-out'});
  }
 }
 $('oxygen').hidden=!r?.sinking;
 if(r?.sinking){
  $('air').max=OXYGEN;$('air').value=r.oxygen;
  $('oxygen').classList.toggle('air-low',r.oxygen<6);
 }
 const progress=target?totalProgress(target.runner):0;
 const track=$('progress').querySelector('.race-track');track.style.setProperty('--progress',progress);
 track.firstElementChild.style.transform='scaleX('+progress+')';track.setAttribute('aria-valuenow',String(Math.round(progress*100)));
 const mine=order.find(p=>p.id===game.self),expanded=$('ranking-toggle').getAttribute('aria-expanded')==='true';
 const top=expanded?order:[];
 $('rank-caption').textContent=mine?(order.indexOf(mine)+1)+' / '+order.length+' · Posición':order.length+' en carrera';
 const root=$('leaders'),key=top.map(p=>p.id+':'+(p.runner.finishedAt!==null)).join('|');
 if(root.dataset.key!==key){
  root.dataset.key=key;
  root.replaceChildren(...top.map(p=>{
   const row=el('li','',p.id===game.self?'self':'');
   row.append(el('b',String(order.indexOf(p)+1)),image(p.characterId),el('strong',p.name),el('span',p.runner.finishedAt!==null?'⚑':''));
   return row;
  }));
 }else top.forEach((p,i)=>{root.children[i].firstElementChild.textContent=String(order.indexOf(p)+1);});
 const text=game.paused?['EN PAUSA','Dirección reanudará la carrera','small']:clock<0?[String(Math.max(1,Math.ceil(-clock))),'Prepárate','big']:
  clock<.85?['¡YA!','Cruza la meta','big']:predicted?.finishedAt!=null?['EN LA META','Tiempo '+formatResult(predicted.finishedAt)+' · esperando al resto','small']:
   predicted?.recovery>.63?['PUNTO DE CONTROL','Vuelves al recorrido','small']:null;
 const note=$('race-message'),current=text?.join(':')||'';
 if(lastNotice!==current){
  lastNotice=current;note.classList.toggle('visible',!!text);
  if(text){note.firstElementChild.textContent=text[0];note.lastElementChild.textContent=text[1];note.dataset.kind=text[2];}
 }
}
function draw(timestamp){
 frameRequest=0;
 if(game?.phase!=='playing'||!$('course-guide').hidden||document.hidden||mobilePortrait.matches){previous=nextPaint=0;return;}
 if(timestamp+.7<nextPaint){frameRequest=requestAnimationFrame(draw);return;}
 nextPaint=nextPaint&&timestamp-nextPaint<PAINT_INTERVAL?nextPaint+PAINT_INTERVAL:timestamp+PAINT_INTERVAL;
 const dt=previous?Math.min(.08,(timestamp-previous)/1000):.016;previous=timestamp;
 const age=latest?clamp((timestamp-latest.at)/1000,0,.25):0,clock=latest?.time??game.time;
 const present=game.paused?clock:clock+age;
 let sampled=predicted;
 if(predicted&&canControl()&&!game.paused){
  const end=Math.max(predictionTarget,present+Math.min(.13,rtt*.5+.026));
  predictionTarget=end;
  while(predictedTime+STEP<=end){
   predictedTime+=STEP;
   predictStep(predicted,inputFrame(jumpQueued),predictedTime);
   jumpQueued=false;
  }
  sampled=sampleRunner(predicted,jumpQueued,predictedTime,end);
 }
 visualX*=Math.max(0,1-13*dt);visualY*=Math.max(0,1-13*dt);
 const players=racers(game.paused?clock:present-.13,sampled);
 const order=standings(players),follow=$('follow').value;
 const target=players.find(p=>p.id===(follow||game.self))??order[0];
 for(const [id,msg] of bubbles)if(timestamp>=msg.until)bubbles.delete(id);
 scene.paint(present,dt,players,target,game.self,bubbles);
 if(timestamp-lastHUD>100){lastHUD=timestamp;raceHUD(present,order,target);}
 frameRequest=requestAnimationFrame(draw);
}
function formatResult(sec){
 return timeLabel(sec)+'.'+String(Math.floor(sec*100+1e-6)%100).padStart(2,'0');
}
function renderResults(){
 const order=ranked(0,true);
 if(order.length!==game.players.length||order.some(p=>p.runner.finishedAt===null)||renderedResults===game.id)return;
 renderedResults=game.id;
 $('ranking').replaceChildren(...order.map((p,i)=>{
  const row=el('li');
  row.append(el('b',String(i+1).padStart(2,'0')),image(p.characterId),el('strong',p.name),el('time',formatResult(p.runner.finishedAt)));
  return row;
 }));
}

function connect(){
 clearTimeout(reconnectTimer);
 const url=new URL(worldSocketPath('/world/live'),location.href);
 url.protocol=location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('gymCamila','1');
 const peer=socket=new WebSocket(url);
 peer.addEventListener('open',()=>{wire('subscribe');});
 peer.addEventListener('message',event=>{
  if(peer!==socket)return;
  const packet=JSON.parse(event.data);
  if(packet.type==='gym-state'){
   const old=game?.id;
   game=packet.game;connected=true;attempts=0;pending=false;
   if(old!==game.id||game.phase!=='playing')rejoining=false;
   if(old!==game.id||latest&&latest.time>game.time+.15){
    latest=null;history=[];predicted=null;visualX=visualY=0;lastSection=-1;lastNotice='';
    if(old!==game.id){$('messages').replaceChildren();bubbles.clear();}
   }
   const root=$('messages');
   const present=new Set(Array.from(root.children,row=>row.dataset.id));
   for(const message of game.messages)if(message.id&&!present.has(message.id)){
    const row=el('li');row.dataset.id=message.id;row.append(el('strong',message.name),el('p',message.text));root.append(row);
   }
   if(game.paused)release();
   renderState();
  }else if(packet.type==='gym-frame')acceptFrame(packet);
  else if(packet.type==='gym-error'){pending=false;notice(packet.message);renderMenus();}
  else if(packet.type==='gym-chat'&&packet.gameId===game?.id)pushChat(packet.message);
  else voice.handle(packet);
 });
 peer.addEventListener('close',event=>{
  if(peer!==socket)return;
  connected=false;pending=false;rejoining=game?.phase==='playing';motionLog.length=0;ack=0;release();renderState();
  if([4002,4003].includes(event.code)){
   blockedSession=true;notice(event.reason||'Tu acceso a Gym Camila terminó.');return;
  }
  if(!game&&attempts>1)notice('Entra a Gym Camila desde una sesión activa de World.');
  if(game?.phase==='playing'||attempts<8)reconnectTimer=setTimeout(connect,Math.min(9000,650*2**Math.min(attempts++,4)));
 });
}
window.addEventListener('online',()=>{if(!blockedSession&&socket?.readyState===WebSocket.CLOSED)connect();});
connect();
