import {worldApiPath,worldSocketPath} from '../world-api-path.mjs';
import {worldIcon} from '../world-icons.mjs';
import {mountMariaVoice} from '../world-maria-voice-ui.mjs';
import {LoopingMusic} from '../world-music.mjs';
import {createStandingArena} from './arena-ui.mjs';
import {createStandingQuiz} from './quiz-ui.mjs';

const $=id=>document.getElementById(id);
const element=(tag,className,text)=>Object.assign(document.createElement(tag),{className,textContent:text??''});
const labels={closed:'Lobby cerrado',lobby:'Lobby abierto',playing:'En juego',finished:'Reto terminado',cancelled:'Reto cancelado'};
let game,socket,connecting=false,blocked=false,connected=false,pending,retry,noticeTimer,announceTimer;
let attempts=0,sound=true,serverOffset=0,quizPending,resyncId=0;
const arenaView=createStandingArena($('arena'));
const quizView=createStandingQuiz({root:$('quiz'),clock:$('quiz-clock'),compactClock:$('quiz-clock-compact'),
 round:$('quiz-round'),send:sendQuiz,serverNow:()=>Date.now()+serverOffset});
const music=new LoopingMusic({tracks:{tension:worldImageURL('last-grip/media/before-the-last-bell.mp3')}});
const art=name=>new URL('./art/'+name+'.webp',import.meta.url).href;
function worldImageURL(path){return new URL('../'+path,import.meta.url).href;}
const spoken=mountMariaVoice({container:$('arena-notices'),onError:text=>notice(text),onEnable:()=>setSound(true),
 onPlayback:syncMusic,showCaption:clip=>!clip.eventId?.startsWith('standing-intro:')});
$('staff').innerHTML=worldIcon('shield');
function setSound(value){
 sound=value;
 spoken.setEnabled(value);
 $('sound').innerHTML=worldIcon(value?'volume':'muted');
 $('sound').setAttribute('aria-pressed',String(value));
 $('sound').setAttribute('aria-label',value?'Silenciar sonido':'Activar sonido');
 arenaView.setMuted(!value);
 syncMusic();
 if(value)music.retry();
}
function syncMusic(){
 const playing=game?.phase==='playing';
 music.update(playing?'tension':null,{enabled:sound&&connected,speaking:spoken.speaking,visible:!document.hidden});
}
setSound(true);
$('sound').onclick=()=>{if(sound&&music.blocked)setSound(true);else setSound(!sound);};
document.addEventListener('pointerdown',event=>{
 if(sound&&music.blocked&&!event.target.closest('#sound'))music.retry();
});
function notice(text){$('notice').textContent=text;$('staff-note').textContent=text;}
function panel(id,open){
 $(id).hidden=!open;
 $(id==='direction'?'staff':'chat-button').setAttribute('aria-expanded',String(open));
}
$('staff').onclick=()=>{if(!$('direction').hidden)panel('direction',false);else{panel('chat',false);panel('direction',true);}};
function toggleChat(focus=false){
 if($('chat-button').hidden||$('chat-button').disabled)return;
 if(!$('chat').hidden){panel('chat',false);return;}
 panel('direction',false);
 panel('chat',true);
 if(focus)$('chat-text').focus();
}
$('chat-button').onclick=()=>toggleChat();
window.addEventListener('keydown',event=>{
 if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.key.toLowerCase()!=='t')return;
 if(event.target.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]')||$('chat-button').hidden)return;
 event.preventDefault();
 toggleChat(true);
});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>panel(b.dataset.close,false));
$('rules-button').onclick=()=>$('rules').showModal();
$('cancel').addEventListener('close',()=>{if($('cancel').returnValue==='cancel')send('cancel');});
$('return-home').onclick=()=>send('return');

function wire(msg){if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'standing',...msg}));}
function acknowledge(){clearTimeout(pending);pending=null;}
function send(action,extra={}){
 if(!connected||pending||!game)return false;
 notice('');
 wire({action,gameId:game.id,revision:game.revision,...extra});
 pending=setTimeout(()=>wire({action:'subscribe'}),3000);
 render();
 return true;
}
function clearQuizPending(){
 if(!quizPending)return;
 clearTimeout(quizPending.timer);
 quizPending=null;
}
function sendQuiz(action,extra){
 if(!connected||quizPending||!game||socket?.readyState!==WebSocket.OPEN)return false;
 notice('');
 quizPending={action,stage:game.quiz?.stage,questionId:game.quiz?.question?.id,
  timer:setTimeout(()=>{
   if(!quizPending)return;
   quizPending.requestId=++resyncId;
   wire({action:'subscribe',watching:game?.watching,gameId:game?.id,requestId:quizPending.requestId});
  },1400)};
 wire({action,gameId:game.id,revision:game.revision,...extra});
 return true;
}
for(const action of ['chat','announce']){
 $(action+'-form').addEventListener('submit',event=>{
  event.preventDefault();
  const input=$(action+'-text'),text=input.value.trim();
  if(text&&send(action,{text}))input.value='';
 });
}

function controls(id,items){
 const root=$(id),key=JSON.stringify(items);
 if(root.dataset.key!==key){
  root.dataset.key=key;
  root.replaceChildren(...items.map(([action,label,,,primary])=>{
   const button=element('button',primary?'primary':'',label);
   button.type='button';button.dataset.action=action;
   button.onclick=()=>{
    const extra=items.find(([a])=>a===action)?.[3];
    if(action==='cancel'&&game.phase==='playing'){$('cancel').returnValue='';$('cancel').showModal();}
    else send(action,extra);
   };
   return button;
  }));
 }
 [...root.children].forEach((button,i)=>{button.disabled=!connected||!!pending||!!items[i][2];});
}
function renderLobby(self){
 const open=game.phase==='lobby';
 const rows=[];
 if(game.staff&&!open)rows.push(['open','ABRIR LOBBY',false,{},true]);
 if(!game.staff&&!game.canReturn){
  if(self){rows.push(['ready',self.ready?'CANCELAR LISTO':'ESTOY LISTO',!open,{ready:!self.ready},true],['leave','SALIR DEL LOBBY',!open]);}
  else{
   if(open&&game.canJoin&&!game.watching&&!game.players.some(p=>p.characterId===game.characterId))rows.push(['join','ENTRAR AL LOBBY',!open,{},true]);
   if(open&&!game.watching)rows.push(['visit','ENTRAR COMO ESPECTADOR']);
  }
 }
 controls('actions',rows);
 controls('lobby-controls',game.staff&&open?[
  ['fillUsers','Completar con usuarios'],['fillBots','Completar con bots'],
  ['removeBots','Retirar bots',!game.players.some(p=>p.bot)],['start','Iniciar The Last Standing',game.players.length<2||game.players.some(p=>!p.ready||!p.connected),{},true]
 ]:[]);
 $('lobby-note').textContent=game.canReturn?'Regresa al refugio antes de volver a inscribirte.':!open?'El lobby todavía está cerrado.':self?'Ya tienes una plaza. Confirma cuando estés listo.':game.staff?'Prepara las plazas y comienza cuando estén todos.':game.watching?'Estás como espectador.':'Entra al lobby o acompaña el reto como espectador.';
 $('seats').replaceChildren(String(game.players.length)+' ',element('small','','/ '+game.capacity));
 const slots=$('slots'),key=JSON.stringify([game.players,open,game.staff]);
 if(slots.dataset.key!==key){
  slots.dataset.key=key;
  const entries=Array.from({length:game.capacity},(_,i)=>{
   const p=game.players[i],slot=element('article','slot');
   if(!p){slot.classList.add('empty');slot.append(element('span','',String(i+1).padStart(2,'0')),element('small','','PLAZA DISPONIBLE'));return slot;}
   slot.classList.add('occupied');
   if(p.id===game.self)slot.classList.add('self');
   if(p.ready)slot.classList.add('ready');
   const img=new Image();
   img.src=worldImageURL(['luciano','nacho'].includes(p.characterId)?'cast-apocalypse/'+p.characterId+'-portrait-f4e4bc.webp':'x-protocol/art/portraits/'+p.characterId+'-face.webp');img.alt='';img.decoding='async';
   img.onerror=()=>{img.onerror=null;img.src=art(p.characterId);};
   slot.append(img,element('strong','',p.name),element('small','',(p.bot?'BOT':p.id===game.self?'TÚ':p.connected?'PARTICIPANTE':'PLAZA RESERVADA')+(p.ready?' · LISTO':'')));
   if(game.staff&&open){const b=element('button','slot-remove');b.innerHTML=worldIcon('close');b.setAttribute('aria-label','Quitar a '+p.name);b.onclick=()=>send('remove',{target:p.id});slot.append(b);}
   return slot;
  });
  slots.replaceChildren(...entries);
 }
 slots.querySelectorAll('.slot-remove').forEach(b=>{b.disabled=!!pending||!connected;});
}

function renderChat(){
 const messages=game.messages||[],log=$('messages');
 if(log.dataset.last===messages.at(-1)?.id)return;
 log.dataset.last=messages.at(-1)?.id||'';
 log.replaceChildren(...messages.map(m=>{
  const row=element('li',m.announcement?'announcement':'');row.append(element('strong','',m.name),document.createTextNode(m.text));return row;
 }));
 log.scrollTop=log.scrollHeight;
}
function showAnnouncement(msg){
 clearTimeout(announceTimer);
 $('announcement-by').textContent=msg.name;$('announcement-text').textContent=msg.text;
 $('announcement').hidden=false;
 announceTimer=setTimeout(()=>{$('announcement').hidden=true;},Math.min(17000,5000+msg.text.length*45));
}
function render({resynced=false}={}){
 if(!game)return;
 const playing=game.phase==='playing';
 const showArena=playing||game.phase==='finished',open=game.phase==='lobby';
 const self=game.players.find(p=>p.id===game.self);
 const phaseText=playing?game.players.filter(p=>!p.eliminated).length+' en pie':labels[game.phase];
 const categoryText=playing?(game.quiz?.categoryName??(game.quiz?.phase===2?'Final':'')):'';
 if($('phase').textContent!==phaseText)$('phase').textContent=phaseText;
 if($('quiz-category-compact').textContent!==categoryText)$('quiz-category-compact').textContent=categoryText;
 $('lobby').hidden=showArena;$('arena').hidden=!showArena;
 if(open)arenaView.preload(game.players);
 if(showArena)arenaView.update(game);else $('announcement').hidden=true;
 quizView.update(showArena?game:{...game,quiz:null},{connected,pending:!!quizPending,resynced});
 syncMusic();
 if(!showArena)renderLobby(self);
 $('staff').hidden=!game.staff;
 if(!game.staff)panel('direction',false);
 $('return-home').hidden=!game.canReturn;$('return-home').disabled=!connected||!!pending;
 const chat=['playing','finished'].includes(game.phase)||open&&(self||game.watching||game.staff);
 $('chat-button').hidden=!chat;
 $('chat-button').disabled=!connected;
 if(!chat)panel('chat',false);
 renderChat();
 controls('staff-actions',!game.staff?[]:open?[['cancel','Cerrar lobby']]:playing?[
  ['cancel','Cancelar reto']
 ]:[['open','Abrir lobby',false,{},true]]);
 $('announce-form').hidden=!game.staff||!chat;
 for(const id of ['chat-form','announce-form'])$(id).querySelector('button').disabled=!connected||!!pending;
}
function disconnected(){
 clearTimeout(retry);acknowledge();clearQuizPending();connected=false;render();
 if(blocked)return;
 if(!noticeTimer)noticeTimer=setTimeout(()=>notice('Conexión interrumpida. Conservamos tu plaza.'),1500);
 retry=setTimeout(connect,Math.min(8000,350*2**Math.min(attempts++,5)));
}
async function connect(){
 if(blocked||connecting||[WebSocket.OPEN,WebSocket.CONNECTING].includes(socket?.readyState))return;
 connecting=true;clearTimeout(retry);
 try{
  const response=await fetch(worldApiPath('/world/last-standing/entry'),{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if([401,403].includes(response.status)){blocked=true;notice('Vuelve a iniciar sesión desde World.');return;}
  if(!response.ok)throw Error('El reto no está disponible.');
  const entry=await response.json();
  if(entry.needsSelection&&!entry.spectator){blocked=true;notice('Vuelve a World y selecciona tu personaje.');return;}
  const url=new URL(worldSocketPath('/world/live'),location.href);
  url.protocol=location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('zone',entry.zone||'base');
  if(entry.spectator)url.searchParams.set('standingViewer','1');
  if(game)url.searchParams.set('resume','1');
  const peer=socket=new WebSocket(url), timeout=setTimeout(()=>peer.close(),12000);
  peer.onmessage=({data})=>{
   if(socket!==peer)return;
   const m=JSON.parse(data);
   spoken.handle(m);
   if(m.type==='welcome')wire({action:'subscribe',watching:game?.watching,gameId:game?.id});
   if(m.type==='standing-state'){
    const next=m.game,quiz=next.quiz;
    if(!connected)notice('');
    if(Number.isFinite(next.serverTime)&&(!connected||game?.quiz?.deadline!==quiz?.deadline))serverOffset=next.serverTime-Date.now();
    const resynced=!!quizPending?.requestId&&m.requestId===quizPending.requestId;
    if(quizPending&&(quiz?.own?.submitted||quiz?.closed||quiz?.stage!==quizPending.stage||quiz?.question?.id!==quizPending.questionId||resynced))clearQuizPending();
    connected=true;attempts=0;clearTimeout(noticeTimer);noticeTimer=null;clearTimeout(timeout);acknowledge();
    game=next;
    if(game.phase==='lobby'&&sound)music.prepare('tension');
    render({resynced});
   }else if(m.type==='standing-chat'&&m.gameId===game?.id){
    if(m.message.userId===game.self){acknowledge();render();}
    game.messages=[...(game.messages||[]).slice(-49),m.message];renderChat();
    if(m.message.announcement&&['playing','finished'].includes(game.phase))showAnnouncement(m.message);
    else arenaView.bubble(m.message);
   }else if(m.type==='standing-error'){
    if(['answer','choose'].includes(m.action)||(!m.action&&quizPending)){clearQuizPending();quizView.onError(m.message,m.action);}
    else acknowledge();
    notice(m.message);render();
   }
   else if(m.type==='standing-return')location.assign(m.url);
  };
  peer.onclose=({code})=>{
   clearTimeout(timeout);if(peer!==socket)return;
   if([4002,4003].includes(code)){
    blocked=true;clearTimeout(noticeTimer);notice(code===4002?'World está abierto en otra pestaña.':'Vuelve a iniciar sesión en World.');
   }
   disconnected();
  };
 }catch{disconnected();}
 finally{connecting=false;}
}
window.addEventListener('online',connect);
document.addEventListener('visibilitychange',()=>{syncMusic();if(!document.hidden)connect();});
window.addEventListener('pagehide',()=>{quizView.destroy();music.destroy();spoken.destroy();});
connect();
