import {worldCharacter} from '../world-characters.mjs';

const asset = file => new URL('./art/'+file,import.meta.url).href;
const sound = {
 shout:new URL('../last-grip/media/fall-female.mp3',import.meta.url).href,
 splash:new URL('../audio/water-splash_1.wav',import.meta.url).href
};
const markers = {
 sent:['✓','Respuesta enviada'],
 correct:['✓','Respuesta correcta'],
 wrong:['×','Respuesta incorrecta'],
 missing:['–','Sin respuesta']
};

function node(tag, className){
 const element=document.createElement(tag);
 element.className=className;
 return element;
}

function landingAudio(){
 let context;
 let load;
 let muted=false;
 let samples;

 function unlock(){
  if(muted)return;
  const AudioEngine=window.AudioContext||window.webkitAudioContext;
  if(!AudioEngine)return;
  if(!context||context.state==='closed'){
   context=new AudioEngine();
   load=null;
   samples=null;
  }
  if(context.state!=='running')void context.resume().catch(()=>{});
  load??=Promise.all(Object.values(sound).map(async url=>{
   const response=await fetch(url);
   if(!response.ok)throw Error('Audio no disponible');
   return context.decodeAudioData(await response.arrayBuffer());
  })).then(files=>{samples=files;}).catch(()=>{load=null;});
 }

 // Safari requires that the first resume run inside a user gesture.
 window.addEventListener('pointerup',unlock,{passive:true,capture:true});
 window.addEventListener('keydown',unlock,true);
 window.addEventListener('pagehide',()=>{void context?.close().catch(()=>{});},{once:true});

 function play(index,pitch,volume){
  if(muted||document.hidden||!samples||context.state!=='running')return;
  const effect=context.createBufferSource();
  const gain=context.createGain();
  effect.buffer=samples[index];
  effect.playbackRate.value=pitch;
  gain.gain.value=volume;
  effect.connect(gain);
  gain.connect(context.destination);
  effect.onended=()=>{effect.disconnect();gain.disconnect();};
  effect.start();
 }

 return {
  setMuted(value){muted=!!value;if(!muted)unlock();},
  shout(characterId,group){play(0,worldCharacter(characterId)?.gender==='male'?.72:1,group>2?.18:.48);},
  splash(group){play(1,1,group>2?.16:.54);}
 };
}

function riverPositions(rows){
 return rows.flatMap(({x,y,scale},row)=>x.map((left,column)=>({
  x:left,y:y+(column%2?1.1:0),scale,row
 })));
}

const desktopPositions=riverPositions([
 {x:[19,39.5,60.5,81],y:33.5,scale:.77},
 {x:[13,32,50,68,87],y:57.5,scale:.9},
 {x:[9.5,29,50,71,90.5],y:82.5,scale:1}
]);
const narrowPositions=riverPositions([
 {x:[24,50,76],y:33,scale:.78},
 {x:[13,37.5,62.5,87],y:50,scale:.85},
 {x:[22,50,78],y:67,scale:.93},
 {x:[12.5,37.5,62.5,87.5],y:84,scale:1}
]);
const placement=[6,7,10,11,5,8,9,12,1,2,0,3,4,13];

export function createStandingArena(root){
 const platforms=root.querySelector('#platforms');
 const result=root.querySelector('#result');
 const audio=landingAudio();
 let gameId;
 let rosterKey;
 const playedEvents=new Set();
 const lanes=new Map();
 const artCache=new Map();
 root.classList.add('standing-arena');

 function warm(file){
  if(artCache.has(file))return;
  const image=new Image();
  image.src=asset(file);
  artCache.set(file,image);
  if(image.decode)void image.decode().catch(()=>artCache.delete(file));
 }
 function preload(players){
  for(const player of players)warm(player.characterId+'.webp');
 }
 warm('river.webp');
 warm('platform-river.webp');

 function createLane(player,index){
  const lane=node('li','standing-lane');
  const platform=node('div','standing-structure');
  const actor=node('div','standing-actor');
  const body=node('div','standing-body');
  const sprite=node('img','standing-sprite');
  const label=node('span','standing-label');
  const name=node('span','standing-name');
  const mark=node('span','standing-answer-status');
  const bubble=node('p','standing-bubble');
  const spray=node('i','standing-spray');
  lane.dataset.player=player.id;
  lane.dataset.motion='standing';
 const position=placement[index];
 for(const [prefix,layout] of [['',desktopPositions],['touch-',narrowPositions]]){
  const {x,y,scale,row}=layout[position];
  lane.style.setProperty('--'+prefix+'x',x+'%');
  lane.style.setProperty('--'+prefix+'y',y+'%');
  lane.style.setProperty('--'+prefix+'scale',String(scale));
  lane.style.setProperty('--'+prefix+'depth',String(row+2));
 }
  lane.style.setProperty('--sway-delay',(-index*.31)+'s');
  lane.style.setProperty('--sway-speed',(3.05+index%5*.26)+'s');
  lane.style.setProperty('--water-side',index%2===0?'1':'-1');
  sprite.src=asset(player.characterId+'.webp');
  sprite.alt='';
  sprite.decoding='async';
  sprite.draggable=false;
  name.textContent=player.name;
  mark.hidden=true;
  bubble.hidden=true;
  spray.setAttribute('aria-hidden','true');
  platform.setAttribute('aria-hidden','true');
  label.append(mark,name);
  body.append(sprite);
  actor.append(body,label,bubble);
  lane.append(platform,spray,actor);
  return {lane,actor,mark,bubble,player,fallTimer:0,splashTimer:0,shoutTimer:0,bubbleTimer:0};
 }

 function reset(players){
  for(const entry of lanes.values()){
   clearTimeout(entry.fallTimer);
   clearTimeout(entry.splashTimer);
   clearTimeout(entry.shoutTimer);
   clearTimeout(entry.bubbleTimer);
  }
  lanes.clear();
  platforms.replaceChildren(...players.map((player,index)=>{
   const entry=createLane(player,index);
   lanes.set(player.id,entry);
   return entry.lane;
  }));
 }

 function fall(entry,index,group){
  const delay=index*85;
  entry.lane.dataset.motion='falling';
  entry.lane.style.setProperty('--fall-delay',delay+'ms');
  entry.shoutTimer=setTimeout(()=>audio.shout(entry.player.characterId,group),delay);
  entry.splashTimer=setTimeout(()=>audio.splash(group),delay+590);
  entry.fallTimer=setTimeout(()=>{entry.lane.dataset.motion='water';},delay+735);
 }

 function update(game){
  const players=(game.players||[]).slice(0,placement.length);
  const newGame=game.id!==gameId;
  if(newGame){
   gameId=game.id;
   rosterKey=null;
   playedEvents.clear();
  }
  // The roster is fixed once a match starts. Snapshots only update status.
  const key=players.map(player=>player.id+':'+player.characterId).join(',');
  if(key!==rosterKey){
   rosterKey=key;
   reset(players);
  }
  const event=game.quiz?.event;
  const landing=event?.eliminated;
  const eventId=event?.id??JSON.stringify(landing);
  const age=event?.at==null?0:(game.serverTime??Date.now())-event.at;
  const animate=Array.isArray(landing)&&!playedEvents.has(eventId)&&age<1900&&(!newGame||game.quiz?.stage==='fall');
  if(event&&Array.isArray(landing))playedEvents.add(eventId);
  const cut=animate?new Map(landing.map((id,index)=>[id,index])):null;
  const belowCut=new Set(game.quiz?.results?.filter(row=>row.qualified===false).map(row=>row.id));

  for(const player of players){
   const entry=lanes.get(player.id);
   entry.lane.classList.toggle('standing-below-cut',belowCut.has(player.id));
   if(player.eliminated&&entry.lane.dataset.motion==='standing'){
    if(cut?.has(player.id))fall(entry,cut.get(player.id),landing.length);
    else entry.lane.dataset.motion='water';
   }
   const response=game.quiz?.submissions?.[player.id];
   const openQuestion=game.quiz?.stage==='question'&&!game.quiz.closed;
   const marker=openQuestion?(response==='sent'?'sent':null):response;
   const status=markers[marker];
   const markerKey=status?marker:'';
   if(entry.mark.dataset.status!==markerKey){
    entry.mark.dataset.status=markerKey;
    entry.mark.hidden=!status;
    if(status){
     entry.mark.textContent=status[0];
     entry.mark.title=status[1];
     entry.mark.setAttribute('aria-label',status[1]);
    }
   }
   entry.lane.classList.toggle('standing-winner',player.id===game.winner);
  }
  if(result){
   const winner=lanes.get(game.winner)?.player;
   result.hidden=!winner;
   result.textContent=winner?'Ganó '+winner.name+' · Último en pie':'';
  }
 }

 function bubble(message){
  if(!message||typeof message.text!=='string')return;
  const entry=lanes.get(message.userId??message.id)
   ||Array.from(lanes.values()).find(item=>item.player.name===message.name);
  if(!entry)return;
  clearTimeout(entry.bubbleTimer);
  entry.bubble.textContent=message.text;
  entry.bubble.hidden=false;
  entry.lane.classList.add('standing-chatting');
  entry.bubbleTimer=setTimeout(()=>{
   entry.bubble.hidden=true;
   entry.lane.classList.remove('standing-chatting');
  },Math.min(8500,3900+message.text.length*32));
 }

 return {update,preload,bubble,setMuted:audio.setMuted};
}
