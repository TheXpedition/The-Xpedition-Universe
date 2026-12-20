import {ActorMotion} from './motion.mjs';
import {protocolPortrait,protocolStandingArt} from './portrait-url.mjs';
import {duelLosers,duelWinners} from './outcomes.mjs';
import {puzzleImage} from './puzzle-images.mjs';
import {nearSkull,skullLayout,usedSkulls} from './skull-layout.mjs';
import {nomineeLabel,eliminatedLabel,duelWinnerLabel} from './labels.mjs';
import {DESIGN_WIDTH as W,castScale,seatedActors,arenaMode,spriteGrip} from './scene-layout.mjs';
// Original standing and reaction art for these two actors faces left.
const STAGE_FEET={
 alice:{standing:[.477,.992],reaction:[.555,.996]},
 gabrielsab:{standing:[.483,.995],reaction:[.605,.994]}
};
export class ProtocolRenderer{
 constructor(canvas,foreground,{mobile=false}={}){this.mobile=mobile;this.canvas=canvas;this.foreground=foreground;this.ctx=canvas.getContext('2d');this.images=new Map();this.pending=new Map();this.failed=new Map();this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.nominations=new Map();this.anchors={};this.motion=new ActorMotion();this.H=941;this.seatLayer=null;this.seatLayerKey='';this.seatAnchors={};this.displayWidth=0;this.displayHeight=0;this.resizeObserver=typeof globalThis.ResizeObserver==='function'?new globalThis.ResizeObserver(entries=>{const box=entries.at(-1)?.contentRect;if(box)this.resize(box.width,box.height);}):null;if(this.resizeObserver)this.resizeObserver.observe(canvas);else if(typeof globalThis.addEventListener==='function'){this.onWindowResize=()=>{const box=this.canvas.getBoundingClientRect();this.resize(box.width,box.height);};globalThis.addEventListener('resize',this.onWindowResize,{passive:true});}}
 async image(url){if(this.images.has(url))return this.images.get(url);if((this.failed.get(url)||0)>Date.now())return null;this.failed.delete(url);if(this.pending.has(url))return this.pending.get(url);const job=(async()=>{const im=new Image();im.src=url;let timer;try{await Promise.race([im.decode(),new Promise((_,reject)=>{timer=globalThis.setTimeout(()=>reject(Error('Image loading timed out')),10000);})]);this.images.set(url,im);this.seatLayerKey='';return im;}catch{this.failed.set(url,Date.now()+2000);return null;}finally{globalThis.clearTimeout(timer);this.pending.delete(url);}})();this.pending.set(url,job);return job;}
 async load(){this.manifest=await fetch('assets.json',{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('No se pudo cargar el escenario.');return r.json();});const felix={url:protocolStandingArt('felix'),width:765,height:1024};
  this.manifest.poses.felix||=Array.from({length:10},()=>felix);
  this.loaded=true;const opening={phase:'CEREMONY_STAGE_VISIBLE',roster:[],nominees:[],cinematic:null};void this.image(this.scene(opening).url);void this.preloadDuel(this.currentState||{phase:'LOBBY',roster:[],nominees:[]}).catch(()=>{});}
 assetsFor(s){if(!this.manifest||s.cinematic||['ELIMINATION_LOADING','INTRO_VIDEO','ELIMINATION_VIDEO'].includes(s.phase))return [];const mode=arenaMode(s),urls=[this.scene(s).url];if(mode==='ceremony'){urls.push(this.manifest.props.nominee);for(const p of s.roster||[])urls.push(this.manifest.poses[p.characterId][0].url);for(const id of s.nominees||[]){const p=s.roster.find(p=>p.id===id);if(p)urls.push(protocolStandingArt(p.characterId));}}else if(['skulls','betting','result','interview'].includes(mode)){urls.push(this.manifest.props.skull,this.manifest.props.nominee);for(const p of s.roster||[])if((s.nominees||[]).includes(p.id))urls.push(protocolStandingArt(p.characterId),this.manifest.poses[p.characterId][5].url,...(mode==='skulls'?this.manifest.poses[p.characterId].slice(6).map(pose=>pose.url):[]));}else{const pose=mode==='rope'?1:mode==='puzzle'?3:mode==='balance'?4:2;for(const id of s.duel?.ids||[]){const p=s.roster.find(p=>p.id===id);if(p)urls.push(this.manifest.poses[p.characterId][pose].url,this.manifest.poses[p.characterId][5].url);}for(const prop of mode==='rope'?['rope']:mode==='balance'?['balance','platform']:mode==='typing'?['typing','puzzle']:mode==='lights'?['lights','puzzle']:['puzzle'])urls.push(this.manifest.props[prop]);if(mode==='puzzle')urls.push(puzzleImage(s.duel,s.selfId).url,...(s.duel.puzzleImages||[]).map(i=>puzzleImage({puzzleImageIndex:i}).url));}return [...new Set(urls.filter(Boolean))];}
 async preloadEntry(s){const entry={...s,phase:'CEREMONY_STAGE_VISIBLE',cinematic:null};const urls=[...new Set([...(this.manifest?.poses['host-maria-v2']||[]).map(p=>p.url),...this.assetsFor(entry)])];let next=0;await Promise.all(Array.from({length:Math.min(6,urls.length)},async()=>{while(next<urls.length){const url=urls[next++];await this.image(url);}}));if(urls.some(url=>!this.images.has(url))){for(const url of urls)this.failed.delete(url);throw Error('No se pudieron cargar todas las poses. Reintentando…');}}
 async warmRanking(s){
  if(!s?.id||!s?.roster?.length)return;
  const key=s.id+':'+s.roster.map(p=>p.characterId).sort().join(',');
  if(this.rankWarmKey===key)return this.rankWarmJob;
  this.rankWarmKey=key;
  const urls=[...new Set(s.roster.map(p=>protocolPortrait(p.characterId)))];
  let next=0;
  this.rankWarmJob=Promise.all(Array.from({length:Math.min(3,urls.length)},async()=>{
   while(next<urls.length&&this.rankWarmKey===key)await this.image(urls[next++]);
  }));
  return this.rankWarmJob;
 }
 async preloadUrls(urls,limit=4,stillValid=()=>true){const unique=[...new Set(urls.filter(Boolean))];const result=new Array(unique.length);let next=0;await Promise.all(Array.from({length:Math.min(limit,unique.length)},async()=>{while(next<unique.length&&stillValid()){const i=next++;result[i]=await this.image(unique[i]);}}));return result;}
 async warmUpcoming(s){if(s.cinematic||!['THREE_NOMINEES_READY','DUEL_TYPE_REVEAL'].includes(s.phase))return;const next={...s,cinematic:null,phase:s.phase==='THREE_NOMINEES_READY'?'LUCKY_SKULLS_ORDER':'DUEL_ACTIVE'},key=s.id+':'+arenaMode(next);if(this.warmed===key)return;this.warmed=key;await this.preloadUrls(this.assetsFor(next),4,()=>this.currentState?.id===s.id);}
 async preloadDuel(s){const result=await this.preloadUrls(this.assetsFor(s),4);for(const id of s.duel?['betting','result','interview']:['skulls'])if(this.manifest?.scenes[id])void this.image(this.manifest.scenes[id].url);return result;}
 scene(s){return this.manifest?.scenes[arenaMode(s)]||{url:'art/ceremony-v2.webp',monitor:[.324,.15,.347,.25]};}
 resize(width,height){if(Number.isFinite(width)&&Number.isFinite(height)){this.displayWidth=width;this.displayHeight=height;}if(!(this.displayWidth>0&&this.displayHeight>0)){const box=this.canvas.getBoundingClientRect?.()||{};this.displayWidth=box.width||this.canvas.width||W;this.displayHeight=box.height||this.canvas.height||941;}this.H=Math.max(1,Math.round(W*this.displayHeight/Math.max(1,this.displayWidth)));
  this.renderWidth=this.mobile?Math.min(1024,Math.max(640,Math.round(this.displayWidth*1.3))):W;
  this.renderHeight=Math.max(1,Math.round(this.H*this.renderWidth/W));
  this.sizeSurface(this.canvas,this.ctx);
  if(this.foreground)this.sizeSurface(this.foreground,this.foreground.getContext('2d'));
 }
 sizeSurface(canvas,context){
  const width=this.renderWidth||W,height=this.renderHeight||this.H;
  if(canvas.width===width&&canvas.height===height)return;
  canvas.width=width;canvas.height=height;
  if(width!==W){const scale=width/W;context.setTransform(scale,0,0,scale,0,0);}
 }
 destroy(){this.resizeObserver?.disconnect();if(this.onWindowResize)globalThis.removeEventListener?.('resize',this.onWindowResize);}
 fit(url,x,y,height,{flip=false,alpha=1,width=null,angle=0}={}){const im=this.images.get(url);if(!im)return;const c=this.ctx,w=width||height*im.width/im.height;c.save();c.globalAlpha=alpha;c.translate(x,y);c.rotate(angle);if(flip)c.scale(-1,1);c.drawImage(im,-w/2,-height,w,height);c.restore();}
 label(text,x,y,{color='#f8e5c5',glow=false,width=105,size=19}={}){const c=this.ctx;c.save();c.font='800 '+size+'px Protocol, sans-serif';c.textAlign='center';c.lineJoin='round';c.strokeStyle='#100a08';c.lineWidth=4;c.shadowColor=glow?color:'#000';c.shadowBlur=glow?9:4;c.strokeText(text,x,y);c.fillStyle=color;c.fillText(text,x,y);c.restore();}
 pose(p,index,x,y,height,options={}){const meta=this.manifest?.poses[p.characterId]?.[index];if(!meta)return;void this.image(meta.url);this.fit(meta.url,x,y,height,options);return meta;}
 stageActor(p,x,y,height,{reaction=false,flip=false,alpha=1}={}){
  const url=reaction?this.manifest?.poses[p.characterId]?.[5]?.url:protocolStandingArt(p.characterId);
  if(!url)return;
  void this.image(url);
  const feet=STAGE_FEET[p.characterId]?.[reaction?'reaction':'standing'];
  const image=this.images.get(url);
  if(feet&&image){
   flip=x<W/2;
   const width=height*image.width/image.height;
   x-=(flip?-1:1)*(feet[0]-.5)*width;
   y+=(1-feet[1])*height;
  }
  this.fit(url,x,y,height,{flip,alpha});
 }
 seats(s,time){
  const H=this.H,signature=JSON.stringify([H,this.renderWidth,s.winner||'',s.nominees||[],(s.roster||[]).map(p=>[p.id,p.name,p.characterId,p.seat])]);
  // The 18 seated contestants and outlined labels do not need 30 repaints
  // every second. Cache only this static layer; keep duels, weather, timers,
  // nominations and speech on their original real-time render path.
  if(this.seatLayerKey!==signature){
   const layer=this.seatLayer||(this.seatLayer=document.createElement('canvas'));
   const target=layer.getContext('2d');
   this.sizeSurface(layer,target);
   target.clearRect(0,0,W,H);
   const previousContext=this.ctx,previousAnchors=this.anchors;
   this.ctx=target;this.anchors={};
   try{
    const hidden=new Set(s.nominees||[]);
    for(const {p,a} of seatedActors(s.roster||[])){
     if(hidden.has(p.id))continue;
     const meta=this.manifest?.poses[p.characterId]?.[0];if(!meta)continue;
     const h=H*a.height*castScale(p.characterId)*(meta.seatScale??1),w=h*meta.width/meta.height,
      hip=meta.hip||{x:.34,y:.54},flip=a.flip!==Boolean(meta.facesLeft),cx=a.x*W-(flip?-1:1)*(hip.x-.5)*w,
      cy=a.y*H+(1-hip.y)*h;
     this.pose(p,0,cx,cy,h,{flip});
     this.anchors[p.id]={x:cx/W,y:(cy-h)/H};
     this.label(p.name,cx,cy-h-9,{color:p.id===s.winner?'#ffe36b':'#f8e5c5',size:17,width:105,glow:p.id===s.winner});
     if(p.id===s.winner){const c=this.ctx;c.save();c.shadowColor='#ffd439';c.shadowBlur=20;c.fillStyle='#ffe26b';c.font='37px sans-serif';c.textAlign='center';c.fillText('♛',cx,cy-h-43);c.restore();}
    }
    this.seatAnchors=this.anchors;this.seatLayerKey=signature;
   }finally{this.ctx=previousContext;this.anchors=previousAnchors;}
  }
  this.ctx.drawImage(this.seatLayer,0,0,W,H);
  Object.assign(this.anchors,this.seatAnchors);
 }
 floorRing(x,y,time,age=1){const c=this.ctx,r=W*.066,t=this.reduced?0:time/1000;c.save();c.translate(x,y);c.scale(1,.20);c.globalAlpha=Math.min(1,age*2);const grad=c.createRadialGradient(0,0,r*.55,0,0,r*1.28);grad.addColorStop(0,'#ff182b00');grad.addColorStop(.6,'#ff182b55');grad.addColorStop(1,'#ff182b00');c.fillStyle=grad;c.beginPath();c.arc(0,0,r*1.28,0,Math.PI*2);c.fill();c.strokeStyle='#ff1833';c.shadowColor='#ff0a2a';c.shadowBlur=55;c.lineWidth=17;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.shadowBlur=12;c.strokeStyle='#fff0d2';c.lineWidth=3;c.setLineDash([r*.55,r*.2]);c.lineDashOffset=-t*50;c.beginPath();c.arc(0,0,r*.98,0,Math.PI*2);c.stroke();c.restore();}
 badge(p,x,y,height,width,alpha=1){this.fit(this.manifest.props.nominee,x,y,height,{width,alpha});const c=this.ctx;c.save();c.globalAlpha=alpha;c.fillStyle='#1b0c09';c.fillRect(x-width*.218,y-height*.441,width*.436,height*.145);c.font='900 '+height*.135+'px Protocol, sans-serif';c.textAlign='center';c.fillStyle='#ff3246';c.shadowColor='#ff182c';c.shadowBlur=5;c.fillText(nomineeLabel(p),x,y-height*.305,width*.435);c.restore();}
 nominees(s,time){if(s.advantage?.eliminationCancelled)return;const H=this.H,ending=['ELIMINATED_INTERVIEW','INVENTORY_GIFT','ELIMINATION_VIDEO','EPISODE_END_CARD'].includes(s.phase),ids=ending?[s.duel?.loser]:[s.nominees[2],s.nominees[0],s.nominees[1]].filter(Boolean);for(const [i,id]of ids.entries()){const p=s.roster.find(p=>p.id===id);if(!p)continue;const key=s.id+':'+id;if(!this.nominations.has(key))this.nominations.set(key,time);const age=this.reduced?1:Math.min(1,(time-this.nominations.get(key))/950),ease=1-Math.pow(1-age,3),x=ids.length===1?W*.5:W*(.355+i*.145),y=H*.91,h=H*.435*castScale(p.characterId);if(!ending&&s.skulls.safe!==id)this.floorRing(x,y+8,time,age);this.stageActor(p,x,y+(ending?0:(1-ease)*35),h,{reaction:ending,alpha:ending?1:ease,flip:i===2});this.anchors[id]={x:x/W,y:(y-h)/H};this.label(p.name,x,y-h-11,{color:s.skulls.safe===id?'#ffe474':'#ff3e4f',size:19,width:112,glow:true});if(s.skulls.safe===id||ending)this.label(ending?'ÚLTIMAS PALABRAS':'A SALVO',x,y+30,{color:s.skulls.safe===id?'#ffe474':'#ff3e4f',size:17,width:150});else this.badge(p,x,y+H*.045,H*.12,W*.085,ease);}}
 duel(s,time){const H=this.H,c=this.ctx,d=s.duel,kind=d.type,t=this.reduced?0:time/1000,actors=d.ids.map(id=>s.roster.find(p=>p.id===id));if(actors.some(p=>!p))return;
 if(kind==='rope'){const records=actors.map((p,i)=>{const meta=this.manifest.poses[p.characterId][1],h=H*.53*castScale(p.characterId),x=W*(i?.76:.24)+(50-d.force)*.7+(this.reduced?0:Math.sin(t*10)*2),y=H*.86,grip=spriteGrip(meta,{x,y,height:h,flip:!!i});return {p,i,meta,h,x,y,grip};}),[a,b]=records,im=this.images.get(this.manifest.props.rope);if(im){const dx=b.grip.x-a.grip.x,dy=b.grip.y-a.grip.y,len=Math.hypot(dx,dy),width=len/.88,height=width*im.height/im.width;c.save();c.translate(a.grip.x,a.grip.y);c.rotate(Math.atan2(dy,dx));c.drawImage(im,-width*.06,-height*.15,width,height);c.restore();}for(const a of records){this.pose(a.p,1,a.x,a.y,a.h,{flip:!!a.i});this.label(a.p.name,a.x,a.y-a.h-16,{color:a.i?'#ffe17c':'#ff364a',size:27,width:180});this.anchors[a.p.id]={x:a.x/W,y:(a.y-a.h)/H};}return;}
 if(kind==='balance'){for(const [i,p]of actors.entries()){const meta=this.manifest.poses[p.characterId][4],h=H*.65*castScale(p.characterId),x=W*(i?.81:.19),drop=d.roundEndAt&&d.roundWinner!==p.id?Math.min(H*.2,(s.clock-(d.roundEndAt-2000))*.12):d.loser===p.id?Math.min(H*.5,(s.clock-d.endedAt)*.3):0,y=H*.79+drop,sway=this.reduced?0:Math.sin(t*2.8+i)*.018;this.pose(p,4,x,y,h,{flip:!!i,angle:sway});const width=h*meta.width/meta.height,barY=y-h+H*.015;for(const side of [-1,1]){const bx=x+side*width*.6;c.save();c.strokeStyle='#100e0b';c.lineWidth=7;c.beginPath();c.moveTo(bx,0);c.lineTo(bx,barY);c.stroke();c.strokeStyle='#98735a';c.lineWidth=2;c.stroke();c.restore();}this.fit(this.manifest.props.balance,x,barY+H*.025,H*.07,{width:width*1.6});this.fit(this.manifest.props.platform,x,H*.84,H*.10,{width:W*.27,angle:sway});this.label(p.name,x,Math.max(H*.045,barY-H*.08),{color:i?'#ffe17c':'#ff364a',size:26,width:170});this.anchors[p.id]={x:x/W,y:Math.max(.04,(y-h)/H)};}return;}
 for(const [i,p]of actors.entries()){const pose=kind==='puzzle'?3:2,meta=this.manifest.poses[p.characterId][pose],h=H*(kind==='lights'?.65:.79)*castScale(p.characterId)*(meta.duelScale??1),w=h*meta.width/meta.height,g=(kind==='puzzle'?meta.tableGrip:meta.grip)||{x:.9,y:.45},flip=!!i!==!!meta.facesLeft,handX=W*(i?.73:.27),handY=H*(kind==='typing'?.81:kind==='puzzle'?.66:.65),x=handX-(flip?-1:1)*(g.x-.5)*w,y=handY+(1-g.y)*h;this.pose(p,pose,x,y,h,{flip});this.anchors[p.id]={x:x/W,y:(y-h)/H};this.label(p.name,x,y-h-15,{color:i?'#ffe17c':'#ff364a',size:26,width:170});if(kind==='typing'){this.fit(this.manifest.props.puzzle,W*(i?.68:.32),H*1.11,H*.31,{width:W*.40});this.fit(this.manifest.props.typing,W*(i?.66:.34),H*.98,H*.44,{width:W*.31});}if(kind==='puzzle')this.fit(this.manifest.props.puzzle,W*(i?.75:.25),H*1.035,H*.39,{width:W*.40});if(kind==='lights'){this.fit(this.manifest.props.puzzle,W*(i?.75:.25),H*1.08,H*.33,{width:W*.39});this.fit(this.manifest.props.lights,W*(i?.75:.25),H*.94,H*.30,{width:W*.37});}}
 if(kind==='puzzle'){const r=this.scene(s).reference;if(r){const im=this.images.get(puzzleImage(d,s.selfId).url);if(im&&d.ids.includes(s.selfId))c.drawImage(im,r[0]*W,r[1]*H,r[2]*W,r[3]*H);}}}
 narrative(s,time,mode){const H=this.H,c=this.ctx,ids=mode==='skulls'?(s.phase==='LUCKY_SKULLS_PICKING'?[s.skulls.order[s.skulls.turn]].filter(Boolean):[]):mode==='interview'?duelLosers(s.duel):mode==='result'?(s.duel.outcome==='double_save'?duelWinners(s.duel):s.duel.outcome==='double_elimination'?s.duel.ids:[s.duel.winner,s.duel.loser]):s.duel.ids;for(const [i,id]of ids.entries()){const p=s.roster.find(p=>p.id===id);if(!p)continue;const target=mode==='skulls'?s.skulls.positions?.[id]:null,position=target?this.motion.point(id,target,time):null,x=position?W*position.x:W*(ids.length===1?.50:ids.length===3?[.29,.51,.79][i]:.36+i*.28),y=position?H*position.y:H*.94,h=H*(mode==='skulls'?.34:.41)*castScale(p.characterId),good=mode==='result'&&(duelWinners(s.duel).includes(id)||s.duel.protected?.includes(id));if(mode!=='betting'&&mode!=='skulls'){c.save();if(good)c.filter='hue-rotate(45deg)';this.floorRing(x,y+8,time,1);c.restore();}if(mode==='skulls'&&this.manifest.poses[p.characterId][6]){const poses=this.manifest.poses[p.characterId];const reaching=poses[7]&&target&&!target.moving&&skullLayout(s.skulls.count).some(({index})=>!usedSkulls(s).includes(index)&&nearSkull(s,id,index));this.pose(p,reaching?7:6,x,y,h);}else if(good)this.stageActor(p,x,y,h,{reaction:true});else{c.save();if(mode==='result')c.filter='saturate(.3) brightness(.8)';this.stageActor(p,x,y,h,{flip:i===1});c.restore();}this.anchors[id]={x:x/W,y:(y-h)/H};this.label(p.name,x,mode==='skulls'?y-h*.35:mode==='result'?y-h+4:y-h-16,{color:good?'#ffe270':'#ff3b4b',size:mode==='skulls'?18:27,width:mode==='skulls'?115:170,glow:true});if(mode==='result')this.label(s.duel.protected?.includes(id)?'A SALVO':good?duelWinnerLabel(p):eliminatedLabel(p),x,y+25,{color:good?'#ffe270':'#ff3b4b',size:19,width:220});}if(mode==='result'&&duelWinners(s.duel).length&&!this.reduced){c.save();for(let i=0;i<28;i++){const x=W*.36+Math.sin(i*3.21+time*.0005)*W*.18,y=((i*31+time*.07)%(H*.5))+H*.4;c.fillStyle=i%2?'#f7d675':'#a8742d';c.fillRect(x,y,3,7);}c.restore();}}
 atmosphere(s,time){const H=this.H,c=this.ctx,e=s.environment||{},t=this.reduced?0:time/1000;if(e.phase==='night'){c.fillStyle='#07152e26';c.fillRect(0,0,W,H);c.fillStyle='#dcecff';for(let i=0;i<30;i++){const x=(i*193.7)%W,y=(i*41.7)%(H*.24);if(x>W*.28&&x<W*.74)continue;c.globalAlpha=.35+Math.sin(t+i)*.2;c.fillRect(x,y,2,2);}c.globalAlpha=1;}if(['rain','storm'].includes(e.weather)){c.save();c.strokeStyle='#d8eaff66';c.lineWidth=1.4;c.beginPath();for(let i=0;i<95;i++){const x=(i*97+(this.reduced?0:t*170))%(W+100)-50,y=(i*59+(this.reduced?0:t*690))%(H+100)-50;c.moveTo(x,y);c.lineTo(x-13,y+35);}c.stroke();if(e.weather==='storm'&&!this.reduced&&Math.sin(t*.75)>.997){c.fillStyle='#d9e7ff22';c.fillRect(0,0,W,H);}c.restore();}if(e.weather==='snow'){c.fillStyle='#f4f7ffbb';for(let i=0;i<70;i++){const x=(i*131+Math.sin(t+i)*15)%W,y=(i*73+t*45)%H;c.beginPath();c.arc(x,y,1.5+i%3,0,Math.PI*2);c.fill();}}}
 background(image,phase){
  const filter=phase==='night'?'brightness(.78) saturate(.8)':phase==='day'?'brightness(1.12) saturate(.85)':'none';
  if(filter==='none')return image;

  // Reuse the graded background while the scene, lighting and dimensions stay the same.
  const layer=this.backgroundLayer||(this.backgroundLayer=document.createElement('canvas'));
  if(this.backgroundImage!==image||this.backgroundFilter!==filter||layer.width!==(this.renderWidth||W)||layer.height!==(this.renderHeight||this.H)){
   const context=layer.getContext('2d');
   this.sizeSurface(layer,context);
   context.filter=filter;
   context.drawImage(image,0,0,W,this.H);
   this.backgroundImage=image;
   this.backgroundFilter=filter;
  }
  return layer;
 }
 draw(s,time){this.currentState=s;if(!this.renderWidth)this.resize();if(!this.manifest)return;const H=this.H,c=this.ctx,sceneMode=s?arenaMode(s):'ceremony',scene=s?this.scene(s):{url:'art/ceremony-v2.webp'},bg=this.images.get(scene.url);if(this.lastMode&&this.lastMode!==sceneMode){this.previousFrame=document.createElement('canvas');this.previousFrame.width=this.renderWidth;this.previousFrame.height=this.renderHeight;this.previousFrame.getContext('2d').drawImage(this.canvas,0,0);this.transitionAt=bg?time:0;}this.lastMode=sceneMode;c.clearRect(0,0,W,H);void this.image(scene.url);if(bg){c.drawImage(this.background(bg,s?.environment?.phase),0,0,W,H);}else{c.fillStyle='#170d0b';c.fillRect(0,0,W,H);c.fillStyle='#76231f';c.globalAlpha=.35;c.fillRect(W*.08,H*.16,W*.84,H*.025);c.globalAlpha=1;c.fillStyle='#f5dfbe';c.font='900 34px Protocol, sans-serif';c.textAlign='center';c.fillText('PREPARANDO EL ESCENARIO',W*.5,H*.56);}if(!s)return;this.anchors={};const mode=arenaMode(s);if(mode!=='skulls')this.motion.clear();if(mode==='ceremony'){this.seats(s,time);}else if(['betting','result','interview'].includes(mode))this.narrative(s,time,mode);else if(mode!=='skulls')this.duel(s,time);this.atmosphere(s,time);if(this.foreground){const visible=mode==='ceremony'||mode==='skulls';if(this.foreground.hidden===visible)this.foreground.hidden=!visible;if(visible){const front=this.foreground.getContext('2d');front.clearRect(0,0,W,H);const previous=this.ctx;this.ctx=front;if(mode==='skulls')this.narrative(s,time,mode);else this.nominees(s,time);this.ctx=previous;}}if(this.previousFrame){if(!bg){c.save();c.globalAlpha=1;c.drawImage(this.previousFrame,0,0,W,H);c.restore();this.transitionAt=0;}else if(this.reduced){this.previousFrame=null;}else{if(!this.transitionAt)this.transitionAt=time;const alpha=Math.max(0,1-(time-this.transitionAt)/600);if(alpha){c.save();c.globalAlpha=alpha*alpha;c.drawImage(this.previousFrame,0,0,W,H);c.restore();}else this.previousFrame=null;}}if(s.phase==='INTRO_VIDEO'&&!s.cinematic){c.fillStyle='#100b08e8';c.fillRect(0,0,W,H);c.font='900 105px Protocol';c.fillStyle='#f5dfbe';c.textAlign='center';c.fillText('THE X PROTOCOL',W/2,H*.48);c.fillStyle='#e32c39';c.font='26px Protocol';c.fillText('EL MOMENTO DE ENFRENTAR LAS CONSECUENCIAS',W/2,H*.58);}}
}
