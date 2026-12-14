import {worldAtlasUrl,avatarRevision} from './world-avatar-url.mjs';
import {worldCharacter} from './world-characters.mjs';
import {pajamaArt} from './world-wardrobe.mjs';
import {MariaMotion} from './maria-motion.mjs';
import {THERMAL_OUTFITS,thermalOutfit} from './world-thermal-outfits.mjs';
import {paintPregnancyWalk,WorldBabies} from './world-family-motion.mjs';
import {sanitationImage} from './world-sanitation.mjs';
import {clinicActorAsset,paintClinicActor,paintClinicChair} from './clinic-motion.mjs';
import {WorldPets} from './world-pets.mjs';
import {paintSpeechBubble} from './world-speech-bubbles.mjs';
import {paintFishingGear} from './world-fishing-art.mjs';
import {sleepPoseBounds,paintSleepingPose} from './world-sleep-art.mjs';
import {CURRENT_CAST_IDS} from './world-character-policy.mjs';
import {paintSurvival} from './world-survival-art.mjs';
import {drawShelterFlock} from './world-shelter-flock-art.mjs';
import {drawShelterSupply} from './world-shelter-icons.mjs';
import {SEATED_ART,paintSeatedPose,seatedAtlasOrigin,seatedNameTop,usesSeatedArt} from './world-seated-art.mjs';
import {spriteMirror} from './world-cast-proportions.mjs';
import {actorWorldHeight,actorVisibleBounds} from './world-actor-layout.mjs';
import {paintSwimmingPose} from './world-swimming-art.mjs';
import {paintEnvironment} from './world-environment-art.mjs';
import {frontCameraTarget} from './front-world.mjs';
import {seatPosition} from './world-interactions.mjs';
import {objectAction} from './world-interactions.mjs';
import {WorldHostRig} from './host-rig.mjs';
import {CartoonWorldArt as PolarWorldArt} from './cartoon-world.mjs';
import {POLAR_DECOR} from './polar-layout.mjs';
import {BonjuApocalypsePresenter} from './bonju-apocalypse-presenter.mjs';
import {WORLD_MAPS} from './world-maps.mjs';
import {WorldCamera,directedShot,introTime} from './world-camera.mjs';
const INK='#122c40',Y=.62;
function poly(c,p,color,stroke=INK,width=3){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();if(color){c.fillStyle=color;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineJoin='round';c.stroke();}}
function box(c,x,y,w,h,color,stroke=INK,r=0){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke();}}
function line(c,points,color=INK,width=3){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();}
function oval(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
function label(c,title,x,y,width){const w=width||Math.max(100,title.length*9+26);box(c,x-w/2,y,w,31,'#f8dda4',INK,2);c.fillStyle=INK;c.font='800 20px "World Condensed",sans-serif';c.textAlign='center';c.fillText(title,x,y+23,w-10);}
const reactionFrame={clap:14,laugh:16,surprise:17,angry:18,nervous:19,no:20,celebrate:21,sad:22,farewell:23};
export function proneState(player){return player.life?.status==='dead'||player.state==='dead'?'dead':player.life?.status==='fainted'||player.state==='fainted'?'fainted':['sleep','sleeping'].includes(player.state)||player.sleeping?'sleep':null;}
function lifeMarker(c,p,height,time,reduced){const prone=proneState(p),x=p.x,y=p.y*Y;if(prone==='sleep'){c.save();c.fillStyle='#ede3c4';c.strokeStyle='#342c26';c.lineWidth=3;c.font='700 '+Math.max(14,height*.105)+'px "World Condensed",sans-serif';c.textAlign='center';const bob=reduced?0:Math.sin(time*1.6)*height*.015;c.strokeText('Zzz',x+height*.32,y-height*.38+bob);c.fillText('Zzz',x+height*.32,y-height*.38+bob);c.restore();}else if(prone==='fainted'){c.save();c.fillStyle='#e8c37e';for(let i=0;i<3;i++){const a=i*Math.PI*2/3+(reduced?0:time),sx=x+Math.cos(a)*height*.12,sy=y-height*.34+Math.sin(a)*height*.03;oval(c,sx,sy,height*.016,height*.012,'#e8c37e');}c.restore();}else if(!prone&&p.life?.vomitUntil>time*1000){c.save();const phase=reduced?.5:(time*1.7)%1,face=p.facing===-1?-1:1;for(let i=0;i<4;i++){const t=(phase+i*.22)%1;c.globalAlpha=.6*(1-t);oval(c,x+face*height*(.10+t*.26),y-height*(.72-t*.42),height*.014,height*.024,'#9aa46b');}c.restore();}}
async function loadAvatarImage(url,priority='auto'){
 const image=new Image();
 image.fetchPriority=priority;
 if(image.decode){image.src=url;await image.decode();}
 else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});
 return image;
}
export class AvatarBank{
 constructor(lite=false){this.lite=lite;this.mariaMotion=new MariaMotion();this.clinicCache=new Map();this.cache=new Map();this.queue=[];this.pending=new Set();this.loading=0;this.retryAfter=new Map();this.stills=new Map();this.stillQueue=[];this.loadingStills=0;this.seatedCache=new Map();this.seatedPending=new Set();this.sleepCache=new Map();this.sleepPending=new Set();}
 getClinic(id,care){const src=id==='clinic-chair'?'/juegos/clinic/art/patient-chair-v1.webp':clinicActorAsset(id,care);if(!src)return null;if(this.clinicCache.has(src))return this.clinicCache.get(src);const image=new Image();this.clinicCache.set(src,null);image.onload=()=>this.clinicCache.set(src,image);image.onerror=()=>{};image.src=src;return null;}
 getSeated(id){const meta=SEATED_ART[id];if(!meta)return null;const cached=this.seatedCache.get(id);if(cached)return cached;if(!this.seatedPending.has(id)&&!(this.retryAfter.get('seat:'+id)>Date.now())){this.seatedPending.add(id);const im=new Image();im.src=meta.image+((id==='luciano'||id==='nacho')?'?v='+avatarRevision(id):'');Promise.resolve(im.decode?im.decode():new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;})).then(()=>this.seatedCache.set(id,im)).catch(()=>this.retryAfter.set('seat:'+id,Date.now()+10000)).finally(()=>this.seatedPending.delete(id));}return null;}
 getSleep(id,clothing){if(!CURRENT_CAST_IDS.includes(id))return null;const pajamas=clothing==='pajamas'&&pajamaArt(id),key=pajamas?id+'~pajamas':id;const cached=this.sleepCache.get(key);if(cached)return cached;if(!this.sleepPending.has(key)&&!(this.retryAfter.get('sleep:'+key)>Date.now())){this.sleepPending.add(key);const im=new Image();const revised=id==='luciano'||id==='nacho';im.src=pajamas?pajamas.sleep+(revised?'?v='+avatarRevision(id):''):id==='isabel'?'/juegos/cast-apocalypse/isabel-sleep-v2.webp':'/juegos/cast-apocalypse/'+id+'-sleep.png?v='+(revised?avatarRevision(id):'sleep-20261030-2');Promise.resolve(im.decode?im.decode():new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;})).then(()=>{if(pajamas)im.worldSleepBounds={x:0,y:0,width:im.width,height:im.height};this.sleepCache.set(key,im);}).catch(()=>this.retryAfter.set('sleep:'+key,Date.now()+10000)).finally(()=>this.sleepPending.delete(key));}return null;}
 get(id,clothing,remote=false){
  const lite=this.lite||remote;
  const outfit=clothing==='pajamas'?pajamaArt(id):thermalOutfit(id,clothing);
  const key=id+(outfit?(clothing==='pajamas'?'~pajamas':'~thermal'):'')+(remote&&!this.lite?'~lite':'');
  const hit=this.cache.get(key);
  if(hit){this.cache.delete(key);this.cache.set(key,hit);return hit;}
  if(!this.pending.has(key)&&!(this.retryAfter.get(key)>Date.now())){
   const revision=(id==='luciano'||id==='nacho')?'?v='+avatarRevision(id):'';
   const url=outfit?(lite?outfit.lite:outfit.atlas)+revision:worldAtlasUrl(id,lite);
   this.pending.add(key);
   const request={key,url,priority:remote?'auto':'high'};
   if(remote)this.queue.push(request);else this.queue.unshift(request);
   void this.pump();
  }
  return null;
 }
 async pump(){
  if(this.loading>=2)return;
  this.loading++;
  try{
   while(this.queue.length){
    const {key,url,priority}=this.queue.shift();
    try{
     const image=await loadAvatarImage(url,priority);
     this.cache.set(key,image);this.retryAfter.delete(key);
     if(this.cache.size>22)this.cache.delete(this.cache.keys().next().value);
    }catch{this.retryAfter.set(key,Date.now()+10000);}
    finally{this.pending.delete(key);}
   }
  }finally{this.loading--;}
 }
 async pumpStills(){
  if(this.loadingStills>=2)return;
  this.loadingStills++;
  try{
   while(this.stillQueue.length){
    const {url,priority}=this.stillQueue.shift();
    try{this.stills.set(url,await loadAvatarImage(url,priority));}
    catch{this.stills.delete(url);this.retryAfter.set(url,Date.now()+10000);}
   }
  }finally{this.loadingStills--;}
 }
 still(url,remote=false){
  if(!url)return null;
  if(!this.stills.has(url)&&!(this.retryAfter.get(url)>Date.now())){
   this.stills.set(url,null);
   const request={url,priority:remote?'low':'auto'};
   if(remote)this.stillQueue.push(request);else this.stillQueue.unshift(request);
   void this.pumpStills();
  }
  return this.stills.get(url);
 }
 draw(c,p,height,time,bed,remote=false){if(p.clinicPose){const pose=this.getClinic(p.characterId,p.clinicPose);if(pose&&(p.clinicPose.role==='patient'||p.clinicPose.kind==='psychology'))paintClinicChair(c,this.getClinic('clinic-chair'),{x:p.x,floor:p.y*Y,height:height*.78});if(pose&&paintClinicActor(c,pose,{x:p.x,floor:p.y*Y,height:height*(p.clinicPose.role==='patient'||p.clinicPose.kind==='psychology'?.78:1),nurse:p.clinicPose.role==='nurse'&&p.characterId==='isabel',time,reduced:this.reducedMotion,performing:p.clinicPose.step===1}))return true;}const prone=proneState(p);if(prone==='dead'&&p.life?.corpse===false)return true;if(['sleep','dead'].includes(prone)&&CURRENT_CAST_IDS.includes(p.characterId)){const sleeping=this.getSleep(p.characterId,prone==='sleep'?p.clothing:undefined);if(sleeping){const rest=paintSleepingPose(c,p,height,sleeping,bed,time,this.reducedMotion);if(prone==='sleep')lifeMarker(c,{...p,x:rest.x+rest.width*(p.characterId==='nacho'?(rest.flip ? .82 : .18):p.characterId==='isabel'?(rest.flip ? .18 : .82):.65)-height*.32,y:(rest.y+height*.30)/Y},height,time,this.reducedMotion);return true;}}const seated=p.state==='sit',alignedSeat=seated&&!prone&&bed?.alignSeatPose,settled=!p.action||time*1000-p.actionAt>=550;const coat=thermalOutfit(p.characterId,p.clothing);if(!coat&&p.clothing!=='pajamas'&&paintPregnancyWalk(c,p,height,time,{groundScale:Y,reduced:this.reducedMotion}))return true;const im=this.get(p.characterId,p.clothing,remote);if(!prone&&this.mariaMotion.draw(c,p,height,time,{atlas:im,lite:this.lite,reduced:this.reducedMotion}))return true;if(!im){
 const outfit=p.clothing==='pajamas'?pajamaArt(p.characterId):coat;
 const still=this.still(outfit?.image||worldCharacter(p.characterId)?.previewImage,remote);
 if(!still)return false;
 const w=height*still.width/still.height;
 c.save();c.translate(p.x,p.y*Y-(p.z||0));c.scale(spriteMirror(p.facing),1);c.drawImage(still,-w/2,-height,w,height);c.restore();return true;
}if(p.swimming&&!prone&&!coat){const swim=(p.characterId==='luciano'||p.characterId==='nacho')&&this.still('/juegos/last-grip/media/'+p.characterId+'-swim.png');
paintSwimmingPose(c,p,height,im,time,this.reducedMotion,swim);return true;}if(seated&&!prone&&settled&&usesSeatedArt(p)){const pose=this.getSeated(p.characterId);if(pose&&paintSeatedPose(c,p,height,pose,time,this.reducedMotion)){lifeMarker(c,p,height,time,this.reducedMotion);return true;}}let frame=p.moving?Math.floor(p.walk/(Math.PI*2)*8)%8:seated?9:8;if(!p.grounded&&p.z>5)frame=p.z>45?13:12;if(p.talking&&!p.moving&&p.grounded)frame=(seated?24:10)+Math.floor(time*7)%2;if(p.reaction&&!p.moving&&p.grounded&&time*1000-p.reactionAt<3500){frame=seated?({clap:26,laugh:27,surprise:28,angry:29,celebrate:30,sad:31}[p.reaction]||9):reactionFrame[p.reaction]+(p.reaction==='clap'?Math.floor(time*8)%2:0);}if(['sit','stand'].includes(p.action)&&time*1000-p.actionAt<550){const t=Math.max(0,Math.min(1,(time*1000-p.actionAt)/550));frame=32+Math.round((p.action==='sit'?t:1-t)*7);if(p.actionFrom)p={...p,x:p.actionFrom.x+(p.x-p.actionFrom.x)*t,y:p.actionFrom.y+(p.y-p.actionFrom.y)*t};}if(prone)frame=8;else if(p.life?.vomitUntil>time*1000)frame=17;const fw=im.width/8,fh=im.height/5,scale=height/180,facing=p.facing===-1?-1:1,at=prone==='sleep'?p.actionAt:p.life?.at,progress=prone?(this.reducedMotion||!at?1:Math.max(0,Math.min(1,(time*1000-at)/(prone==='sleep'?600:350)))):0;const seatOrigin=alignedSeat&&settled?seatedAtlasOrigin(p,height,fw,fh):null;c.save();c.translate(seatOrigin?.x??p.x-facing*height*.43*progress,seatOrigin?.y??p.y*Y-(p.z||0)-height*.15*progress);if(prone)c.rotate(facing*Math.PI/2*progress);c.scale(spriteMirror(facing),1);const bob=!prone&&p.reaction==='laugh'?Math.sin(time*15)*2:0;if(prone==='dead')c.globalAlpha*=.82;c.drawImage(im,frame%8*fw,Math.floor(frame/8)*fh,fw,fh,-100*fw/fh*scale,-194*scale+bob,200*fw/fh*scale,200*scale);c.restore();lifeMarker(c,p,height,time,this.reducedMotion);if(p.activity==='pray'){c.save();const glow=c.createRadialGradient(p.x,p.y*Y-height*.45,0,p.x,p.y*Y-height*.45,height*.7);glow.addColorStop(0,'#ffd88e20');glow.addColorStop(1,'#ffd88e00');c.fillStyle=glow;c.fillRect(p.x-height,p.y*Y-height*1.2,height*2,height*1.5);for(let i=0;i<4;i++){const phase=this.reducedMotion?.5:(time*.23+i*.25)%1;c.globalAlpha=(1-phase)*.6;c.fillStyle='#ffdc9a';c.beginPath();c.arc(p.x+Math.sin(i*4)*height*.15,p.y*Y-height*(.12+phase*.9),height*.007,0,Math.PI*2);c.fill();}c.restore();}if(p.activity==='fish')paintFishingGear(c,p,height,time,this.reducedMotion);return true;}
}
const scenePropCache=new WeakMap();
function sceneProps(map){
 const cached=scenePropCache.get(map);
 if(cached?.source===map.props&&cached.length===map.props.length&&cached.revision===map.interactionRevision)return cached;
 const props=map.illustration?map.props:[...map.props,...(POLAR_DECOR[map.id]||[])];
 const expanded=props.flatMap(p=>p.seats&&!p.painted&&!p.sleepBed&&!p.sanitation&&!p.shelterFurniture
  ?p.seats.map((seat,slot)=>({...p,id:p.id+':'+slot,type:'chair',seats:undefined,art:'councilChair',artWidth:155,w:155,h:0,x:seat.x,y:seat.y,flipX:seat.facing===-1,label:undefined}))
  :p);
 const result={source:map.props,length:map.props.length,revision:map.interactionRevision,
  items:expanded.map(prop=>({depth:prop.type==='rug'?-100:prop.y+prop.h*.15,prop})),
  seats:new Map(map.props.map(prop=>[prop.id,prop]))};
 scenePropCache.set(map,result);
 return result;
}

export class WorldScene{
 constructor(canvas,{quality,onPlayer}={}){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.quality=quality||globalThis.XpeditionPerformance;this.camera=new WorldCamera();this.bank=new AvatarBank(this.quality.lite);this.zone='base';this.players=[];this.bubbles=new Map();this.hostRig=new WorldHostRig();this.pets=new WorldPets();this.babies=new WorldBabies();this.art=new PolarWorldArt();this.bonjuRig=new BonjuApocalypsePresenter();this.time=0;this.onPlayer=onPlayer;this.setSize();}
 setSize(){const h=this.quality.renderHeight,r=this.canvas.getBoundingClientRect(),ratio=r.width>0&&r.height>0?r.width/r.height:16/9;this.cssHeight=r.height||675;this.height=675;const width=this.height*ratio;if(this.width!==width)this.camera.ready=false;this.width=width;this.canvas.width=Math.round(h*ratio);this.canvas.height=h;}
 setZone(id){this.route=[];this.zone=id;this.camera.ready=false;this.bubbles.clear();}
 bubble(m){this.bubbles.set(m.userId,{...m,until:m.created+Math.max(11000,Math.min(18000,String(m.text||'').length*75))});}
 draw(time,dt,{selfId,ceremony,overview=false}={}){
  const c=this.ctx,w=this.width,h=this.height,map=WORLD_MAPS[overview?'base':this.zone],self=this.players.find(p=>p.userId===selfId),shot=!overview&&this.zone==='eliminacion'?directedShot(ceremony,this.players,time):null,night=!!shot;if(shot&&shot.zoom<=1)shot.zoom*=Math.min(1,w/1000);
  c.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);this.art.backdrop(c,w,h,time/1000,map,this.camera.x,night);
  const target=map.projection==='front'&&!this.focus?frontCameraTarget(map,w,h,self,shot):overview?(this.focus||{x:map.width/2,y:map.height*Y/2,zoom:Math.min(w/(map.width+320),h/(map.height*Y+320))}):shot||this.focus||{x:self?.x||map.spawn[0],y:(self?.y||map.spawn[1])*Y-(['interior','studio'].includes(map.sky)?200:165),zoom:map.defaultZoom||(map.avatarHeight>150?.8:.88)};if(map.projection!=='front'&&map.illustration&&!overview&&!this.focus&&!shot){target.zoom=Math.max(target.zoom,w/map.illustration.width,h/map.illustration.height);const hx=w/(2*target.zoom),hy=h/(2*target.zoom);target.x=Math.max(hx,Math.min(map.illustration.width-hx,target.x));target.y=Math.max(hy,Math.min(map.illustration.height-hy,target.y));}this.camera.update(target,dt,this.quality.reducedMotion);c.save();c.translate(w/2,h/2);c.scale(this.camera.zoom,this.camera.zoom);c.translate(-this.camera.x,-this.camera.y);this.art.ground(c,map,time/1000,night);
  if(!overview)drawShelterFlock(c,map,time,this.survival,this.quality.reducedMotion);
  if(!overview&&this.route?.length&&self){c.save();c.strokeStyle='#e9b061cc';c.lineWidth=3/this.camera.zoom;c.setLineDash([3/this.camera.zoom,12/this.camera.zoom]);c.lineCap='round';c.beginPath();c.moveTo(self.x,self.y*Y);for(const p of this.route)c.lineTo(p.x,p.y*Y);c.stroke();const end=this.route.at(-1);c.setLineDash([]);c.beginPath();c.ellipse(end.x,end.y*Y,8,4,0,0,Math.PI*2);c.stroke();c.restore();}
  const camera=this.camera;
  const halfWidth=(w/2+320)/camera.zoom,halfHeight=(h/2+320)/camera.zoom;
  const visible=(x,y)=>Math.abs(x-camera.x)<halfWidth&&Math.abs(y*Y-camera.y)<halfHeight;
  if(!overview&&map.wayfinding){c.save();c.font='700 22px "World Condensed",sans-serif';c.textAlign='center';c.fillStyle='#f2d5a1';c.strokeStyle='#28160d';c.lineWidth=5;c.lineJoin='round';for(const marker of map.wayfinding){const text=(marker.direction<0?'‹ ':'')+marker.label+(marker.direction>0?' ›':''),x=marker.x*map.width,y=marker.y*map.height*Y;c.strokeText(text,x,y);c.fillText(text,x,y);}c.restore();}
  if(map.memorials){c.save();c.textAlign='center';c.font='600 18px "World Condensed",sans-serif';c.fillStyle='#edddc5';c.strokeStyle='#15120fe8';c.lineWidth=5;c.lineJoin='round';for(const p of map.props.filter(p=>p.memorial&&p.painted)){const words=p.memorial.name.split(' '),lines=[''];for(const word of words){if((lines.at(-1)+' '+word).trim().length>20&&lines.at(-1))lines.push(word);else lines[lines.length-1]=(lines.at(-1)+' '+word).trim();}const bottom=p.y*Y-17;for(const [i,line]of lines.entries()){const y=bottom-(lines.length-1-i)*20;c.strokeText(line,p.x,y);c.fillText(line,p.x,y);}}c.restore();}
  this.bank.reducedMotion=this.quality.reducedMotion;
  const {items:propItems,seats}=sceneProps(map);
  const items=propItems.filter(({prop})=>visible(prop.x,prop.y));
  if(!overview)for(const p of this.players)if(!(proneState(p)==='dead'&&p.life?.corpse===false)&&visible(p.x,p.y)){
   items.push({depth:proneState(p)==='sleep'?(seats.get(p.seatId)?.y??p.y)+25:p.y,player:p});
  }
  if(map.id==='eliminacion')items.push({depth:map.presenter?.y||1460,bonju:true});items.sort((a,b)=>a.depth-b.depth);
  let markedPlanks;
  for(const item of items){if(item.prop){if(item.prop.shelterSupply==='planks'){if(!overview)markedPlanks=item.prop;}else if(item.prop.shelterSupply){drawShelterSupply(c,item.prop,{active:!overview&&(this.activeObject===item.prop.id||this.hoverObject===item.prop.id)});}else this.art.draw(c,{...item.prop,...(item.prop.sanitation?{imageUrl:sanitationImage(this.objectStates?.[item.prop.id]?.state)}:{}),unlit:this.objectStates?.[item.prop.id]?.lit===false},time/1000,{labels:!overview&&!item.prop.portal&&(!item.prop.survival||item.prop.survival.kind==='garden'||item.prop.survival.id==='filter'),shared:this.survival,reducedMotion:this.quality.reducedMotion});if(!overview&&item.prop.id===this.activeObject&&!item.prop.seats){c.strokeStyle='#d9ad7188';c.lineWidth=1.2/this.camera.zoom;c.beginPath();c.ellipse(item.prop.x,item.prop.y*Y+10,Math.min(28,item.prop.w*.3+6),7,0,0,Math.PI*2);c.stroke();}}else if(item.bonju)this.drawBonju(c,time,ceremony);else {const p=item.player,dialogue=ceremony?.dialogue,height=actorWorldHeight(map,p.characterId);p.talking=dialogue?.userId===p.userId&&dialogue.until>time||this.bubbles.get(p.userId)?.until>time;if(proneState(p)!=='sleep'&&!p.swimming)oval(c,p.x,p.y*Y,proneState(p)?height*.43:20,proneState(p)?10:6,'#100e0c55');this.pets.draw(c,p,height,time/1000,{zone:this.zone});this.babies.draw(c,p,height,time/1000,{zone:this.zone,groundScale:Y,reduced:this.quality.reducedMotion});const seat=seats.get(p.seatId),drawn=this.bank.draw(c,p,height,time/1000,seat,!!selfId&&p.userId!==selfId);if(!drawn){c.fillStyle='#638699';c.font='16px sans-serif';c.textAlign='center';c.fillText('…',p.x,p.y*Y-30);}c.font='700 14px system-ui';c.textAlign='center';const rest=['sleep','dead'].includes(proneState(p))&&this.bank.sleepCache.has(p.characterId+(proneState(p)==='sleep'&&p.clothing==='pajamas'&&pajamaArt(p.characterId)?'~pajamas':''))?sleepPoseBounds(p,height,this.bank.sleepCache.get(p.characterId+(proneState(p)==='sleep'&&p.clothing==='pajamas'&&pajamaArt(p.characterId)?'~pajamas':'')),seat):null,nameX=rest?rest.x+rest.width*.48:p.x;const name=p.name+(p.status==='eliminated'?' · espectador':''),seatName=p.state==='sit'&&seat?.alignSeatPose?seatedNameTop(p,height):null,ny=rest?rest.y-34:seatName??p.y*Y-(p.z||0)-height*(proneState(p)?.32:p.swimming?.44:p.state==='sit'?.75:1)-30,nw=c.measureText(name).width+24;box(c,nameX-nw/2,ny,nw,26,'#24190fee','#9c7546',7);c.fillStyle=p.userId===selfId?'#ffe178':'#f0f8ff';c.fillText(name,nameX,ny+18);if(p.team){c.font='11px system-ui';c.fillStyle='#ade4ef';c.fillText(p.team,nameX,ny-5);}}}
  c.restore();
  if(!['interior','studio','cave','apocalypse'].includes(map.sky)){c.fillStyle='#f2fbff';c.globalAlpha=.4;for(let i=0;i<(this.quality.lite?7:22);i++){const x=(i*117+time/90)%w,y=(i*73+time/65)%(h+20);c.fillRect(x,y,i%3?2:4,2);}c.globalAlpha=1;}
  if(night){c.globalAlpha=.025+(ceremony?.phase==='intro'?Math.max(0,Math.min(1,(introTime(ceremony,time)-32)/6))*.13:.1);c.fillStyle='#06162e';c.fillRect(0,0,w,h);c.globalAlpha=1;c.fillStyle='#08121c';c.fillRect(0,0,w,30);c.fillRect(0,h-30,w,30);c.fillStyle='#d8eaf1';c.font='700 14px "World Condensed",sans-serif';c.textAlign='left';c.fillText(shot.label||'EL CONSEJO',35,21);if(ceremony?.paused){c.textAlign='right';c.fillStyle='#ffdb7b';c.fillText('CEREMONIA EN PAUSA',w-35,21);}}
  paintEnvironment(c,w,h,{environment:this.environment,map,camera:this.camera,time,lite:this.quality.lite,balanced:this.quality.tier==='balanced',reducedMotion:this.quality.reducedMotion});
  paintSurvival(c,w,h,{shared:this.survival,map,camera:this.camera,players:this.players,time,environment:this.environment,lite:this.quality.lite});
  if(markedPlanks){
   c.save();
   c.translate(w/2,h/2);c.scale(this.camera.zoom,this.camera.zoom);c.translate(-this.camera.x,-this.camera.y);
   drawShelterSupply(c,markedPlanks);
   c.restore();
  }
  if(map.provisionalArtwork){c.save();c.font='600 11px system-ui';c.textAlign='left';c.fillStyle='#16110cbb';c.fillRect(14,h-38,285,24);c.fillStyle='#e7c498';c.fillText('CABINA · ILUSTRACIÓN PROVISIONAL',24,h-22);c.restore();}
  if(!overview)for(const [id,b]of this.bubbles){
   if(b.until<time){this.bubbles.delete(id);continue;}
   const p=this.players.find(p=>p.userId===id);if(!p)continue;
   const height=actorWorldHeight(map,p.characterId),bed=seats.get(p.seatId),image=this.bank.sleepCache.get(p.characterId),rest=proneState(p)==='sleep'&&image?sleepPoseBounds(p,height,image,bed):null,
    top=rest?rest.y:actorVisibleBounds(p,height).top,x=rest?rest.x+rest.width*.48:p.x,
    anchor=this.camera.project(x,(top-38)/Y,0,w,h);
   if(anchor.x<-100||anchor.x>w+100||anchor.y<-200||anchor.y>h+100)continue;
   this.drawBubble(c,b.text,anchor.x,anchor.y);
  }
  this.time=time;
 }
 drawBubble(c,text,x,y){return paintSpeechBubble(c,text,{x,y,width:this.width,height:this.height,cssScale:this.cssHeight/this.height});}
 drawBonju(c,time,s){const id=s?.presenter||'bonju',map=WORLD_MAPS[this.zone],p=map.presenter||{x:1800,y:1460,z:35,height:240},talking=s?.dialogue?.userId===id&&s.dialogue.until>time,animation=talking?s.dialogue.animation:'neutral';time=s?.paused?s.pausedAt:time;if(id==='bonju')this.bonjuRig.draw(c,{x:p.x,y:p.y*Y-p.z,height:p.height});else this.hostRig.draw(c,{id,x:p.x,y:p.y*Y-p.z,height:p.height,time,animation,facing:s?.presenterFacing||'front'});}
 pickSeat(px,py,prop){if(!prop.seats)return undefined;const q=this.camera.unproject(px,py,this.width,this.height);let slot=0,best=Infinity;prop.seats.forEach((seat,i)=>{const d=Math.hypot(q.x-seat.x,(q.y*Y-(seat.y*Y-75))*1.4);if(d<best){best=d;slot=i;}});return slot;}
 pickObject(px,py){const q=this.camera.unproject(px,py,this.width,this.height),map=WORLD_MAPS[this.zone];return map.props.filter(p=>{if(!objectAction(p))return false;if(p.hitRect){const [l,t,r,b]=p.hitRect;return q.x>=l&&q.x<=r&&q.y>=t&&q.y<=b;}const b=this.art.bounds(p);return b&&Math.abs(q.x-b.x)<b.w*.5&&q.y*.62<=b.y&&q.y*.62>=b.y-b.h;}).sort((a,b)=>b.y-a.y)[0];}
 pickAccess(px,py){const q=this.camera.unproject(px,py,this.width,this.height);return WORLD_MAPS[this.zone].props.find(p=>p.portal&&p.hitRect&&q.x>=p.hitRect[0]&&q.x<=p.hitRect[2]&&q.y>=p.hitRect[1]&&q.y<=p.hitRect[3]);}
 pick(px,py){const p=this.camera.unproject(px,py,this.width,this.height),map=WORLD_MAPS[this.zone];return this.players.filter(a=>{if(proneState(a)==='dead'&&a.life?.corpse===false)return false;const height=actorWorldHeight(map,a.characterId);if(proneState(a))return Math.abs(a.x-p.x)<height*.58&&p.y<a.y+height*.08/Y&&p.y>a.y-height*.45/Y;const b=actorVisibleBounds(a,height);return p.x>=b.left&&p.x<=b.right&&p.y*Y>=b.top&&p.y*Y<=b.bottom;}).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];}
}
