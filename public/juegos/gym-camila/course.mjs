import {addSegment,boulderAt,bridgeGone,floodAt,GYM_GROUND as BASE,OXYGEN,ropeEnd,segmentAt,swimCell,swimInput} from './segments.mjs';

export const GYM_CAST=Object.freeze(['alice','andromeda','arisantana','bruno','daelly','vitany','guillermo','ivy','roger','sallua','carmine','nacho','luciano']);
export const STEP=1/30;
export const SPEED=232;
const GRAVITY=1060,JUMP=432,RADIUS=10;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

const sections={
 transit:[[330,103,0,'steel'],[275,114,-30,'container'],[445,105,13,'steel','gantry'],[238,127,-29,'steel'],[500,82,32,'container','drum']],
 aduana:[[430,126,-25,'container','barrel'],[254,110,-57,'steel'],[314,125,-12,'container'],[484,123,32,'rock','gantry'],[318,105,-25,'steel']],
 rescate:[[370,100,-29,'steel'],[385,124,33,'container','gantry'],[234,127,-46,'steel'],[345,117,-17,'container','barrel'],[500,105,26,'rock']],
 convoy:[[490,110,-25,'container','drum'],[350,101,-27,'container'],[270,125,40,'steel','crate'],[415,113,-32,'rock','gantry'],[330,103,14,'container','barrel']],
 cornisa:[[320,114,-34,'rock'],[295,114,-45,'steel'],[300,125,14,'rock'],[485,102,35,'container','crate'],[365,107,15,'rock']],
 puente:[[440,112,-17,'steel','crate'],[250,126,-22,'steel','',true],[380,129,24,'container','barrel'],[320,112,-27,'rock'],[425,105,27,'steel']],
 avion:[[370,105,-16,'container','gantry'],[320,122,35,'rock','crate'],[310,122,-38,'steel'],[425,110,-42,'container','drum'],[460,105,24,'rock']],
 compuerta:[[430,99,29,'concrete','steam'],[260,122,-45,'steel'],[355,119,-26,'concrete','gate'],[260,127,-46,'steel','',true],[458,109,14,'concrete','steam']],
 canal:[[390,114,20,'concrete','crate'],[290,124,-41,'steel','',true],[330,122,31,'concrete','gate'],[240,121,-56,'steel'],[475,103,-31,'concrete','',false,-1]],
 sifon:[[340,115,20,'steel'],[320,122,-26,'concrete','steam'],[240,124,-46,'steel','',true],[410,120,20,'concrete','crate'],[510,102,33,'concrete']],
 aliviadero:[[395,110,23,'concrete','steam'],[305,110,-49,'concrete','gate'],[290,121,-28,'steel','',true],[435,113,26,'concrete','steam'],[410,110,20,'steel','',false,1]],
 turbinas:[[385,109,-28,'steel','steam'],[340,111,34,'concrete','',false,-1],[300,123,-42,'steel','',true],[325,126,-15,'concrete','gate'],[480,103,37,'concrete','crate']],
 bombeo:[[470,106,21,'concrete','gate'],[276,120,-54,'steel'],[286,121,14,'steel','',true],[420,121,-31,'concrete','steam'],[392,110,28,'steel','',false,-1]],
 desague:[[405,114,-24,'steel','crate'],[300,117,-19,'concrete','steam'],[290,123,34,'steel'],[280,124,-46,'steel','',true],[518,103,45,'concrete','gate']],
 prensa:[[365,112,16,'wood','spikes'],[263,110,-54,'steel'],[340,124,-12,'wood','log'],[260,119,28,'steel'],[485,111,22,'container','press']],
 horno:[[422,113,-17,'steel','press'],[295,125,-31,'wood','log'],[240,119,29,'steel','',true],[380,127,-43,'container','spikes'],[450,101,24,'wood','',false,1]],
 salida:[[438,110,12,'container','spikes'],[235,124,-54,'steel'],[352,121,-24,'wood','log'],[276,125,32,'steel','',true],[487,118,28,'container','press']],
 caldera:[[450,105,22,'steel','steam'],[330,115,-44,'wood','log'],[305,120,-28,'container','press'],[280,123,34,'steel'],[488,106,16,'steel','',false,-1]],
 grua:[[390,108,-21,'steel','',false,-1],[328,112,-34,'wood','log'],[260,123,27,'steel','',true],[385,120,-22,'container','spikes'],[480,106,32,'wood','press']],
 escoria:[[427,115,16,'container','spikes'],[282,120,-33,'steel','steam'],[345,124,-22,'wood','gantry'],[372,121,-39,'wood','log'],[463,108,39,'steel','press']],
 expedicion:[[436,108,-14,'wood','log'],[262,115,-42,'steel','',true],[378,122,26,'container','press'],[294,121,-25,'steel','steam'],[510,108,34,'wood','',false,1]]
};
const stages=[
 ['canyon','El cañón','Vigas bajas, barriles rodantes y puentes rotos','#f2ad60',[
  'transit','aduana','rescate','aduana','transit','rescate','aduana','rescate',
  'convoy','cornisa','puente','avion','cornisa','convoy','avion','puente'
 ]],
 ['dam','La inundación','Compuertas temporizadas, vapor y elevadores','#78ddd3',[
  'compuerta','canal','sifon','canal','compuerta','sifon','compuerta','sifon',
  'aliviadero','turbinas','bombeo','desague','turbinas','aliviadero','desague','bombeo'
 ]],
 ['foundry','La fundición','Prensas hidráulicas, cintas y troncos pendulares','#ff9476',[
  'prensa','horno','salida','prensa','salida','horno','prensa','salida',
  'caldera','grua','escoria','expedicion','grua','caldera','escoria','expedicion'
 ]]
];
const SPACING=420;
const obstacleSize={crate:[39,43],barrel:[52,29],steam:[38,53],spikes:[61,22],log:[59,23],
 drum:[35,35],gantry:[108,145],gate:[52,138],press:[84,145]};
export const TERRAIN_PROFILES=Object.freeze({
 ramp:[[0,0],[.19,0],[.68,-42],[.8,-42],[1,0]],
 terrace:[[0,0],[.15,0],[.22,-17],[.39,-17],[.47,-34],[.64,-34],[.75,-17],[.89,-17],[1,0]],
 arch:[[0,0],[.11,-12],[.24,-24],[.41,-31],[.59,-31],[.76,-24],[.89,-12],[1,0]],
 cradle:[[0,0],[.12,-12],[.25,8],[.42,22],[.58,22],[.75,8],[.88,-12],[1,0]],
 'rail-grade':[[0,0],[.16,0],[.39,-18],[.74,-18],[.94,0],[1,0]]
});
const timedBarrier=kind=>kind==='gate'||kind==='press';
const isBarrier=kind=>kind==='gantry'||timedBarrier(kind);
const STANDING_HEIGHT=55,DUCK_HEIGHT=26;
const previousSections=[
 {3:'chase',8:'bridge',12:'ropes'},
 {4:'escape',11:'swim'},
 {5:'gears',12:'cart'}
];
const recurringSections=[
 {1:['ropes',0],3:['chase',0],7:['ropes',1],8:['bridge',0],12:['ropes',2]},
 {1:['escape',0],4:['escape',1],11:['swim',0],14:['escape',2]},
 {2:['gears',0],5:['gears',1],12:['cart',0],14:['gears',2]}
];
export const COURSE_LAYOUT=3;

function buildStage([id,title,description,accent,sequence],stage,layout=COURSE_LAYOUT){
 const terrain=[],hazards=[],checkpoints=[],segments=[],hazardsByPlatform=new Map();
 const originalTerrain=[],originalCheckpoints=[],inserts=[];
 const put=(x,w,y,kind,amplitude=0,belt=0,profile=null)=>{
  const platform={id:terrain.length,x,w,y,kind,amplitude,belt,profile};
  terrain.push(platform);
  return platform;
 };
 function addHazard(platform,kind,fraction,phase){
  const [w,h]=obstacleSize[kind];
  const obstacle={id:hazards.length,platform,x:platform.x+Math.round(platform.w*fraction),w,h,kind,phase};
  hazards.push(obstacle);
  const group=hazardsByPlatform.get(platform.id);
  if(group)group.push(obstacle);else hazardsByPlatform.set(platform.id,[obstacle]);
 }
 put(0,385,BASE,stage===0?'rock':stage===1?'concrete':'steel');
 originalTerrain.push(0);
 const mark=(platform,x,y=platform?.y)=>checkpoints.push({x,y,platform:platform?.id??null});
 let x=476,extension=0;
 for(const [sector,name] of sequence.entries()){
  let y=BASE;
  for(const [i,[width,gap,dy,kind,hazard,lift,belt]] of sections[name].entries()){
   const direction=(sector+stage)%3===1?-1:1;
   const w=width+(i===3?direction*17:0);
   y=clamp(y+dy,230,364);
   const profiles=stage===0?['ramp','arch','terrace']:stage===1?['terrace','cradle','arch']:['arch','ramp','cradle'];
   const roomForShape=!lift&&!belt&&!isBarrier(hazard)&&hazard!=='drum';
   const profile=roomForShape&&(i+sector)%3!==1?profiles[(i+sector*2)%profiles.length]:null;
   const platform=put(x,w,y,kind,lift?21:0,belt,profile);
   originalTerrain.push(platform.id);
   const phase=sector*.78+i;
   if(hazard){
    const pressPair=hazard==='press'&&w>=480&&(i+sector)%3===1;
    const paired=w>=465&&!isBarrier(hazard)&&hazard!=='drum'&&(i+sector)%3!==0;
    const center=pressPair?.38:paired?(sector%2?.34:.68):(isBarrier(hazard)||hazard==='drum'?.5:sector%2?.61:.49);
    if(paired){
     addHazard(platform,stage===0?'crate':'spikes',1.02-center,phase+.8);
    }
    if(pressPair)addHazard(platform,'spikes',.76,phase+.8);
    addHazard(platform,hazard,center,phase);
   }else if(stage===0&&w>=490&&!lift&&(sector+i)%2===0){
    addHazard(platform,'crate',.34,phase);
    addHazard(platform,'barrel',.68,phase+.8);
   }else if(w>=300&&!lift&&!belt&&(sector+i)%3!==2){
    addHazard(platform,stage===0?'barrel':stage===1?'crate':'spikes',.57,phase);
   }
   x+=w+gap;
  }
  const deck=put(x,270,BASE,stage===1?'concrete':'steel');
  originalTerrain.push(deck.id);
  originalCheckpoints.push(checkpoints.length);
  mark(deck,deck.x+86);
  x+=deck.w+88;
  const special=layout===2?(previousSections[stage][sector]&&[previousSections[stage][sector],0]):recurringSections[stage][sector];
  if(special){
   const [kind,variant]=special,firstCheckpoint=checkpoints.length;
   const added=addSegment(kind,x,put,addHazard,mark,{variant,layout});
   segments.push({...added.segment,sector,start:x,next:added.next,firstCheckpoint,lastCheckpoint:checkpoints.length-1});
   const addedLength=added.next-x;
   inserts.push({legacyStart:x-extension,addedLength});
   extension+=addedLength;
   x=added.next;
  }
 }
 const end=put(x,490,BASE,stage===0?'rock':'concrete');
 originalTerrain.push(end.id);
 const bins=Array.from({length:Math.ceil((end.x+end.w)/SPACING)+1},()=>[]);
 for(const p of terrain){
  const travel=p.motion?.radius||0;
  for(let j=Math.floor((p.x-16-travel)/SPACING);j<=Math.floor((p.x+p.w+16+travel)/SPACING);j++)bins[Math.max(0,j)].push(p);
 }
 const checkpointByPlatform=new Map(checkpoints.flatMap((point,index)=>point.platform===null?[]:[[point.platform,index]]));
 return {id,title,description,accent,terrain,hazards,hazardsByPlatform,bins,checkpoints,checkpointByPlatform,segments,
  originalTerrain,originalCheckpoints,inserts,finish:end.x+290,length:end.x+end.w};
}

export const STAGES=stages.map((stage,index)=>buildStage(stage,index));
export const TOTAL_DISTANCE=STAGES.reduce((n,s)=>n+s.finish-96,0);
export const START_DELAY=5;
export const GUIDE_SECONDS=20;
const offsets=STAGES.map((_,i)=>STAGES.slice(0,i).reduce((n,s)=>n+s.finish-96,0));
export const platformX=(p,time)=>p.motion?p.x+Math.cos(time*p.motion.speed+p.motion.phase)*p.motion.radius:p.x;
export const atHeight=(p,time)=>p.motion?.type==='gear'?p.y+Math.sin(time*p.motion.speed+p.motion.phase)*p.motion.radius:
 p.amplitude?p.y+Math.sin(time*1.8+p.id*.87)*p.amplitude:p.y;
export function surfaceHeight(p,time,x){
 const base=atHeight(p,time);
 if(!p.profile)return base;
 const u=clamp((x-p.x)/p.w,0,1),shape=TERRAIN_PROFILES[p.profile];
 for(let i=1;i<shape.length;i++){
  if(u>shape[i][0])continue;
  const [left,start]=shape[i-1],[right,end]=shape[i];
  return base+start+(end-start)*(u-left)/(right-left);
 }
 return base;
}
export const beltBounds=p=>[p.x+43,p.x+p.w-74];
export function hazardPosition(h,time){
 const y=surfaceHeight(h.platform,time,h.x);
 if(isBarrier(h.kind)){
  const t=((time+h.phase)%4.6+4.6)%4.6;
  const lift=clamp(Math.min((t-1.08)/.52,(4.28-t)/.38),0,1);
  const clearance=h.kind==='gantry'?32:Math.round(lift*90);
  return {x:h.x,y:y-h.h,bottom:y-clearance,clearance,
   active:h.kind==='gantry'||clearance<STANDING_HEIGHT,warning:h.kind!=='gantry'&&t>=3.48&&t<4.28};
 }
 if(h.kind==='drum'){
  const theta=time*1.8+h.phase;
  return {x:h.x+Math.sin(theta)*83,y:y-h.h,bottom:y,active:true,angle:Math.sin(theta)*4.7};
 }
 return {x:h.x+(h.kind==='log'?Math.sin(time*2.3+h.phase)*38:0),y:y-h.h-(h.kind==='log'?14:0),
  active:h.kind!=='steam'||((time+h.phase)%3.8)>2.45};
}
export const timeLabel=sec=>[Math.floor(sec/60),Math.floor(sec)%60].map(n=>String(n).padStart(2,'0')).join(':');
export const totalProgress=p=>p.finishedAt!==null?1:clamp((offsets[p.stage]+p.x-96)/TOTAL_DISTANCE,0,1);
const resetSegment=()=>({section:null,entered:0,grip:-1,lean:0,released:-1,releaseUntil:0,climbing:false,escaped:false,oxygen:OXYGEN,sinking:false});
const segmentFields=Object.keys(resetSegment());
export function segmentFrame(r){
 return r.section?segmentFields.map(key=>r[key]):null;
}
export function readSegmentFrame(frame){
 const state=resetSegment();
 if(frame)segmentFields.forEach((key,i)=>{if(frame[i]!=null)state[key]=frame[i];});
 return state;
}
export const spawn=()=>({stage:0,x:96,y:BASE,vx:0,vy:0,ground:0,face:1,checkpoint:-1,falls:0,recovery:0,coyote:0,buffer:0,duck:false,finishedAt:null,splits:[],...resetSegment()});
export function resumeRunner(r,time){
 const parked=r.parkedAt;
 if(parked==null)return;
 delete r.parkedAt;
 const elapsed=Math.max(0,time-parked),level=STAGES[r.stage];
 if(r.section==='chase'||r.section==='escape')r.entered+=elapsed;
 if(r.released>=0)r.releaseUntil+=elapsed;
 const platform=r.ground===null?null:level.terrain[r.ground];
 if(platform){
  r.x+=platformX(platform,time)-platformX(platform,parked);
  r.y=surfaceHeight(platform,time,r.x);
 }else if(r.section==='ropes'&&r.grip>=0){
  const rope=segmentAt(level,r.x)?.ropes?.[r.grip];
  if(rope){
   const hand=ropeEnd(rope,time,r.lean);
   r.x=hand.x;r.y=hand.y+32;
  }
 }
 // Inputs received before disconnect never carry into the new socket.
 r.buffer=0;
}
let previousStages;
export function upgradeRunnerLayout(r,layout=1){
 const level=STAGES[r.stage];
 if(layout===2){
  previousStages??=stages.map((stage,index)=>buildStage(stage,index,2));
  const old=previousStages[r.stage];
  const before=old.segments.find(s=>r.x>=s.start&&r.x<s.next);
  const after=before&&level.segments.find(s=>s.sector===before.sector);
  const isRebuilt=before&&before.kind!=='swim'&&before.kind!=='chase'&&before.kind!=='cart';
  const exitX=before&&old.terrain[before.exit].x;
  if(isRebuilt&&r.x>=before.begin&&r.x<exitX&&r.ground!==before.exit){
   const checkpoint=after.firstCheckpoint,point=level.checkpoints[checkpoint];
   return {...r,...resetSegment(),x:point.x,y:point.y,ground:point.platform,checkpoint,vx:0,vy:0,coyote:0,buffer:0,duck:false};
  }
  const newId=(needle,oldList,newList,first,last)=>{
   const regular=oldList.indexOf(needle);
   if(regular>=0)return newList[regular];
   const source=old.segments.find(s=>needle>=s[first]&&needle<=s[last]);
   if(!source)return needle;
   const target=level.segments.find(s=>s.sector===source.sector);
   if(needle===source[last])return target[last];
   return target[first]+(needle-source[first]);
  };
  const at=before?r.x-exitX:0;
  const toOriginal=(x,items)=>x-items.reduce((distance,s)=>distance+(x>=s.next?s.next-s.start:0),0);
  const original=toOriginal(r.x,old.segments);
  const x=after?(at>=0||r.ground===before.exit?level.terrain[after.exit].x+at:after.start+r.x-before.start):
   original+level.inserts.reduce((shift,s)=>shift+(original>=s.legacyStart?s.addedLength:0),0);
  return {...r,x,
   ground:r.ground===null?null:newId(r.ground,old.originalTerrain,level.originalTerrain,'entry','exit'),
   checkpoint:newId(r.checkpoint,old.originalCheckpoints,level.originalCheckpoints,'firstCheckpoint','lastCheckpoint')};
 }
 const shift=level.inserts.reduce((total,segment)=>total+(r.x>=segment.legacyStart?segment.addedLength:0),0);
 return {...r,...resetSegment(),x:r.x+shift,
  ground:r.ground===null?null:level.originalTerrain[r.ground]??null,
  checkpoint:level.originalCheckpoints[r.checkpoint]??-1};
}
const supports=(level,x)=>level.bins[Math.floor(x/SPACING)]||[];
const noObstacles=Object.freeze([]);
const obstaclesOn=(level,platform)=>level.hazardsByPlatform.get(platform.id)||noObstacles;
const touches=(x,p,time)=>{const left=platformX(p,time);return x>=left-RADIUS&&x<=left+p.w+RADIUS;};
const approach=(from,to,amount)=>from+clamp(to-from,-amount,amount);

function tunnel(p,s,input,time,dt,level){
 if(p.x<s.waterStart&&!p.sinking)return false;
 if(!p.sinking){
  p.y=278;p.ground=null;p.sinking=true;p.vy=0;p.oxygen=OXYGEN;
 }
 const dir=input.dir||0,vertical=input.vertical||0;
 const cellIndex=clamp(Math.floor((p.x-s.waterStart)/s.cellSize),0,s.cells-1);
 const cell=swimCell(s,cellIndex,time);
 const current=Math.sin(time*.8+cellIndex)*13;
 p.vx=approach(p.vx,dir*118+current,310*dt);
 p.vy=approach(p.vy,vertical*105+(cellIndex%2?10:-10),340*dt);
 if(dir)p.face=dir;
 const nextX=clamp(p.x+p.vx*dt,s.waterStart,s.waterEnd+42);
 p.y=clamp(p.y+p.vy*dt,94,417);
 let blocked=false;
 for(let i=Math.max(0,cellIndex-1);i<=Math.min(cellIndex+1,s.cells-1);i++){
  const lane=swimCell(s,i,time);
  const wall=lane.x+172;
  const inGate=Math.abs(p.y-lane.opening)<=46||lane.alternate!==null&&Math.abs(p.y-lane.alternate)<=43;
  if(Math.abs(nextX-wall)<29&&!inGate)blocked=true;
  const dividerY=lane.y>260?lane.y-91:lane.y+91;
  if(lane.divider&&nextX>lane.x+260&&nextX<lane.x+315&&(lane.y>260?p.y<dividerY:p.y>dividerY))blocked=true;
  const turbineY=lane.y>260?145:368;
  if(lane.turbine&&Math.hypot(nextX-lane.x-350,p.y-turbineY)<51){respawn(p,level);return true;}
  if(Math.abs(nextX-lane.bubble)<48&&Math.abs(p.y-lane.y)<66)p.oxygen=OXYGEN;
 }
 if(!blocked)p.x=nextX;else p.vx=0;
 p.oxygen=Math.max(0,p.oxygen-dt);
 if(!p.oxygen){respawn(p,level);return true;}
 const cp=level.checkpoints.findLastIndex(c=>c.platform===null&&c.x<=p.x&&c.x>=s.waterStart);
 if(cp>p.checkpoint)p.checkpoint=cp;
 if(p.x>=s.waterEnd){
  p.x=s.waterEnd+40;p.y=BASE;p.ground=s.exit;p.vy=0;
  Object.assign(p,resetSegment());
 }
 return true;
}

function ropeMotion(p,s,input,time,dt){
 if(p.grip>=0){
  const rope=s.ropes[p.grip];
  p.lean=approach(p.lean,(input.dir||0)*.32,dt*1.35);
  const hand=ropeEnd(rope,time,p.lean);
  p.vx=(hand.x-p.x)/dt;p.x=hand.x;p.y=hand.y+32;p.vy=0;
  if(input.dir)p.face=input.dir;
  if(!input.jump)return true;
  p.released=p.grip;p.releaseUntil=time+.39;p.grip=-1;
  p.vx=(input.dir||p.face)*255;p.vy=-375;p.ground=null;
  p.coyote=p.buffer=0;
  return true;
 }
 if(p.ground!==null)return false;
 for(const rope of s.ropes){
  if(rope.index===p.released&&time<p.releaseUntil)continue;
  const hand=ropeEnd(rope,time);
  if(Math.abs(p.x-hand.x)>39||Math.abs(p.y-hand.y-32)>57)continue;
  p.grip=rope.index;p.lean=0;p.x=hand.x;p.y=hand.y+32;p.vx=p.vy=0;
  return true;
 }
 return false;
}

function ladderAt(section,p){
 if(section?.kind!=='escape')return null;
 return section.ladders.find(l=>Math.abs(p.x-l.x)<23&&p.y>l.top&&p.y<=l.bottom+7);
}

export function ladderBlocksJump(p){
 return !!(p?.stage===1&&ladderAt(segmentAt(STAGES[1],p.x),p));
}

function climb(p,s,ladder,input,dt){
 if(!ladder||input.dir&&!input.vertical||!p.climbing&&input.vertical!==-1){
  p.climbing=false;
  return false;
 }
 p.x=ladder.x;p.vx=p.vy=0;p.ground=null;p.climbing=true;
 p.coyote=0;p.buffer=0;
 p.y=clamp(p.y+(input.vertical||0)*103*dt,ladder.top,ladder.bottom);
 if(p.y===ladder.top){
  p.climbing=false;
  const index=s.ladders.indexOf(ladder);
  p.ground=s.ladderDecks[index];
  if(index===s.ladders.length-1)p.escaped=true;
 }
 return true;
}

export function stepRunner(p,input,time,dt=STEP){
 if(p.finishedAt!==null||time<0)return;
 const level=STAGES[p.stage];
 if(p.recovery>0){p.recovery=Math.max(0,p.recovery-dt);return;}
 const section=segmentAt(level,p.x);
 if((section?.kind??null)!==(p.section??null))Object.assign(p,resetSegment(),{section:section?.kind??null,entered:time});
 if(section?.kind==='chase'&&p.x<boulderAt(section,time,p.entered)+66){respawn(p,level);return;}
 if(section?.kind==='swim'&&tunnel(p,section,input,time,dt,level))return;
 if(section?.kind==='ropes'&&ropeMotion(p,section,input,time,dt))return;
 const ladder=ladderAt(section,p);
 if(section?.kind==='escape'){
  if(!p.escaped&&p.y-21>floodAt(time,p.entered)){respawn(p,level);return;}
  if(climb(p,section,ladder,input,dt))return;
 }
 const cart=section?.kind==='cart'&&p.x>=section.begin;
 const platform=p.ground===null?null:level.terrain[p.ground];
 if(platform?.motion)p.x+=platformX(platform,time)-platformX(platform,time-dt);
 const grounded=!!platform&&!bridgeGone(platform,time)&&touches(p.x,platform,time);
 if(grounded)p.y=surfaceHeight(platform,time,p.x);
 const overhead=grounded&&obstaclesOn(level,platform).find(h=>h.kind==='gantry');
 const underGantry=overhead?.kind==='gantry'&&Math.abs(p.x-overhead.x)<overhead.w/2+8-.1;
 p.duck=grounded&&(input.duck===true||!!p.duck&&underGantry);
 p.coyote=grounded?.105:Math.max(0,p.coyote-dt);
 p.buffer=p.duck||ladder?0:input.jump?.13:Math.max(0,p.buffer-dt);
 const direction=cart?1:input.dir||0;
 let carry=0;
 if(grounded&&platform.belt){
  const [begin,end]=beltBounds(platform);
  if(p.x>=begin&&p.x<=end)carry=platform.belt*62;
 }
 const downhill=cart&&platform?.rail&&surfaceHeight(platform,time,p.x+3)>surfaceHeight(platform,time,p.x);
 const speed=cart?(downhill?269:218):p.duck?127:SPEED;
 p.vx=approach(p.vx,direction*speed+carry,(direction?1250:1550)*dt);
 if(direction)p.face=direction;
 if(p.coyote>0&&p.buffer>0){
  p.vy=-JUMP;p.ground=null;p.coyote=0;p.buffer=0;
 }else if(!grounded)p.ground=null;
 const previousX=p.x;
 p.x=clamp(p.x+p.vx*dt,24,level.length-15);
 const y0=p.y;
 if(p.ground!==null&&touches(p.x,platform,time)){
  p.y=surfaceHeight(platform,time,p.x);p.vy=0;
 }else{
  p.ground=null;
  p.vy+=GRAVITY*dt;
  p.y+=p.vy*dt;
  if(p.vy>=0)for(const next of supports(level,p.x)){
   if(bridgeGone(next,time)||!touches(p.x,next,time))continue;
   const y=surfaceHeight(next,time,p.x);
   if(y0<=Math.max(y,surfaceHeight(next,time-dt,previousX))+2&&p.y>=y){
    p.y=y;p.vy=0;p.ground=next.id;break;
   }
  }
 }
 for(const floor of supports(level,p.x))for(const h of obstaclesOn(level,floor)){
  const pos=hazardPosition(h,time);
  const radius=h.w/2+8,left=pos.x-radius,right=pos.x+radius;
  if(p.x<=left||p.x>=right)continue;
  if(isBarrier(h.kind)){
   const head=p.y-(p.duck?DUCK_HEIGHT:STANDING_HEIGHT);
   if(p.y<=pos.y||head>=pos.bottom)continue;
   if(previousX<=left||previousX>=right){
    p.x=previousX<=left?left:right;p.vx=0;
    if(p.ground!==null)p.y=surfaceHeight(level.terrain[p.ground],time,p.x);
    if(cart){respawn(p,level);return;}
   }else if(h.kind==='press'){
    respawn(p,level);return;
   }
  }else if(pos.active&&p.y>pos.y+7&&p.y-(p.duck?DUCK_HEIGHT:42)<pos.y+h.h-2){
   respawn(p,level);
   return;
  }
 }
 if(p.y>(p.stage===1?453:514)){respawn(p,level);return;}
 const cp=level.checkpointByPlatform.get(p.ground);
 if(cp>p.checkpoint&&p.x>=level.checkpoints[cp].x)p.checkpoint=cp;
 if(p.x>=level.finish&&p.ground===level.terrain.length-1){
  const cross=previousX<level.finish?time-dt*(p.x-level.finish)/(p.x-previousX):time;
  p.splits.push(cross-(p.splits.reduce((sum,n)=>sum+n,0)));
  if(p.stage===STAGES.length-1){p.finishedAt=cross;p.vx=0;return;}
  p.stage++;
  p.x=96;p.y=BASE;p.vx=0;p.vy=0;p.ground=0;p.checkpoint=-1;p.recovery=.55;
  p.coyote=0;p.buffer=0;p.duck=false;
  Object.assign(p,resetSegment());
 }
}

// Preview at most one tick without predicting a respawn, a stage change or a result.
export function projectRunner(r,input,time,dt){
 if(dt<=0)return r;
 const next={...r,splits:[...r.splits]};
 stepRunner(next,input,time,Math.min(STEP,dt));
 return next.stage===r.stage&&next.falls===r.falls&&next.finishedAt===r.finishedAt?next:r;
}
function respawn(p,level){
 const cp=level.checkpoints[p.checkpoint];
 p.x=cp?.x??96;p.y=cp?.y??BASE;p.ground=cp?cp.platform:0;
 p.vx=0;p.vy=0;p.coyote=0;p.buffer=0;p.duck=false;
 p.falls++;p.recovery=1.3;
 Object.assign(p,resetSegment());
}

export function botInput(p,time,index){
 if(p.finishedAt!==null)return {dir:0,jump:false};
 const level=STAGES[p.stage],section=segmentAt(level,p.x);
 const platform=p.ground===null?null:level.terrain[p.ground];
 if(section?.kind==='swim'&&p.x>=section.waterStart)return swimInput(p,section,time);
 if(section?.kind==='ropes'){
  if(p.grip>=0){
   const rope=section.ropes[p.grip];
   return {dir:1,jump:p.x>=rope.x+15+(index%4)*6};
  }
  return {dir:1,jump:platform?.id===section.entry&&platform.x+platform.w-p.x<20};
 }
 if(section?.kind==='escape'&&!p.escaped){
  if(p.climbing)return {dir:0,vertical:-1};
  const ladder=section.ladders.find(l=>p.y>l.top+1&&p.y<=l.bottom+8);
  if(ladder&&Math.abs(p.x-ladder.x)<20)return {dir:0,vertical:-1};
  if(ladder&&p.x>ladder.x+20&&p.x<ladder.x+34)return {dir:-1,vertical:-1};
 }
 if(section?.kind==='gears'){
  if(!platform)return {dir:1};
  return gearInput(p,time,level,section,platform);
 }
 if(!platform)return {dir:1,jump:false};
 let h=null,center=Infinity;
 for(const candidate of obstaclesOn(level,platform)){
  const x=candidate.kind==='drum'?hazardPosition(candidate,time).x:candidate.x;
  if(x+candidate.w/2+12>=p.x&&x<center){h=candidate;center=x;}
 }
 const gap=platformX(platform,time)+platform.w-p.x;
 if(h?.kind==='gantry'&&Math.abs(h.x-p.x)<h.w/2+27)return {dir:1,jump:false,duck:true};
 if(h&&timedBarrier(h.kind)&&h.x>=p.x-h.w/2-8&&h.x-p.x<h.w/2+45){
  const safe=hazardPosition(h,time).clearance>=STANDING_HEIGHT;
  const stillSafe=hazardPosition(h,time+.44+(index%4)*.05).clearance>=STANDING_HEIGHT;
  return {dir:(safe&&stillSafe)||p.x>h.x-h.w/2?1:0,jump:false};
 }
 const obstacle=h&&!isBarrier(h.kind)&&center>=p.x-4&&center-p.x<120;
 if(obstacle||gap<26){
  // Use the same collision and jump rules as the human players.
  const trial={...p,splits:[...p.splits]};
  for(let frame=0;frame<36;frame++){
   stepRunner(trial,{dir:1,jump:frame===0},time+frame*STEP);
   if(trial.falls!==p.falls)break;
   if(trial.ground!==null&&frame>1){
    const futureCenter=h?.kind==='drum'?hazardPosition(h,time+frame*STEP).x:center;
    const clear=obstacle&&trial.x>futureCenter+h.w/2+46||trial.ground>p.ground;
    if(clear)return {dir:1,jump:true};
    break;
   }
  }
 }
 const relaxing=platform.w===270&&p.x-platform.x>107&&p.x-platform.x<184;
 return {dir:relaxing&&time%(2+index*.08)<index*.09?0:1,jump:gap<5};
}

function gearInput(p,time,level,s,platform){
 const target=platform.motion?.type==='gear'?platform.motion.index+1:0;
 const gap=platformX(platform,time)+platform.w-p.x;
 if(gap>29)return {dir:1};
 const wait={dir:0};
 for(const dir of [1,0]){
  const trial={...p,splits:[]};
  for(let f=0;f<42;f++){
   stepRunner(trial,{dir,jump:f===0},time+f*STEP);
   if(trial.falls!==p.falls)break;
   if(trial.ground!==null&&f>2){
    const deck=level.terrain[trial.ground];
    const reached=deck.id===s.exit?s.gears.length:deck.motion?.type==='gear'?deck.motion.index:-1;
    if(reached>=target)return {dir,jump:true};
    break;
   }
  }
 }
 return wait;
}

export function standings(players){
 return [...players].sort((a,b)=>(a.runner.finishedAt??Infinity)-(b.runner.finishedAt??Infinity)
  ||totalProgress(b.runner)-totalProgress(a.runner)||a.runner.falls-b.runner.falls||a.slot-b.slot);
}
