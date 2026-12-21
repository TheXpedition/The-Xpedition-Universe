import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createGymCamila} from '../world-gym-camila.mjs';
import {GYM_CAST,GUIDE_SECONDS,START_DELAY,STAGES,atHeight,beltBounds,botInput,hazardPosition,ladderBlocksJump,platformX,projectRunner,readSegmentFrame,resumeRunner,segmentFrame,surfaceHeight,STEP,spawn,stepRunner,upgradeRunnerLayout} from '../public/juegos/gym-camila/course.mjs';
import {boulderAt,bridgeGone,OXYGEN,personalBoulderAt,ropeEnd,segmentAt,swimCell} from '../public/juegos/gym-camila/segments.mjs';
import {WORLD_CHALLENGE_CARDS} from '../public/juegos/world-challenge-cards.mjs';
import {GYM_ATLAS,GYM_MOTIONS,runnerMotion} from '../public/juegos/gym-camila/motion.mjs';
import sharp from 'sharp';

test('local rendering samples between physics ticks without advancing the real runner',()=>{
 const runner=spawn(),input={dir:1,jump:false};
 for(let i=0;i<12;i++)stepRunner(runner,input,i*STEP);
 const original=structuredClone(runner),time=12*STEP;
 const half=projectRunner(runner,input,time+STEP/2,STEP/2);
 const full=projectRunner(runner,input,time+STEP,STEP);
 assert(half.x>runner.x&&half.x<full.x);
 assert.deepEqual(runner,original);
 assert.deepEqual(projectRunner(runner,input,time+STEP,STEP*2),full);
 const falling={...runner,y:5000,ground:false};
 assert.equal(projectRunner(falling,input,time+STEP/2,STEP/2),falling);
});

function setup(snapshot){
 const peers=new Map(),views=new Map(),frames=new Map(),errors=new Map();
 let time=10000,backup=snapshot&&JSON.stringify(snapshot);
 const db={one:async sql=>sql.includes('world_contestants')?null:backup&&{state:backup},run:async(_sql,_id,data)=>{backup=data;}};
 const gym=createGymCamila({db,peers,autoTick:false,now:()=>time,canDirect:user=>user.id==='staff',canPlay:()=>true,
  beforeStart:async()=>{},send:(c,m)=>{
   if(m.type==='gym-state')views.set(c.user.id,m.game);
   if(m.type==='gym-frame')frames.set(c.user.id,m);
   if(m.type==='gym-error')errors.set(c.user.id,m.message);
  }});
 async function connect(id,characterId){
  const c={user:{id,name:id},characterId,ws:{readyState:1}};
  peers.set(id,c);
  await act(c,'subscribe');return c;
 }
 function act(c,action,m={}){
  return gym.handle(c,{type:'gym',gameId:views.get(c.user.id)?.id,action,...m});
 }
 function tick(){time+=1000*STEP;gym.tick(time);}
 return {gym,act,connect,tick,views,errors,frames,backup:()=>JSON.parse(backup)};
}

test('the common lobby is staff-only, excludes Leandro and fills bots only by request',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const [staff,a,viewer]=await Promise.all([f.connect('staff',null),f.connect('player','alice'),f.connect('viewer','leandro')]);
 assert.equal(WORLD_CHALLENGE_CARDS.find(c=>c.id==='gym-camila').lobby,'/juegos/gym-camila/');
 await f.act(a,'open');assert.match(f.errors.get('player'),/staff/);
 await f.act(staff,'open');assert.deepEqual(f.views.get('player').players.map(p=>[p.id,p.ready]),[['player',true]]);
 assert.equal(f.views.get('viewer').canJoin,false);
 await f.act(viewer,'join');assert.match(f.errors.get('viewer'),/activo/);
 await f.act(staff,'fillBots');assert.deepEqual(f.views.get('staff').players.map(p=>p.characterId),GYM_CAST);
 await f.act(staff,'fillUsers');assert.equal(f.views.get('staff').players.filter(p=>!p.bot).length,1);
 await f.act(staff,'removeBots');assert.deepEqual(f.views.get('staff').players.map(p=>p.id),['player']);
 await f.act(staff,'start');assert.match(f.errors.get('staff'),/13 plazas/);
 await f.act(staff,'fillBots');await f.act(staff,'start');assert.equal(f.views.get('staff').phase,'playing');
 assert.equal(f.views.get('viewer').watching,true);
 await f.act(staff,'pause');const frozen=f.frames.get('staff').time;
 for(let i=0;i<60;i++)f.tick();
 assert.equal(f.frames.get('staff').time,frozen);
 await f.act(staff,'resume');for(let i=0;i<60;i++)f.tick();
 assert(f.frames.get('staff').time>frozen);
 await f.act(staff,'cancel');assert.equal(f.views.get('player').phase,'cancelled');
});

test('joining an open lobby is automatic, leaving is respected, and the guide precedes the race clock',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const staff=await f.connect('staff',null);
 await f.act(staff,'open');
 const racer=await f.connect('racer','alice');
 assert.equal(f.views.get('racer').players[0].ready,true);
 await f.act(racer,'leave');
 f.gym.disconnect(racer);
 const back=await f.connect('racer','alice');
 assert.equal(f.views.get('racer').players.length,0);
 await f.act(back,'join');
 assert.equal(f.views.get('racer').players[0].ready,true);
 await f.act(staff,'fillBots');await f.act(staff,'start');
 assert.equal(f.frames.get('staff').time,-25);
 f.act(back,'motion',{dir:1,jump:true,seq:1});
 for(let i=0;i<GUIDE_SECONDS/STEP;i++)f.tick();
 const end=f.frames.get('staff');
 assert(Math.abs(end.time+START_DELAY)<.001);
 assert.deepEqual(end.players.find(p=>p[0]==='racer').slice(1,4),[0,96,337]);
 for(let i=0;i<(START_DELAY+1)/STEP;i++)f.tick();
 assert(Math.abs(f.frames.get('staff').time-1)<.001);
 assert.deepEqual(f.frames.get('staff').players.find(p=>p[0]==='racer').slice(1,4),[0,96,337]);
});

test('13 participant sessions race from the same start to the same finish and persist their complete times',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const staff=await f.connect('staff',null);
 const racers=await Promise.all(GYM_CAST.map(id=>f.connect(id,id)));
 await f.act(staff,'open');await f.act(staff,'start');
 const roster=f.views.get('staff').players;
 assert.equal(roster.length,13);assert(roster.every(p=>!p.bot));
 assert(f.frames.get('staff').players.every(p=>p[1]===0&&p[2]===96&&p[3]===337));
 const drivers=roster.map(p=>({peer:racers.find(c=>c.user.id===p.id),runner:spawn(),sections:new Set(),swim:0,chase:0}));
 assert.equal(f.frames.get('staff').time,-(GUIDE_SECONDS+START_DELAY));
 let raceTime=-(GUIDE_SECONDS+START_DELAY);
 for(let frame=1;frame<=30*1300&&f.views.get('staff').phase==='playing';frame++){
  raceTime+=STEP;
  drivers.forEach((driver,i)=>{
   const {peer,runner,sections}=driver;
   const input=botInput(runner,raceTime,i);
   f.act(peer,'motion',{seq:frame,...input});
   stepRunner(runner,input,raceTime);
   const section=segmentAt(STAGES[runner.stage],runner.x);
   if(section&&runner.section===section.kind)sections.add(runner.stage+':'+section.sector);
   if(runner.sinking)driver.swim+=STEP;
   if(runner.section==='chase')driver.chase+=STEP;
  });
  f.tick();
 }
 assert.equal(f.views.get('staff').phase,'finished');
 const results=f.gym.results();
 assert.equal(results.length,13);
 assert(results.every(r=>r.completed&&r.stages===3&&r.time>=17*60&&r.time<21*60));
 assert.deepEqual(results.map(r=>r.time),results.map(r=>r.time).sort((a,b)=>a-b));
 for(const driver of drivers){
  const expected=STAGES.flatMap((stage,index)=>stage.segments.map(s=>index+':'+s.sector));
  assert.deepEqual([...driver.sections],expected);
  assert(driver.swim>4.5*60&&driver.swim<6*60);
  assert(driver.chase>=45&&driver.chase<=65);
 }
 await f.gym.close();
 assert(f.backup().players.every(p=>p.runner.splits.length===3));
});

test('short obstacles recur, the longer bridge stays unique, and the underwater route is unchanged',()=>{
 const [canyon,dam,foundry]=STAGES;
 const ropes=canyon.segments.filter(s=>s.kind==='ropes');
 const bridge=canyon.segments.filter(s=>s.kind==='bridge');
 const escapes=dam.segments.filter(s=>s.kind==='escape');
 const underwater=dam.segments.filter(s=>s.kind==='swim');
 const gears=foundry.segments.filter(s=>s.kind==='gears');
 assert.deepEqual(ropes.map(s=>s.ropes.length),[5,7,8]);
 assert.equal(bridge.length,1);
 assert.equal(bridge[0].planks.length,52);
 assert.equal(bridge[0].planks.filter(p=>p.kind==='steel').length,2);
 assert.deepEqual(escapes.map(s=>s.ladders.length),[4,5,5]);
 assert.equal(underwater.length,1);
 assert.equal(underwater[0].waterEnd-underwater[0].waterStart,51*650);
 assert.deepEqual(gears.map(s=>s.gears.length),[3,4,5]);

 const savedSwimmer={...spawn(),stage:1,x:35685+950,y:201,section:'swim',sinking:true,oxygen:13,ground:null};
 const swimmer=upgradeRunnerLayout(savedSwimmer,2);
 assert.equal(swimmer.x-underwater[0].waterStart,950);
 assert.equal(swimmer.y,201);
 assert.equal(swimmer.oxygen,13);
 assert.equal(swimmer.sinking,true);

 const oldBridge={...spawn(),x:38800,y:351,section:'bridge',ground:null};
 const runner=upgradeRunnerLayout(oldBridge,2);
 const checkpoint=STAGES[0].checkpoints[bridge[0].firstCheckpoint];
 assert.equal(runner.x,checkpoint.x);
 assert.equal(runner.ground,checkpoint.platform);
 assert.equal(runner.falls,oldBridge.falls);
});

test('shared ropes grab independently, release immediately and synchronize their movement state',()=>{
 const level=STAGES[0],s=level.segments.find(s=>s.kind==='ropes');
 const time=4,hand=ropeEnd(s.ropes[0],time);
 const racers=Array.from({length:2},()=>({...spawn(),x:hand.x,y:hand.y+34,ground:null,checkpoint:level.checkpointByPlatform.get(s.entry)}));
 for(const runner of racers){stepRunner(runner,{dir:1},time);assert.equal(runner.grip,0);}
 stepRunner(racers[0],{dir:1,jump:true},time+STEP);
 assert.equal(racers[0].grip,-1);
 assert(racers[0].vx>0&&racers[0].vy<0);
 assert.equal(racers[1].grip,0);
 assert.equal(readSegmentFrame(segmentFrame(racers[0])).released,0);
});

test('a disconnect parks only the runner, restores the same race, and cannot carry progress into a new race',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const [staff,player,other]=await Promise.all([f.connect('staff',null),f.connect('andromeda','andromeda'),f.connect('ivy','ivy')]);
 const row=(frames,id)=>frames.get('staff').players.find(r=>r[0]===id);
 async function start(){
  await f.act(staff,'open');await f.act(staff,'fillBots');await f.act(staff,'start');
 }
 await start();
 const id=f.views.get('staff').id;
 for(let frame=0;frame<174+GUIDE_SECONDS/STEP;frame++)f.tick();
 for(let seq=1;seq<=17;seq++){f.act(player,'motion',{dir:1,seq});f.tick();}
 f.act(player,'motion',{dir:1,jump:true,seq:18});
 for(let frame=0;frame<4;frame++)f.tick();
 const before=row(f.frames,'andromeda'),clock=f.frames.get('staff').time;
 assert(before[2]>145&&before[3]<315);
 f.gym.disconnect(player);
 for(let seq=1;seq<=75;seq++){f.act(other,'motion',{dir:seq<30?1:0,seq});f.tick();}
 const stopped=row(f.frames,'andromeda');
 assert.equal(f.views.get('staff').players.find(p=>p.id==='andromeda').connected,false);
 assert.deepEqual(stopped.slice(1,4),before.slice(1,4));
 assert.equal(stopped[8],before[8]);assert.equal(stopped[9],before[9]);
 assert(row(f.frames,'ivy')[2]>110);
 assert(f.frames.get('staff').time>clock+2);

 const back=await f.connect('andromeda','andromeda');
 assert.equal(f.views.get('andromeda').id,id);
 assert.deepEqual(row(f.frames,'andromeda').slice(1,4),before.slice(1,4));
 assert.equal(f.views.get('staff').players.find(p=>p.id==='andromeda').connected,true);
 f.gym.disconnect(back);await f.gym.close();
 const saved=f.backup(),restored=setup(saved);t.after(()=>restored.gym.close());
 const restoredStaff=await restored.connect('staff',null);
 const restoredPlayer=await restored.connect('andromeda','andromeda');
 assert.equal(restored.views.get('andromeda').id,id);
 assert.equal(row(restored.frames,'andromeda')[2],stopped[2]);
 await restored.act(restoredStaff,'cancel');
 await restored.act(restoredStaff,'open');
 await restored.connect('ivy','ivy');
 await restored.act(restoredStaff,'fillBots');await restored.act(restoredStaff,'start');
 assert.notEqual(restored.views.get('andromeda').id,id);
 restored.act(restoredPlayer,'motion',{gameId:id,dir:1,jump:true,seq:1});
 for(let frame=0;frame<190+GUIDE_SECONDS/STEP;frame++)restored.tick();
 assert.equal(row(restored.frames,'andromeda')[2],96);
 assert.equal(row(restored.frames,'andromeda')[3],337);
});

test('resuming preserves oxygen and the local obstacle timer and realigns a moving platform',()=>{
 const dam=STAGES[1],swim=dam.segments.find(s=>s.kind==='swim'),escape=dam.segments.find(s=>s.kind==='escape');
 const swimming={...spawn(),stage:1,x:swim.waterStart+345,y:231,section:'swim',sinking:true,ground:null,oxygen:8,parkedAt:17};
 resumeRunner(swimming,26);
 assert.equal(swimming.x,swim.waterStart+345);assert.equal(swimming.y,231);assert.equal(swimming.oxygen,8);
 assert.equal(swimming.parkedAt,undefined);
 const lift=dam.terrain.find(p=>p.motion?.type==='slide');
 const climbing={...spawn(),stage:1,x:platformX(lift,20)+43,y:lift.y,section:'escape',ground:lift.id,parkedAt:20,entered:16,checkpoint:escape.firstCheckpoint};
 resumeRunner(climbing,25);
 assert.equal(climbing.entered,21);
 assert.equal(climbing.x,platformX(lift,25)+43);
 assert.equal(climbing.y,lift.y);
 assert.equal(climbing.checkpoint,escape.firstCheckpoint);
});

test('jump stays off at each ladder and resumes immediately on the upper deck',()=>{
 const dam=STAGES[1];
 for(const climb of dam.segments.filter(s=>s.kind==='escape')){
  const ladder=climb.ladders[0],time=10;
  const p={...spawn(),stage:1,x:ladder.x,y:ladder.bottom,ground:climb.entry,section:'escape',entered:time};
  assert(ladderBlocksJump(p));
  stepRunner(p,{jump:true},time);
  assert.equal(p.y,ladder.bottom);
  assert.equal(p.buffer,0);
  stepRunner(p,{jump:true,vertical:-1},time+STEP);
  assert.equal(p.climbing,true);
  for(let i=2;i<32&&p.climbing;i++)stepRunner(p,{jump:true,vertical:-1},time+i*STEP);
  assert.equal(p.y,ladder.top);
  assert.equal(p.ground,climb.ladderDecks[0]);
  assert.equal(ladderBlocksJump(p),false);
  stepRunner(p,{jump:true},time+1.1);
  assert(p.y<ladder.top,'the first jump at the upper deck should work');
 }
 const ordinary=spawn();
 stepRunner(ordinary,{jump:true},1);
 assert(ordinary.y<337,'jump also works outside the ladder segments');
});

test('a later runner starts a separate boulder without moving another runner’s boulder',()=>{
 const section=STAGES[0].segments.find(seg=>seg.kind==='chase');
 const ahead={...spawn(),x:section.begin+1800,section:'chase',entered:20};
 const newcomer={...spawn(),x:section.begin,section:'chase',entered:31};
 const first=personalBoulderAt(section,ahead,31);
 assert(first>section.begin+1400,'the boulder has gained speed in the chase');
 assert.equal(personalBoulderAt(section,newcomer,31),section.begin-225);
 assert.equal(personalBoulderAt(section,ahead,31),first);
 assert(personalBoulderAt(section,ahead,32)>first);
 assert.equal(personalBoulderAt(section,{...ahead,section:null},32),null);
 assert.equal(personalBoulderAt(section,{...ahead,x:section.end},32),null);
});

test('checkpoints recover runners from the boulder and oxygen loss, and bubbles refill air',()=>{
 const chase=STAGES[0].segments.find(s=>s.kind==='chase');
 const danger=boulderAt(chase,59,0);
 assert(boulderAt(chase,21,0)-boulderAt(chase,20,0)>boulderAt(chase,2,0)-boulderAt(chase,1,0));
 const first={...spawn(),x:danger+22,section:'chase',ground:null,checkpoint:STAGES[0].checkpointByPlatform.get(chase.entry)};
 stepRunner(first,{dir:0},59);
 assert.equal(first.x,STAGES[0].checkpoints[first.checkpoint].x);
 assert.equal(first.falls,1);
 const s=STAGES[1].segments.find(s=>s.kind==='swim'),bubble=swimCell(s,0,0);
 const cp=STAGES[1].checkpointByPlatform.get(s.entry);
 const second={...spawn(),stage:1,x:bubble.bubble,y:bubble.y,ground:null,sinking:true,section:'swim',oxygen:.01,checkpoint:cp};
 stepRunner(second,{dir:0},1);
 assert(second.oxygen>OXYGEN-1);
 second.oxygen=.01;second.x=bubble.bubble+90;
 stepRunner(second,{dir:0},1+STEP);
 assert.equal(second.falls,1);
 assert.equal(second.x,STAGES[1].checkpoints[cp].x);
});

test('horizontal platforms carry runners, bridge pieces fall, and old progress maps onto the expanded route',()=>{
 const level=STAGES[1],lift=level.terrain.find(p=>p.motion?.type==='slide'),left=platformX(lift,1);
 const r={...spawn(),stage:1,x:left+lift.w/2,y:lift.y,ground:lift.id,section:'escape',escaped:true};
 stepRunner(r,{dir:0},1+STEP);
 assert.equal(r.ground,lift.id);
 assert(Math.abs(r.x-(platformX(lift,1+STEP)+lift.w/2))<.01);
 const bridge=STAGES[0].terrain.find(p=>p.collapse);
 assert([0,1,2,3,4,5,6].some(t=>bridgeGone(bridge,t)));
 const versionOne={...spawn(),x:STAGES[0].inserts[0].legacyStart+90,checkpoint:3,ground:25};
 const v2=upgradeRunnerLayout(versionOne);
 assert(v2.x>versionOne.x);
 assert.equal(v2.ground,STAGES[0].originalTerrain[versionOne.ground]);
 assert.equal(v2.checkpoint,STAGES[0].originalCheckpoints[3]);
});

test('all thirteen athletes have individual frame sequences and react to jump, landing and finish',async()=>{
 const raw=spawn(),idle=runnerMotion(raw,0);
 const running=runnerMotion({...raw,vx:220},.05,idle);
 const takeoff=runnerMotion({...raw,vx:220,ground:null,vy:-400},.1,running);
 const descent=runnerMotion({...raw,vx:220,ground:null,vy:260},.9,takeoff);
 const landing=runnerMotion(raw,.96,descent);
 for(const [frame,phase] of [[idle,'idle'],[running,'run'],[takeoff,'jump'],[descent,'jump'],[landing,'land'],
  [runnerMotion({...raw,duck:true},1),'crouch'],[runnerMotion({...raw,finishedAt:3},4),'finish']]){
  const clip=GYM_MOTIONS[phase];
  assert.equal(frame.action,phase);
  assert(frame.index>=clip.first&&frame.index<clip.first+clip.count);
 }
 assert.notEqual(takeoff.index,descent.index);
 assert(landing.landedNow);
 for(const id of GYM_CAST){
  const asset=new URL('../public/juegos/gym-camila/art/motion/'+id+'.webp',import.meta.url);
  const sprite=sharp(fileURLToPath(asset));
  const {width,height,hasAlpha}=await sprite.metadata();
  const total=Object.values(GYM_MOTIONS).reduce((n,clip)=>n+clip.count,0);
  assert.equal(width,GYM_ATLAS.columns*GYM_ATLAS.width);
  assert.equal(height,Math.ceil(total/GYM_ATLAS.columns)*GYM_ATLAS.height);
  assert(hasAlpha,id);
 }
});

test('gantries require crouching, gates open on a timer and presses reset a runner caught underneath',()=>{
 const at=(stage,platform,x,time)=>({...spawn(),stage,x,y:atHeight(platform,time),ground:platform.id});
 const move=(runner,time,frames,controls)=>{
  for(let i=0;i<frames;i++)stepRunner(runner,{...controls,jump:controls.jump&&i===0},time+i*STEP);
 };
 const gantry=STAGES[0].hazards.find(h=>h.kind==='gantry');
 const stand=at(0,gantry.platform,gantry.x-86,0);
 move(stand,0,32,{dir:1,jump:true});
 assert(stand.x<gantry.x-gantry.w/2,'a jump cannot bypass the overhead beam');
 move(stand,1.1,58,{dir:1,duck:true});
 assert(stand.x>gantry.x+gantry.w/2);
 assert.equal(stand.duck,true);
 const gate=STAGES[1].hazards.find(h=>h.kind==='gate');
 const closedAt=Math.ceil(gate.phase/4.6)*4.6-gate.phase+.05;
 const waiting=at(1,gate.platform,gate.x-64,closedAt);
 move(waiting,closedAt,26,{dir:1,duck:true});
 assert(waiting.x<gate.x-gate.w/2,'a closed floodgate blocks even a crouched runner');
 move(waiting,closedAt+2,35,{dir:1});
 assert(waiting.x>gate.x+gate.w/2);
 const press=STAGES[2].hazards.find(h=>h.kind==='press');
 const pressAt=Math.ceil(press.phase/4.6)*4.6-press.phase+.08;
 const caught=at(2,press.platform,press.x,pressAt);
 stepRunner(caught,{},pressAt);
 assert.equal(caught.falls,1);
 assert.equal(caught.recovery,1.3);
});

test('the two conveyor directions move a stationary runner and the drum rolls along the platform',()=>{
 for(const direction of [-1,1]){
  const platform=STAGES[2].terrain.find(p=>p.belt===direction),[start,end]=beltBounds(platform),x=(start+end)/2;
  const runner={...spawn(),stage:2,x,y:platform.y,ground:platform.id};
  for(let frame=0;frame<15;frame++)stepRunner(runner,{},frame*STEP);
  assert.equal(Math.sign(runner.x-x),direction);
 }
 const drum=STAGES[0].hazards.find(h=>h.kind==='drum');
 const initial=hazardPosition(drum,0),rolled=hazardPosition(drum,1);
 assert.notEqual(initial.x,rolled.x);
 assert.notEqual(initial.angle,rolled.angle);
});

test('the race contains varied surfaces and decks with multiple separated obstacles',()=>{
 for(const stage of STAGES){
  const shapes=new Set(stage.terrain.map(deck=>deck.profile).filter(Boolean));
  assert(shapes.size>=3);
  assert(stage.hazards.length>=45);
  assert([...stage.hazardsByPlatform.values()].some(items=>items.length>1));
 }
 const stage=STAGES[0];
 const ramp=stage.terrain.find(p=>p.profile==='ramp'&&!stage.hazardsByPlatform.has(p.id));
 assert(ramp);
 const start=ramp.x+ramp.w*.21;
 const runner={...spawn(),x:start,y:surfaceHeight(ramp,0,start),ground:ramp.id};
 for(let index=0;index<12;index++){
  const time=index*STEP;
  stepRunner(runner,{dir:1},time);
  assert.equal(runner.ground,ramp.id);
  assert.equal(runner.y,surfaceHeight(ramp,time,runner.x));
 }
 assert(runner.y<surfaceHeight(ramp,0,start)-5,'running up an incline changes the real ground height');
 assert.equal(surfaceHeight(ramp,0,ramp.x),surfaceHeight(ramp,0,ramp.x+ramp.w));
});
