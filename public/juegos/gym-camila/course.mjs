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
const SPACING=420,BASE=337;
const obstacleSize={crate:[39,43],barrel:[52,29],steam:[38,53],spikes:[61,22],log:[59,23],
 drum:[35,35],gantry:[108,145],gate:[52,138],press:[84,145]};
export const TERRAIN_PROFILES=Object.freeze({
 ramp:[[0,0],[.19,0],[.68,-42],[.8,-42],[1,0]],
 terrace:[[0,0],[.15,0],[.22,-17],[.39,-17],[.47,-34],[.64,-34],[.75,-17],[.89,-17],[1,0]],
 arch:[[0,0],[.11,-12],[.24,-24],[.41,-31],[.59,-31],[.76,-24],[.89,-12],[1,0]],
 cradle:[[0,0],[.12,-12],[.25,8],[.42,22],[.58,22],[.75,8],[.88,-12],[1,0]]
});
const timedBarrier=kind=>kind==='gate'||kind==='press';
const isBarrier=kind=>kind==='gantry'||timedBarrier(kind);
const STANDING_HEIGHT=55,DUCK_HEIGHT=26;

function buildStage([id,title,description,accent,sequence],stage){
 const terrain=[],hazards=[],checkpoints=[],hazardsByPlatform=new Map();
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
 let x=476;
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
  checkpoints.push({x:deck.x+86,y:deck.y,platform:deck.id});
  x+=deck.w+88;
 }
 const end=put(x,490,BASE,stage===0?'rock':'concrete');
 const bins=Array.from({length:Math.ceil((end.x+end.w)/SPACING)+1},()=>[]);
 for(const p of terrain)for(let j=Math.floor((p.x-16)/SPACING);j<=Math.floor((p.x+p.w+16)/SPACING);j++)bins[Math.max(0,j)].push(p);
 const checkpointByPlatform=new Map(checkpoints.map((point,index)=>[point.platform,index]));
 return {id,title,description,accent,terrain,hazards,hazardsByPlatform,bins,checkpoints,checkpointByPlatform,finish:end.x+290,length:end.x+end.w};
}

export const STAGES=stages.map(buildStage);
export const TOTAL_DISTANCE=STAGES.reduce((n,s)=>n+s.finish-96,0);
export const START_DELAY=5;
const offsets=STAGES.map((_,i)=>STAGES.slice(0,i).reduce((n,s)=>n+s.finish-96,0));
export const atHeight=(p,time)=>p.amplitude?p.y+Math.sin(time*1.8+p.id*.87)*p.amplitude:p.y;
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
export const spawn=()=>({stage:0,x:96,y:BASE,vx:0,vy:0,ground:0,face:1,checkpoint:-1,falls:0,recovery:0,coyote:0,buffer:0,duck:false,finishedAt:null,splits:[]});
const supports=(level,x)=>level.bins[Math.floor(x/SPACING)]||[];
const noObstacles=Object.freeze([]);
const obstaclesOn=(level,platform)=>level.hazardsByPlatform.get(platform.id)||noObstacles;
const touches=(x,p)=>x>=p.x-RADIUS&&x<=p.x+p.w+RADIUS;
const approach=(from,to,amount)=>from+clamp(to-from,-amount,amount);

export function stepRunner(p,input,time,dt=STEP){
 if(p.finishedAt!==null||time<0)return;
 const level=STAGES[p.stage];
 if(p.recovery>0){p.recovery=Math.max(0,p.recovery-dt);return;}
 const platform=p.ground===null?null:level.terrain[p.ground];
 const grounded=!!platform&&touches(p.x,platform);
 if(grounded)p.y=surfaceHeight(platform,time,p.x);
 const overhead=grounded&&obstaclesOn(level,platform).find(h=>h.kind==='gantry');
 const underGantry=overhead?.kind==='gantry'&&Math.abs(p.x-overhead.x)<overhead.w/2+8-.1;
 p.duck=grounded&&(input.duck===true||!!p.duck&&underGantry);
 p.coyote=grounded?.105:Math.max(0,p.coyote-dt);
 p.buffer=p.duck?0:input.jump?.13:Math.max(0,p.buffer-dt);
 const direction=input.dir||0;
 let carry=0;
 if(grounded&&platform.belt){
  const [begin,end]=beltBounds(platform);
  if(p.x>=begin&&p.x<=end)carry=platform.belt*62;
 }
 p.vx=approach(p.vx,direction*(p.duck?127:SPEED)+carry,(direction?1250:1550)*dt);
 if(direction)p.face=direction;
 if(p.coyote>0&&p.buffer>0){
  p.vy=-JUMP;p.ground=null;p.coyote=0;p.buffer=0;
 }else if(!grounded)p.ground=null;
 const previousX=p.x;
 p.x=clamp(p.x+p.vx*dt,24,level.length-15);
 const y0=p.y;
 if(p.ground!==null&&touches(p.x,platform)){
  p.y=surfaceHeight(platform,time,p.x);p.vy=0;
 }else{
  p.ground=null;
  p.vy+=GRAVITY*dt;
  p.y+=p.vy*dt;
  if(p.vy>=0)for(const next of supports(level,p.x)){
   if(!touches(p.x,next))continue;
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
 }
}

function respawn(p,level){
 const cp=level.checkpoints[p.checkpoint];
 p.x=cp?.x??96;p.y=cp?.y??BASE;p.ground=cp?.platform??0;
 p.vx=0;p.vy=0;p.coyote=0;p.buffer=0;p.duck=false;
 p.falls++;p.recovery=1.3;
}

export function botInput(p,time,index){
 if(p.finishedAt!==null||p.ground===null)return {dir:1,jump:false};
 const level=STAGES[p.stage],platform=level.terrain[p.ground];
 let h=null,center=Infinity;
 for(const candidate of obstaclesOn(level,platform)){
  const x=candidate.kind==='drum'?hazardPosition(candidate,time).x:candidate.x;
  if(x+candidate.w/2+12>=p.x&&x<center){h=candidate;center=x;}
 }
 const gap=platform.x+platform.w-p.x;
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

export function standings(players){
 return [...players].sort((a,b)=>(a.runner.finishedAt??Infinity)-(b.runner.finishedAt??Infinity)
  ||totalProgress(b.runner)-totalProgress(a.runner)||a.runner.falls-b.runner.falls||a.slot-b.slot);
}
