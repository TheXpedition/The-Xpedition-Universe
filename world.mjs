import {freshnessRecovery} from './public/juegos/world-food-freshness.mjs';
import {CLINICAL_BY_ID,pregnancyEligible} from './public/juegos/clinic-identities.mjs';
import {createWorldFamily} from './world-family-service.mjs';
import {applySanitationProps,sanitationZone} from './public/juegos/world-sanitation.mjs';
import {createSanitation} from './world-sanitation-service.mjs';
import {createWorldIntro} from './world-intro.mjs';
import {roomData} from './world-room-paths.mjs';
import {createWorldParticipation} from './world-participation.mjs';
import {ownsPajamas,sleepClothingFactor} from './public/juegos/world-wardrobe.mjs';
import {createWorldShop} from './world-shop-service.mjs';
import {createShelterService} from './world-shelter-service.mjs';
import {buildShelterProps,shelterForZone,mayVisitShelters,SHELTERS} from './public/juegos/world-shelters.mjs';
import {createMariaVoice} from './world-maria-voice.mjs';
import {createGripAftercare} from './world-grip-aftercare.mjs';
import {createProtocolService} from './world-protocol-service.mjs';
import {createProtocolRemoteProxy} from './protocol-remote-proxy.mjs';
import {createLastGrip} from './world-last-grip-service.mjs';
import {createLastStanding,standingCast} from './world-last-standing.mjs';
import {createHotPotato} from './world-hot-potato.mjs';
import {createGymCamila} from './world-gym-camila.mjs';
import {GYM_CAST} from './public/juegos/gym-camila/course.mjs';
import {createBonjuChef} from './world-bonju-chef-service.mjs';
import {deliverWorldPacket,deliverSharedWorldPacket} from './world-live-delivery.mjs';
import {createChefAftercare} from './world-chef-aftercare.mjs';
import {innateThermal} from './public/juegos/world-thermal-outfits.mjs';
import {syncClothing,usableGear} from './public/juegos/world-durability.mjs';
import {createWorldSurveillance} from './world-surveillance-service.mjs';
import {createWorldMemorials} from './world-memorial-service.mjs';
import {createWorldIntimacy} from './world-intimacy-service.mjs';
import {applyEncounterHealth} from './public/juegos/world-encounter-health.mjs';
import {infectionState,setInfection} from './public/juegos/world-infectious-health.mjs';
import {PRAYER_REASONS,PRAYER_DURATION} from './public/juegos/world-prayer.mjs';
import {stopActorMotion,standActor} from './world-actor-motion.mjs';
import {createWorldCharacters} from './world-character-service.mjs';
import {createSurvivalStore} from './world-survival-service.mjs';
import {buildSurvivalProps} from './public/juegos/world-survival-catalog.mjs';
import {applyWorldBeds,normalizeBeds} from './public/juegos/world-beds.mjs';
import {createWorldClinic} from './world-clinic-service.mjs';
import {createWorldLife} from './world-life-service.mjs';
import {applyCharacterHealthProfile,mobility} from './public/juegos/world-health-systems.mjs';
import {randomUUID,randomInt} from 'node:crypto';
import {WebSocketServer,WebSocket} from 'ws';
import {isStaff} from './account-roles.mjs';
import {WORLD_CHARACTERS as CHARACTERS} from './public/juegos/world-characters.mjs';
import {WORLD_ZONES,zoneById,canonicalZone} from './public/juegos/zones.mjs';
import {WORLD_MAPS} from './public/juegos/world-maps.mjs';
import {createWorldPlayer,stepWorld,jumpWorld,worldPath,nearestPortal,clearPoint,hasFloor} from './public/juegos/world-motion.mjs';
import {createCeremonies,seatPoint} from './world-ceremony.mjs';
import {objectAction,interactionPoint,seatSlots,seatPosition,DISCOVERIES} from './public/juegos/world-interactions.mjs';
import {councilAssembly} from './public/juegos/council-layout.mjs';
import {createVitals,stepVitals,recoverVitals,vitalsSnapshot,EAT_COOLDOWN_MS} from './public/juegos/world-vitals.mjs';
import {createVitalsStore} from './world-vitals-service.mjs';
import {createFoodStore} from './world-food-service.mjs';
import {worldMapVersion} from './public/juegos/world-map-version.mjs';
import {createWorldTrades} from './world-trade-service.mjs';
import {createHealthStore} from './world-health-service.mjs';
import {environmentSnapshot,environmentalHazard} from './public/juegos/world-environment.mjs';
import {createWellness,stepWellness,wellnessSnapshot,registerMeal,treatCondition,CLOTHING,MEDICINES,MEDICINE_BY_ID} from './public/juegos/world-wellness.mjs';
import {FOOD_BY_ID} from './public/juegos/world-foods.mjs';
const ids=new Set(CHARACTERS.map(c=>c.id));
const list=s=>{try{return JSON.parse(s||'[]');}catch{return [];}};
const clean=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
export function createWorld({db,json,fail,body,getSession,progression,arcade,now=Date.now,reviewStaffId='',serverConfig=null,publicPrefix=''}){
 const participation=createWorldParticipation({db,now}),intro=createWorldIntro({db,now});
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false}),clients=new Map(),standingViewers=new Map(),gymPeers=new Map();
 const characterService=createWorldCharacters({db,catalog:CHARACTERS,now,fail,onChange:async()=>{for(const c of clients.values())send(c,{type:'character-availability',characterAvailability:await characterAvailability(c.user)});}});
 async function characterContext(user){const staff=await can(user,'direct')||await can(user,'moderate'),member=await participation.role(user,{staff});return {staff,participant:member.confirmed,audience:member.role==='spectator'&&!member.confirmed,nurse:await clinic.isNurse(user.id),owned:await shop.ownedCharacters(user),hasSelection:member.role==='spectator'&&!member.confirmed||!!await characterService.ownership(user.id)};}
 async function characterAvailability(user){const pref=await preferences(user);return characterService.snapshot(user,await characterContext(user),pref.characterId);}
 const shelters=createShelterService({db,now,fail,onChange:publishShelters});
 const shelterReady=shelters.ready.then(()=>buildShelterProps(WORLD_MAPS));
 const shelterView=user=>shelters.snapshot(user).then(async view=>await can(user,'direct')?shelters.snapshot(user,{staff:true}):view);
 async function publishShelters(){
  for(const c of clients.values()){
   const home=shelterForZone(c.zone.id);
   if(home&&!c.direct&&!await canVisitShelters(c.user,c.characterId)&&(!shelters.canEnter(c.user,c.characterId,c.zone.id)||!(await shelters.identity(c.user)).active)){
    stand(c);
    try{await changeZone(c,home.outside,{force:true});}
    catch(error){
     if(error.status!==403&&error.status!==409)throw error;
     c.ws.close(1012,'Tu acceso al refugio cambió.');
     continue;
    }
   }
   send(c,{type:'shelters',shelters:await shelterView(c.user)});
  }
 }
 const shelterContext=c=>({zone:c?.zone.id,x:c?.p.x,y:c?.p.y,alive:c?.wellness.life.status==='alive'});
 const vitalsStore=createVitalsStore({db,now});
 const foodStore=createFoodStore({db,now,fail});
 const healthStore=createHealthStore({db,now});let environmentState=null;let bedCounts=normalizeBeds();const bedsReady=(async()=>{await db.run('INSERT INTO world_environment(id,state,updated) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING','beds',JSON.stringify(bedCounts),now());const row=await db.one('SELECT state FROM world_environment WHERE id=?','beds');try{bedCounts=normalizeBeds(JSON.parse(row.state));}catch{}applyWorldBeds(WORLD_MAPS,bedCounts);applySanitationProps(WORLD_MAPS);})();

 const survival=createSurvivalStore({db,now,fail,authorizeStorage:async(user,team)=>shelters.assertAccess(user,SHELTERS.find(s=>s.id===team)?.inside),onShared:shared=>{buildSurvivalProps(WORLD_MAPS,shared);broadcast({type:'survival-state',shared});}});
 const survivalReady=survival.ready.then(()=>buildSurvivalProps(WORLD_MAPS,survival.public()));
 async function survivalContext(user,teamId){await shelterReady;const c=clientFor(user);return {shelterTeam:c?shelters.teamFor(user,c.characterId):undefined,staff:await can(user,'direct'),teamId,characterId:c?.characterId,adult:CHARACTERS.find(p=>p.id===c?.characterId)?.adult===true,zone:c?.zone.id,x:c?.p.x,y:c?.p.y,firePoint:c?scatter(c.zone.id,{x:Math.max(40,Math.min(WORLD_MAPS[c.zone.id].width-40,c.p.x+125)),y:c.p.y},c.user.id):null,body:c&&structuredClone(c.wellness),vitals:c&&structuredClone(c.vitals),near:(id,kind)=>!!c&&WORLD_MAPS[c.zone.id].props.some(p=>{const v=p.survival;if(kind==='locker'&&p.personalLocker){const q=p.approach;return Math.hypot(c.p.x-q.x,c.p.y-q.y)<=125;}if(kind==='prayer'&&p.prayer||kind==='fishing'&&p.activity==='fish'){const point=interactionPoint(WORLD_MAPS[c.zone.id],p);return !!point&&Math.hypot(c.p.x-point.x,c.p.y-point.y)<=125;}if(kind==='water'&&p.activity==='drink')return Math.hypot(c.p.x-interactionPoint(WORLD_MAPS[c.zone.id],p).x,c.p.y-interactionPoint(WORLD_MAPS[c.zone.id],p).y)<=125;return v?.kind===kind&&(!id||v.id===id||kind==='chest'&&v.id===id+'-extra')&&Math.hypot(c.p.x-p.approach.x,c.p.y-p.approach.y)<=125;}),saveBody:async(b,v)=>{await healthStore.saveBody(user.id,b);await vitalsStore.save(user.id,v);}};}
 async function survivalView(user,context){const ctx=await survivalContext(user,context?.team);return context?.kind==='chest'?survival.storage(user,context.team,ctx):context?.kind==='luggage'?survival.luggage(user,context.id,ctx):survival.snapshot(user,ctx);}
 async function refreshGear(c){const value=await survival.snapshot(c.user,{staff:c.direct});c.gear=value.personal;if(c.wellness){c.wellness.pajamasOwned=await shop.ownedPajamas(c.user);syncClothing(c.gear,c.wellness);}send(c,{type:'survival-personal',data:value});}
 async function radioContacts(c){if(!c)return [];const own=await survival.radio(c.user);if(!own.ready||!own.team)return [];const result=[];for(const other of clients.values()){if(other===c||other.wellness.life.status!=='alive')continue;const v=await survival.radio(other.user);if(v.ready&&v.team===own.team)result.push({id:other.user.id,name:other.user.name,zone:other.zone.id});}return result;}
 const environmentReady=healthStore.environment().then(value=>(environmentState=value));
 async function environmentNow(){await environmentReady;return survival.environment(environmentSnapshot(environmentState,now()));}
 const perishable=items=>items.some(item=>['protein','meal','dairy'].includes(FOOD_BY_ID[item.foodId]?.category)&&item.quantity>0);
 async function ownWellness(user){const c=clientFor(user),b=c?.wellness||await healthStore.loadBody(user.id),pref=c?{characterId:c.characterId}:await preferences(user);applyCharacterHealthProfile(b,pref.characterId);b.pajamasOwned=await shop.ownedPajamas(user);const gear=c?.gear||(await survival.snapshot(user)).personal;syncClothing(gear,b);return wellnessSnapshot(b);}
 function sendWellness(c){if(c.gear)syncClothing(c.gear,c.wellness);const body=wellnessSnapshot(c.wellness),signature=JSON.stringify(body);if(signature!==c.lastWellnessWire){c.lastWellnessWire=signature;send(c,{type:'wellness',body,vitals:vitalView(c.vitals)});}}
 function nearHospital(user){const c=clientFor(user),map=WORLD_MAPS['hospital-interior'];return !!c&&c.zone.id===map.id&&map.props.some(p=>['medical-kit','medical-cabinet','medical-counter'].includes(p.type)&&Math.hypot(c.p.x-interactionPoint(map,p).x,c.p.y-interactionPoint(map,p).y)<=125);}
 async function patientChange(user,callback,{procedureId}={}){const c=clientFor(user);if(c?.careBusy&&(!procedureId||c.clinicProcedure?.id!==procedureId)||c?.eating||c?.tradeBusy)fail(409,'Espera a terminar la acción anterior.');if(c)c.careBusy=true;try{const profile=c?{characterId:c.characterId}:await preferences(user);const result=await healthStore.mutate(user.id,c?.wellness,async({body,stock})=>{applyCharacterHealthProfile(body,profile.characterId);body.pajamasOwned=await shop.ownedPajamas(user);const vitals=createVitals(c?.vitals||await vitalsStore.load(user.id)),next=await callback({body,stock,vitals});await vitalsStore.save(user.id,next.vitals||vitals);return {...next,vitals:next.vitals||vitals};});if(c){c.wellness=result.body;c.vitals=result.vitals;c.wellnessSpeed=wellnessSnapshot(result.body).speedFactor;sendVitals(c);sendWellness(c);}return {body:wellnessSnapshot(result.body),vitals:vitalView(result.vitals),supplies:nearHospital(user)||await can(user,'direct')?result.supplies:undefined};}finally{if(c)c.careBusy=!!c.clinicProcedure;}}
 const corpseCache=new Map();
 const clientFor=user=>[...clients.values()].find(c=>c.user.id===user.id);
 const trades=createWorldTrades({clientFor,send,now,fail,inventory:async c=>({resources:Object.entries((await survival.snapshot(c.user)).personal.items).map(([resourceId,quantity])=>({resourceId,quantity})),food:(await foodStore.snapshot(c.user.id)).inventory.items,medicines:Object.entries(c.wellness.medicines).filter(([,quantity])=>quantity>0).map(([medicineId,quantity])=>({medicineId,quantity}))}),transfer:async(from,to,input)=>{if(input.kind==='resource'){await survival.transfer(from.user,to.user,input.itemId,input.quantity);await refreshGear(from);await refreshGear(to);}else if(input.kind==='food'){await foodStore.transfer(from.user.id,to.user.id,input.itemId,input.quantity);for(const c of [from,to])c.hasPerishable=perishable((await foodStore.snapshot(c.user.id)).inventory.items);}else{const result=await healthStore.transferMedicine(from.user.id,to.user.id,from.wellness,to.wellness,input.itemId,input.quantity);from.wellness=result.from;to.wellness=result.to;sendWellness(from);sendWellness(to);}}});
 const intimacy=createWorldIntimacy({clientFor,connected:()=>[...clients.values()],send,now,fail,
  isAdult:c=>CLINICAL_BY_ID[c.characterId]?.adult===true,
  bedFor:(c,id)=>{const map=WORLD_MAPS[c.zone.id],bed=map.props.find(p=>p.id===id&&p.sleepBed===true);return bed?{point:interactionPoint(map,bed),bed}:null;},
  occupied:(c,id)=>[...clients.values()].some(p=>p.zone.id===c.zone.id&&p.seat?.propId===id&&!(c.intimacySession&&p.intimacySession===c.intimacySession)),
  approach:(c,point,s)=>{const path=worldPath(c.zone.id,c.p,point);if(Math.hypot(c.p.x-point.x,c.p.y-point.y)>45&&!path.length)fail(409,'No hay un camino libre hasta la cama.');stopActorMotion(c,now());c.p.path=path;c.intimacySession=s.id;c.state='idle';send(c,{type:'route',path});},
  begin:(c,s)=>{const bed=WORLD_MAPS[c.zone.id].props.find(p=>p.id===s.bedId),side=s.members.indexOf(c.user.id)===0?-1:1;stopActorMotion(c,now());c.intimacySession=s.id;c.careBusy=true;c.activity='private-rest';c.seat={propId:bed.id,slot:0,stand:{x:s.point.x+side*24,y:s.point.y}};Object.assign(c.p,seatPosition(bed,0,c.characterId),{z:0,vz:0,grounded:true,falling:0});c.privateBedOffset=side;c.atSeat=true;c.sleeping=true;c.state='sleep';c.action=null;presence(c);},
  release:(c,s)=>{if(c.intimacySession!==s.id)return;stopActorMotion(c,now());c.intimacySession=null;c.careBusy=false;c.activity=null;c.privateBedOffset=null;standActor(c,now());c.state='idle';c.action=null;presence(c);},
  finish:async(people,s,valid)=>{const result=await healthStore.encounter(people,valid,async bodies=>{const values=people.map((c,i)=>({adult:CLINICAL_BY_ID[c.characterId]?.adult===true,canConceive:pregnancyEligible(c.characterId),gender:CLINICAL_BY_ID[c.characterId]?.gender==='Femenino'?'female':'male',body:bodies[i],vitals:createVitals(c.vitals)}));if(s.protectedEncounter){if(values[0].body.medicines.condom<1)fail(409,'La protección ya no está disponible.');values[0].body.medicines.condom--;}applyEncounterHealth(...values,{protectedEncounter:s.protectedEncounter,pregnancyConsent:s.pregnancyConsent,random:()=>randomInt(0,1000000)/1000000});for(let i=0;i<people.length;i++)await vitalsStore.save(people[i].user.id,values[i].vitals);return values;});for(let i=0;i<people.length;i++){people[i].wellness=result[i].body;people[i].vitals=result[i].vitals;sendWellness(people[i]);}if(!s.protectedEncounter){const mother=people.find(c=>c.wellness.reproductive.pregnant&&CLINICAL_BY_ID[c.characterId]?.gender==='Femenino'),father=people.find(c=>CLINICAL_BY_ID[c.characterId]?.gender==='Masculino');if(mother&&father)await family.conceive(mother,father);}}
 });
 const clinic=createWorldClinic({db,body,json,fail,now,clientFor,connected:()=>[...clients.values()],send,progression,canDirect:user=>can(user,'direct'),supplyState:async user=>{const c=clientFor(user),stock=await healthStore.hospital(user.id,c?.wellness);return {personal:c?.wellness?.medicines||{},shared:stock.supplies};},onActivity:(c,s,role)=>{if(!c)return;if(s){stopActorMotion(c,now());c.clinicProcedure={id:s.id,kind:s.kind,step:s.step,stepAt:s.stepAt,role};c.careBusy=true;c.activity='clinic';}else if(c.clinicProcedure){c.clinicProcedure=null;c.careBusy=false;if(c.activity==='clinic')c.activity=null;}presence(c);},careLocation:c=>grip.engaged(c?.user?.id)?grip.clinicVenue(c?.user?.id)||false:null,getClinicalState:async id=>{const c=clientFor({id}),body=c?.wellness||await healthStore.loadBody(id),vitals=c?.vitals||await vitalsStore.load(id);return {body:{...body,conditions:body.conditions.map(condition=>({...condition,bodyPart:body.clinical.injuries.find(i=>i.condition===condition.id)?.part||null}))},vitals,traits:[...(body.clinical.traits.autism?['autism']:[]),...(body.clinical.traits.downSyndrome?['down-syndrome']:[])],susceptibilities:body.clinical.allergies,reproductive:wellnessSnapshot(body).reproductive,mental:wellnessSnapshot(body).mental};},applyCare:async(nurse,patient,input)=>{
  if(input.action==='psychology'){return patientChange(patient,async({body,vitals})=>{vitals.stress=Math.max(0,vitals.stress-8);vitals.energy=Math.min(100,vitals.energy+2);body.clinical.mentalPressure=Math.max(0,body.clinical.mentalPressure-180);for(const c of body.conditions)if(['anxiety','depressive-symptoms','generalized-anxiety','ptsd','schizophrenia','postnatal-depression','obsessive-compulsive-disorder'].includes(c.id)){c.treatment=Math.max(c.treatment,480);c.careRate=Math.max(c.careRate||0,.025);}body.clinical.supportPlan='Acompañamiento y seguimiento: '+input.plan;return {body,vitals};},{procedureId:input.procedureId});}if(input.action==='examine'){await patientChange(patient,async({body,vitals})=>{body.clinical.known=[...new Set([...body.clinical.known,...body.conditions.map(c=>c.id),'traits','allergies','hiv-screen'])];return {body,vitals};},{procedureId:input.procedureId});return {};}
  const m=MEDICINE_BY_ID[input.medicineId];if(!m)fail(400,'Selecciona un tratamiento válido.');const nc=clientFor(nurse),pc=clientFor(patient);if(!nc||!pc||nc===pc)fail(409,'Ambas personas deben estar presentes en la consulta.');if([nc,pc].some(c=>c.careBusy&&(!input.procedureId||c.clinicProcedure?.id!==input.procedureId)||c.eating||c.tradeBusy||c.wellness.life.status!=='alive'))fail(409,'Espera a que el paciente esté disponible.');nc.careBusy=pc.careBusy=true;try{const result=await healthStore.clinicalCare(nurse.id,patient.id,nc.wellness,pc.wellness,async({nurse:source,patient:target,stock})=>{const own=source.medicines[m.id]>0;if(!own&&stock[m.id]<1)fail(409,'No quedan unidades de este tratamiento.');if(m.id==='emergency-injection'&&source.medicines.gloves<1)fail(409,'Equipa guantes clínicos antes de aplicar una inyección.');const before=target.medicines[m.id];target.medicines[m.id]=Math.max(1,before);let treated;try{treated=treatCondition(target,pc.vitals,m.id,{dose:input.dose,bodyPart:input.bodyPart,allowMismatch:true,now:now(),random:()=>randomInt(0,1000000)/1000000});}catch(error){fail(409,error.message);}treated.body.medicines[m.id]=before;if(!m.reusable){if(own)source.medicines[m.id]--;else stock[m.id]--;}if(m.id==='emergency-injection')source.medicines.gloves--;await vitalsStore.save(patient.id,treated.vitals);return {...treated,nurse:source};},{operationId:input.procedureId});nc.wellness=result.nurse;pc.wellness=result.body;pc.vitals=result.vitals;sendWellness(nc);sendWellness(pc);sendVitals(pc);if(m.id==='pregnancy-test')await family.testResult(patient.id,pc.wellness.reproductive.pregnant,nurse.id);if(m.id==='reproductive-care'&&!pc.wellness.reproductive.pregnant)await family.end(patient.id);return {result:result.outcome,details:result.details,body:wellnessSnapshot(result.body),vitals:vitalView(result.vitals)};}finally{nc.careBusy=!!nc.clinicProcedure;pc.careBusy=!!pc.clinicProcedure;}
 }});
 const family=createWorldFamily({db,now,day:()=>environmentState?environmentSnapshot(environmentState,now()).totalMinutes/1440:0,client:id=>clientFor({id}),send,isNurse:id=>clinic.isNurse(id),charge:(u,i)=>clinic.acceptBirth(u,i),recordEvent:clinic.recordEvent,fail,
  arrive:async(c,v)=>{stopActorMotion(c,now());standActor(c,now());await changeZone(c,'hospital-interior',{force:true});c.maternityVisit=v.id;c.careBusy=true;c.activity='maternity';c.state='idle';presence(c);},
  leave:async(c,v)=>{if(!c||c.maternityVisit!==v.id)return;c.maternityVisit=null;c.careBusy=false;c.activity=null;c.state='idle';if(c.user.id===v.nurseId){const origin=v.origins[c.user.id];await changeZone(c,origin?.zone||'hospital-interior',{force:true});if(origin)Object.assign(c.p,{x:origin.x,y:origin.y});}else{const homes=await shelterView(c.user),home=homes.shelters.find(h=>h.id===homes.home),def=SHELTERS.find(h=>h.id===homes.home);await changeZone(c,def?(home?.canEnter?def.inside:def.outside):SHELTERS[0].outside,{force:true});}await persist(c);send(c,{type:'maternity-return',visitId:v.id});presence(c);},
  recover:async v=>{const c=clientFor({id:v.motherId});const result=await healthStore.mutate(v.motherId,c?.wellness,async({body})=>{body.reproductive.pregnant=false;body.reproductive.tested=false;body.reproductive.postpartum=true;body.reproductive.allowPregnancyStory=false;const vitals=createVitals(c?.vitals||await vitalsStore.load(v.motherId));vitals.stress=Math.max(0,vitals.stress-10);vitals.energy=Math.max(15,vitals.energy-8);await vitalsStore.save(v.motherId,vitals);return {body,vitals};});if(c){c.wellness=result.body;c.vitals=result.vitals;sendWellness(c);sendVitals(c);presence(c);}}
 });
 const cameras=createWorldSurveillance({clients,send,player,now,fail});
 const memorials=createWorldMemorials({db,maps:WORLD_MAPS,broadcast:data=>broadcast(data)});
 const memorialReady=memorials.refresh();
 const lifeService=createWorldLife({db,now,send,room:(...args)=>room(...args),broadcast:(...args)=>{if(args[0]?.type==='corpse-removed')corpseCache.clear();broadcast(...args);},clientFor,clients:()=>[...clients.values()],canDirect:user=>can(user,'direct'),isNurse:id=>clinic.isNurse(id),healthStore,vitalsStore,foodStore,json,body,fail,resetInventory:id=>survival.clearInventory(id),onDeath:async c=>{cameras.close(c);await family.disconnect(c.user.id);await clinic.disconnect(c.user.id);await sanitation.cancel(c.user.id);intimacy.cancel(c.user.id);trades.disconnected(c.user.id);await memorials.record(c.user,c.wellness.life.at);},onRevive:async c=>{applyCharacterHealthProfile(c.wellness,c.characterId);await healthStore.saveBody(c.user.id,c.wellness);corpseCache.clear();await refreshGear(c);await changeZone(c,'base',{force:true});}});
 async function refreshCorpses(zone){corpseCache.set(zone,await lifeService.listCorpses(zone));}
 async function observeLife(c){await lifeService.observe(c);if(c.wellness.life.status==='dead'&&c.cachedCorpseAt!==c.wellness.life.at){await refreshCorpses(c.zone.id);c.cachedCorpseAt=c.wellness.life.at;presence(c);}}
 const publicPlayers=c=>{const active=peers(c).map(player);return [...active,...(corpseCache.get(c.zone.id)||[]).filter(p=>!active.some(a=>a.userId===p.userId))];};
 async function clinicalAccess(user){return {nurse:await clinic.isNurse(user.id),canUseSupplies:await clinic.isNurse(user.id)||await can(user,'direct')};}
 async function foodAccess(user){await shelterReady;const pref=await preferences(user),identity=await shelters.identity(user),teamId=identity.active?shelters.teamFor(user,pref.characterId):null;return {staff:await can(user,'direct'),teamId};}
 async function fridgeAccess(user,client=clientFor(user)){
  const zone=client?.zone.id,home=shelterForZone(zone);
  return {...await foodAccess(user),roomTeam:home&&home.rooms.cocina===zone?home.id:undefined};
 }
 function requireFridge(user){
  const c=clientFor(user);
  if(c?.wellness.life.status!=='alive')fail(409,'Debes estar consciente para abrir la nevera.');
  if(c.tradeBusy)fail(409,'Espera a que termine el intercambio');
  const map=WORLD_MAPS[c.zone.id],prop=map.props.find(p=>p.id==='kitchen-fridge'),point=prop&&interactionPoint(map,prop);
  if(!point||c.state==='sit'||Math.hypot(c.p.x-point.x,c.p.y-point.y)>125)fail(409,'Acércate a la nevera de la cocina para abrirla y guardar comida.');
  return c;
 }
 const stockChanged=revision=>broadcast({type:'food-stock',revision});
 const vitalView=value=>{const snapshot=vitalsSnapshot(value);return {...snapshot,label:'Estado: '+snapshot.status};};
 async function ownVitals(user){const active=[...clients.values()].find(c=>c.user.id===user.id);return vitalView(active?.vitals||await vitalsStore.load(user.id));}
 function sendVitals(c){const vitals=vitalView(c.vitals),signature=JSON.stringify(vitals);if(signature!==c.lastVitalsWire){c.lastVitalsWire=signature;send(c,{type:'vitals',vitals});}}
 let settings=null,settingsAt=0,permissions=null,stopping=false,publishing=false,seasonRoster=[];
 async function configuration(){if(settings&&now()-settingsAt<5000)return settings;settings=new Map((await db.all('SELECT resource,enabled FROM world_access')).map(r=>[r.resource,!!Number(r.enabled)]));settingsAt=now();return settings;}
 const enabled=(map,key)=>map.has(key)?map.get(key):key!=='world'&&!key.startsWith('challenge:');
 async function can(user,capability){if(!user)return false;if(isStaff(user.id))return true;if(!permissions)permissions=new Map((await db.all('SELECT user_id,permissions FROM world_permissions')).map(r=>[r.user_id,list(r.permissions)]));return (permissions.get(user.id)||[]).includes(capability);}
 async function canVisitShelters(user,characterId){
  return mayVisitShelters(characterId,true)&&(await can(user,'direct')||await can(user,'moderate'));
 }
 async function access(user){const map=await configuration(),publicEnabled=enabled(map,'world'),staff=await can(user,'direct')||await can(user,'moderate');return {publicEnabled,canPlay:!!user&&(publicEnabled||staff),staffPreview:!!user&&!publicEnabled&&staff};}
 async function requireWorld(user){if(!user)fail(401,'Entra con tu cuenta de The Xpedition.');if(!(await access(user)).canPlay)fail(403,'World está en pruebas privadas. Por ahora solo puede entrar el STAFF.');}
 async function preferences(user){await db.run('INSERT INTO world_preferences(user_id,character_id,favorites,visited,last_zone,x,y,diary,updated) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING',user.id,'dani','[]','[]','tren-pasajeros',...WORLD_MAPS['tren-pasajeros'].spawn.map(Math.round),'',now());const r=await db.one('SELECT * FROM world_preferences WHERE user_id=?',user.id);return {characterId:ids.has(r.character_id)?r.character_id:'dani',favorites:list(r.favorites).filter(id=>ids.has(id)),visited:[...new Set(list(r.visited).map(canonicalZone).filter(id=>zoneById(id)))],lastZone:zoneById(r.last_zone)?.id||'base',x:Number(r.x),y:Number(r.y),diary:r.diary||''};}
 const encodePacket=value=>JSON.stringify(roomData(value,publicPrefix));
 function send(c,data){deliverWorldPacket(c.ws,data,encodePacket);}
 const roomKey=c=>gym.engaged(c.user.id)||standing.engaged(c.user.id)||potato.engaged(c.user.id)||protocol.engaged(c.user.id)||grip.engaged(c.user.id)||chef.engaged(c.user.id)?'episode:'+c.user.id:c.zone.private?c.zone.id+':'+c.user.id:c.zone.id;
 const peers=c=>gym.engaged(c.user.id)||standing.engaged(c.user.id)||potato.engaged(c.user.id)||protocol.engaged(c.user.id)||grip.engaged(c.user.id)||chef.engaged(c.user.id)?[]:[...clients.values()].filter(p=>roomKey(p)===roomKey(c));
 function broadcastVoice(packet){broadcast(packet);deliverSharedWorldPacket(standingViewers.values(),packet,encodePacket);deliverSharedWorldPacket(gymPeers.values(),packet,encodePacket);}
 const mariaVoice=createMariaVoice({now,onStart:announcement=>broadcastVoice({type:'maria-voice',announcement,serverTime:now()}),onCancel:announcement=>broadcastVoice({type:'maria-voice-cancel',announcement,serverTime:now()}),onError:m=>{broadcastVoice({type:'maria-voice-error',id:m.id});const sender=clientFor({id:m.userId});if(sender)send(sender,{type:'error',message:'La voz de María no se pudo completar. El texto permanece en el chat.'});}});
 const privateVoices=new Map();
 function personalSpeech(c,m){let channel=privateVoices.get(c.user.id);if(!channel){channel=createMariaVoice({now,onStart:announcement=>{const recipient=clientFor({id:c.user.id});if(recipient)send(recipient,{type:'maria-voice',announcement,serverTime:now()});},onError:clip=>{const recipient=clientFor({id:c.user.id});if(recipient)send(recipient,{type:'maria-voice-error',id:clip.id});}});privateVoices.set(c.user.id,channel);}return channel.enqueue(m);}
 const challengePermission=(user,capability)=>capability==='direct'?isStaff(user?.id):can(user,capability);
 const grip=createLastGrip({beforeStart:async()=>{assertGymIdle();if(standing.active())fail(409,'Termina The Last Standing antes de iniciar otro reto.');if(potato.active())fail(409,'Termina Hot Potato antes de iniciar otro reto.');if(!['closed','lobby','finished','cancelled'].includes(chef.phase()))fail(409,'Termina Bonju Chef antes de iniciar otro reto.');},autoBots:serverConfig?.autoBots===true,db,clients,send,can:challengePermission,now,canParticipate:user=>participation.canCompete(user),onMariaMessage:m=>mariaVoice.enqueue(m),canMariaAnnounce:()=>mariaVoice.canQueue(),getEnvironment:()=>environmentState&&survival.environment(environmentSnapshot(environmentState,now())),onAftermath:createGripAftercare({db,clientFor,sendVitals,sendWellness,send,now}),stop:c=>{standActor(c,now());stopActorMotion(c,now());}});
 const shop=createWorldShop({db,now,canDirect:user=>can(user,'direct'),canStaff:async user=>await can(user,'direct')||await can(user,'moderate'),canNurse:user=>clinic.isNurse(user.id),onChange:async (userIds,result)=>{const exclusiveIsabel=result?.item?.kind==='character'&&result.item.ref==='isabel',targets=exclusiveIsabel?[...userIds,...[...clients.values()].map(c=>c.user.id)]:userIds;if(process.env.PROTOCOL_ENGINE_REMOTE_ENABLED==='true')protocol.notifyShopChange?.(targets);for(const id of new Set(targets)){const c=clientFor({id});if(!c)continue;const equipment=await shop.equipment(c.user);c.petId=equipment.pet||null;c.wellness.pajamasOwned=await shop.ownedPajamas(c.user);syncClothing(c.gear,c.wellness);sendWellness(c);c.hasPerishable=perishable((await foodStore.snapshot(id)).inventory.items);send(c,{type:'shop-update',shop:await shop.snapshot(c.user)});send(c,{type:'character-availability',characterAvailability:await characterAvailability(c.user)});presence(c);}}});
 const protocolOptions={prepareSpeech:text=>mariaVoice.prefetch(text),autoBots:serverConfig?.autoBots===true,shop,canParticipate:user=>participation.canCompete(user),canMariaAnnounce:()=>mariaVoice.canQueue(),onRetreat:async c=>{const homes=await shelterView(c.user),home=homes.shelters.find(h=>h.id===homes.home),def=SHELTERS.find(h=>h.id===homes.home);await changeZone(c,def?(home?.canEnter?def.inside:def.outside):SHELTERS[0].outside,{force:true});},db,clients,send,can:challengePermission,now,stop:c=>{standActor(c,now());stopActorMotion(c,now());},getEnvironment:()=>environmentState&&survival.environment(environmentSnapshot(environmentState,now())),onSpeech:m=>mariaVoice.enqueue(m),cancelSpeech:id=>mariaVoice.cancel(id),beforeStart:async c=>{assertGymIdle();if(standing.active())fail(409,'Termina The Last Standing antes de iniciar otro reto.');if(potato.active())fail(409,'Termina Hot Potato antes de iniciar otro reto.');if(!['closed','lobby','finished','cancelled'].includes(chef.phase()))fail(409,'Termina Bonju Chef antes de iniciar la ceremonia.');if([...clients.values()].some(p=>p.careBusy||p.eating||p.tradeBusy))fail(409,'Espera a que terminen los cuidados o intercambios en curso.');if(!['closed','lobby','finished','winner'].includes(grip.phase()))fail(409,'Termina The Last Grip antes de iniciar otra instancia.');if(grip.phase()==='winner')await grip.handle(c,{type:'grip-action',action:{type:'finish',confirm:true}});if(ceremonyState&&!['finished','cancelled'].includes(ceremonyState.phase))fail(409,'Finaliza primero la ceremonia abierta en World.');for(const p of clients.values()){await persist(p);intimacy.cancel(p.user.id);trades.disconnected(p.user.id);}},onRosterChange:async()=>{seasonRoster=await ceremonies.contestants();await publishShelters();for(const c of clients.values())presence(c);},refreshInventory:async id=>{const c=clientFor({id});if(!c)return;c.wellness=await healthStore.loadBody(id);c.hasPerishable=perishable((await foodStore.snapshot(id)).inventory.items);await refreshGear(c);sendWellness(c);sendVitals(c);send(c,{type:'shop-update',shop:await shop.snapshot(c.user)});}};
  const protocol=process.env.PROTOCOL_ENGINE_REMOTE_ENABLED==='true'?createProtocolRemoteProxy(protocolOptions):createProtocolService(protocolOptions);
 function rosterFor(id){return seasonRoster.find(p=>p.userId===id);}
 function player(c){const r=rosterFor(c.user.id);return {id:c.user.id,userId:c.user.id,name:c.user.name,characterId:c.characterId,clothing:['cold','pajamas'].includes(c.wellness?.clothing)?c.wellness.clothing:'heat',petId:c.petId||null,pregnancy:family.publicPregnancy(c.user.id),babies:family.followers(c.user.id),zone:c.zone.id,x:c.p.x,y:c.p.y,z:c.p.z,facing:c.p.facing,moving:c.p.moving,motionLocked:!!(c.careBusy||c.eating||c.tradeBusy),walk:c.p.walk,jumpAt:c.p.jumpAt,speedFactor:c.wellnessSpeed||1,canRun:mobility(c.wellness,c.vitals).canRun,vz:c.p.vz,jumpGravity:c.p.jumpGravity,landAt:c.p.landAt||0,grounded:c.p.grounded,state:c.wellness?.life?.status==='dead'?'dead':c.wellness?.life?.status==='fainted'?'fainted':c.sleeping?'sleep':c.state,life:c.wellness?.life,sleeping:!!c.sleeping,privateBedOffset:c.activity==='private-rest'&&c.sleeping?c.privateBedOffset||0:0,swimming:!!c.swimming,activity:c.activity||null,clinicPose:c.clinicProcedure?{kind:c.clinicProcedure.kind,step:c.clinicProcedure.step,stepAt:c.clinicProcedure.stepAt,role:c.clinicProcedure.role}:null,fishingTarget:c.fishingTarget||null,activityAt:c.activityAt||0,flashlight:!!(c.gear?.equipment.flashlight&&c.gear?.items.flashlight&&c.gear?.charges.flashlight>now()),seatId:c.seat?.propId??null,seatSlot:c.seat?.slot??null,actionAt:c.actionAt||0,actionFrom:c.actionFrom||null,action:c.action||null,reaction:c.reaction,reactionAt:c.reactionAt,staff:c.direct||c.moderate,direct:c.direct,team:r?.team||'',points:r?.points||0,status:r?.status||'visitor'};}
 const room=(c,data)=>deliverSharedWorldPacket(peers(c),data,encodePacket);
 const broadcast=data=>deliverSharedWorldPacket(clients.values(),data,encodePacket);
 const arenaOptions={db,clients,send,can:challengePermission,now,
  canPlay:async user=>(await participation.role(user)).active,
  beforeStart:async players=>{
   assertGymIdle();
   if(!['closed','lobby','finished','cancelled'].includes(chef.phase())||!['closed','lobby','finished','winner'].includes(grip.phase())||!['CLOSED','LOBBY','ELIMINATION_FINISHED'].includes(protocol.phase()))fail(409,'Termina el otro reto antes de iniciar una partida.');
   const playing=[...clients.values()].filter(c=>players.some(p=>p.id===c.user.id));
   if(playing.some(c=>c.careBusy||c.eating||c.tradeBusy||c.clinicProcedure))fail(409,'Espera a que terminen los cuidados o intercambios.');
   for(const c of playing){standActor(c,now());stopActorMotion(c,now());intimacy.cancel(c.user.id);trades.disconnected(c.user.id);}
  },
  onReturn:async c=>{
   const homes=await shelterView(c.user),home=homes.shelters.find(h=>h.id===homes.home),def=SHELTERS.find(h=>h.id===homes.home)||SHELTERS[0];
   if(home?.built){
    try{await changeZone(c,def.inside,{force:true});return;}
    catch(error){if(![403,409].includes(error.status))throw error;}
   }
   await changeZone(c,def.outside,{force:true});
  }
 };
 async function gymCharacter(user){
  if(isStaff(user.id)||!(await participation.role(user)).active)return null;
  const profile=await preferences(user);
  if(!GYM_CAST.includes(profile.characterId))return null;
  try{await characterService.requireSelection(user,profile.characterId,await characterContext(user));}
  catch(error){if([403,409].includes(error.status))return null;throw error;}
  const body=clientFor(user)?.wellness||await healthStore.loadBody(user.id);
  return body.life.status==='alive'?profile.characterId:null;
 }
 function assertGymIdle(){if(gym.active())fail(409,'Termina Gym Camila antes de iniciar otro reto.');}
 const gym=createGymCamila({db,peers:gymPeers,send,sendFrame:(audience,packet)=>deliverSharedWorldPacket(audience,packet,encodePacket),canDirect:user=>isStaff(user.id),now,
  canPlay:async (user,id)=>await gymCharacter(user)===id,
  beforeStart:async players=>{
   if(standing.active()||potato.active())fail(409,'Termina el otro reto antes de iniciar Gym Camila.');
   await arenaOptions.beforeStart(players);
  },
  onOpen:()=>broadcast({type:'gym-open'}),
  onSpeech:message=>mariaVoice.canQueue()&&mariaVoice.enqueue(message)
 });
 const potato=createHotPotato({...arenaOptions,beforeStart:async players=>{
  if(standing.active())fail(409,'Termina The Last Standing antes de iniciar otro reto.');
  await arenaOptions.beforeStart(players);
 }});
 const standing=createLastStanding({...arenaOptions,clients:{*values(){yield* clients.values();yield* standingViewers.values();}},onSpeech:m=>mariaVoice.enqueue(m),canSpeak:()=>mariaVoice.canQueue(),beforeStart:async players=>{
  if(potato.active())fail(409,'Termina Hot Potato antes de iniciar otro reto.');
  await arenaOptions.beforeStart(players);
 }});
 const chef=createBonjuChef({onPrivateSpeech:personalSpeech,prepareSpeech:(text,options)=>mariaVoice.prefetch(text,options),entryBlock:()=>!['closed','lobby','finished','winner'].includes(grip.phase())?{name:'The Last Grip',url:'/juegos/last-grip/'}:!['CLOSED','LOBBY','ELIMINATION_FINISHED'].includes(protocol.phase())?{name:'The X Protocol',url:'/juegos/x-protocol/'}:null,onReturn:async c=>{const homes=await shelterView(c.user),home=homes.shelters.find(h=>h.id===homes.home),def=SHELTERS.find(h=>h.id===homes.home);await changeZone(c,def?(home?.canEnter?def.inside:def.outside):SHELTERS[0].outside,{force:true});await persist(c);},db,clients,send,can:challengePermission,now,autoBots:serverConfig?.autoBots===true,canParticipate:user=>participation.canCompete(user),getEnvironment:()=>environmentState&&survival.environment(environmentSnapshot(environmentState,now())),stop:c=>{standActor(c,now());stopActorMotion(c,now());},onSpeech:m=>mariaVoice.enqueue(m),canSpeak:()=>mariaVoice.canQueue(),beforeStart:async()=>{assertGymIdle();await grip.completeIfWinner();if(standing.active())fail(409,'Termina The Last Standing antes de iniciar otro reto.');if(potato.active())fail(409,'Termina Hot Potato antes de iniciar otro reto.');if(!['closed','lobby','finished'].includes(grip.phase()))fail(409,'Termina The Last Grip antes de iniciar Bonju Chef.');if(!['CLOSED','LOBBY','ELIMINATION_FINISHED'].includes(protocol.phase()))fail(409,'Termina The X Protocol antes de iniciar Bonju Chef.');if([...clients.values()].some(p=>p.careBusy||p.eating||p.tradeBusy))fail(409,'Espera a que terminen los cuidados o intercambios.');for(const c of clients.values()){await persist(c);intimacy.cancel(c.user.id);trades.disconnected(c.user.id);}},onAftermath:createChefAftercare({db,clientFor,sendVitals,sendWellness,now})});
 const counts=()=>Object.fromEntries(WORLD_ZONES.map(z=>[z.id,[...clients.values()].filter(c=>!protocol.engaged(c.user.id)&&!grip.engaged(c.user.id)&&c.zone.id===z.id&&!z.private).length]));
 async function zones(user){await shelterReady;const pref=await preferences(user),map=await configuration(),n=counts(),staff=await can(user,'direct'),visitor=await canVisitShelters(user,pref.characterId);return WORLD_ZONES.map(z=>({...z,enabled:enabled(map,'zone:'+z.id),canEnter:(enabled(map,'zone:'+z.id)||staff)&&(visitor||shelters.canEnter(user,pref.characterId,z.id)),online:n[z.id]||0}));}
 async function challengeAccess(user,game='ice-breaker'){if(!user)return false;const characterPref=await preferences(user);try{await characterService.requireSelection(user,characterPref.characterId,await characterContext(user));}catch{return false;}if((clientFor(user)?.wellness||await healthStore.loadBody(user.id)).life.status==='dead')return false;const map=await configuration(),a=await access(user),r=await db.one('SELECT status FROM world_contestants WHERE season=? AND user_id=?','antarctica-1',user.id);return a.canPlay&&(await can(user,'direct')||enabled(map,'challenge:'+game)&&await participation.canCompete(user)&&!['spectator','eliminated'].includes(r?.status));}
 async function challenge(user){return {id:'ice-breaker',name:'Ice Breaker',enabled:enabled(await configuration(),'challenge:ice-breaker'),canPlay:await challengeAccess(user),url:'/simulator/ice-breaker/',dodgeball:{enabled:enabled(await configuration(),'challenge:dodgeball'),canPlay:await challengeAccess(user,'dodgeball'),url:'/juegos/reto-pelotas/'}};}
 async function persist(c){if(c.eating||c.careBusy||c.tradeBusy)return;await db.transaction(async()=>{await db.run('UPDATE world_preferences SET last_zone=?,x=?,y=?,updated=? WHERE user_id=?',c.zone.id,Math.round(c.p.x),Math.round(c.p.y),now(),c.user.id);await db.run('INSERT INTO world_actors(user_id,state,updated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,updated=excluded.updated',c.user.id,JSON.stringify({zone:c.zone.id,p:c.p,state:c.state,atSeat:c.atSeat,seat:c.seat,seatChoice:c.seatChoice,sceneId:c.sceneId,layout:'apocalypse-front-1',march:c.march,ceremony:ceremonyState?.id}),now());await vitalsStore.save(c.user.id,c.vitals);await healthStore.saveBody(c.user.id,c.wellness);});c.savedAt=now();}
 function checkpoint(c,t){
  if(c.saving)return;
  c.savedAt=t;c.saving=persist(c).catch(()=>{}).finally(()=>c.saving=null);
 }
 function scatter(zone,point,userId){const map=WORLD_MAPS[zone];for(const [dx,dy]of [[0,0],[60,0],[-60,0],[0,55],[60,55],[-60,55],[110,0],[-110,0],[0,-55],[60,-55],[-60,-55],[110,55],[-110,55],[160,0],[-160,0],[0,105]]){const x=point.x+dx,y=point.y+dy;if(hasFloor(map,x,y)&&clearPoint(map,x,y)&&![...clients.values()].some(c=>c.user.id!==userId&&c.zone.id===zone&&Math.hypot(c.p.x-x,c.p.y-y)<35))return {x,y};}return point;}
 async function history(c){if(c.zone.private)return [];return (await db.all('SELECT w.id,w.sender,w.text,w.created,u.name FROM world_chat w JOIN users u ON u.id=w.sender WHERE w.zone=? ORDER BY w.created DESC LIMIT 30',c.zone.id)).reverse().map(r=>({id:r.id,userId:r.sender,name:r.name,text:r.text,created:Number(r.created)}));}
 function publicSeasonRoster(){const rows=new Map(seasonRoster.map(p=>[p.userId,{...p,connected:false}]));for(const c of clients.values()){const previous=rows.get(c.user.id);rows.set(c.user.id,{...previous,userId:c.user.id,name:c.user.name,characterId:c.characterId,status:previous?.status||'active',connected:true});}return [...rows.values()];}
 function presence(c){
  broadcast({type:'roster',roster:publicSeasonRoster()});room(c,{type:'players',players:publicPlayers(c),serverTime:now()});broadcast({type:'counts',counts:counts()});
  let directory;
  for(const staff of clients.values())if(staff.direct&&!staff.potatoSubscribed){directory??=[...clients.values()].map(player);send(staff,{type:'directory',players:directory});}
 }
 function remove(c){
  if(!clients.has(c.ws))return;
  c.disconnecting??=(async()=>{
   try{
    await family.disconnect(c.user.id);await clinic.disconnect(c.user.id,{preserveConsent:true});await sanitation.cancel(c.user.id);
    standing.disconnect(c);potato.disconnect(c);protocol.disconnect(c);grip.disconnect(c);chef.disconnect(c);cameras.close(c,false);intimacy.cancel(c.user.id);trades.disconnected(c.user.id);
   }finally{
    await c.saving;
    await persist(c).catch(()=>{});
    clients.delete(c.ws);presence(c);
   }
  })().catch(error=>console.error('World disconnect cleanup:',error.message));
  return c.disconnecting;
 }
 async function audit(user,kind,details){await db.run('INSERT INTO moderation_actions(id,moderator,action,subject,details,created) VALUES(?,?,?,?,?,?)',randomUUID(),user.id,'world:'+kind,details.target||'world',JSON.stringify(details),now());}
 const objectStates=new Map();
 const beddingReady=(async()=>{const row=await db.one('SELECT state FROM world_environment WHERE id=?','bed-cleanliness');if(row)try{for(const [key,cleanliness]of Object.entries(JSON.parse(row.state)))if(Number.isFinite(cleanliness))objectStates.set(key,{cleanliness:Math.max(0,Math.min(100,cleanliness))});}catch{}})();
 const sanitation=createSanitation({db,now,fail,client:id=>clientFor({id}),publish:(id,value)=>{const zone=sanitationZone(id);if(!zone)return;objectStates.set(zone+':'+id,value);for(const c of clients.values())if(c.zone.id===zone)send(c,{type:'object',objectId:id,value});},begin:(c,p,s)=>{stopActorMotion(c,now());c.sanitationSession=s.id;c.careBusy=true;c.activity='sanitation';c.seat={propId:p.id,slot:0,stand:interactionPoint(WORLD_MAPS[c.zone.id],p)};c.atSeat=s.kind!=='clean';if(s.kind!=='clean'){Object.assign(c.p,seatPosition(p,0,c.characterId),{z:0,grounded:true});c.state='sit';}send(c,{type:'sanitation-active',kind:s.kind,until:s.until});presence(c);},release:(c,s)=>{if(!c||c.sanitationSession!==s.id)return;c.sanitationSession=null;c.careBusy=false;c.activity=null;standActor(c,now());c.state='idle';presence(c);send(c,{type:'sanitation-finished'});},apply:async(c,s)=>{await healthStore.mutate(c.user.id,c.wellness,async({body})=>{const cool=body.activity.sanitationAt??-300000;if(s.kind!=='clean'&&now()-cool>=120000){c.vitals.stress=Math.max(0,c.vitals.stress-(s.kind==='urinate'?5:9));body.activity.sanitationAt=now();}if(s.kind!=='clean')body.hygiene.body=Math.max(0,body.hygiene.body-2);await vitalsStore.save(c.user.id,c.vitals);c.wellness=body;return {body};});sendVitals(c);sendWellness(c);}});
 function saveBedding(){const value=Object.fromEntries([...objectStates].filter(([,v])=>Number.isFinite(v.cleanliness)).map(([k,v])=>[k,v.cleanliness]));return db.run('INSERT INTO world_environment(id,state,updated) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated','bed-cleanliness',JSON.stringify(value),now());}

 const objectsFor=zone=>Object.fromEntries([...objectStates].filter(([k])=>k.startsWith(zone+':')).map(([k,v])=>[k.slice(zone.length+1),v]));
 async function discoveries(user){return (await db.all('SELECT zone,object_id,created FROM world_discoveries WHERE user_id=? ORDER BY created DESC',user.id)).map(r=>({...DISCOVERIES[(WORLD_MAPS[r.zone]?.props.find(p=>p.id===r.object_id)||Object.values(WORLD_MAPS).flatMap(m=>m.props).find(p=>p.id===r.object_id))?.discovery],zone:r.zone,objectId:r.object_id,created:Number(r.created)})).filter(r=>r.title);}
 function stand(c){c.privateBedOffset=null;const activity=c.bedActivity;c.bedActivity=null;c.bedRestMode=null;c.napTarget=null;if(activity){c.careBusy=false;c.activity=null;send(c,{type:'bed-activity-end'});}const changed=standActor(c,now());if(activity){c.action=null;c.actionFrom=null;}return changed;}
 async function interact(c,propId,arrived=false,requestedSlot,bedMode='sleep'){
  if(shelterForZone(c.zone.id)&&!c.direct&&!await canVisitShelters(c.user,c.characterId))await shelters.assertAccess(c.user,c.zone.id);const map=WORLD_MAPS[c.zone.id],p=map.props.find(p=>p.id===propId),action=p&&objectAction(p);if(!action)fail(400,'Este objeto no tiene una acción disponible.');
  if(p.sleepBed&&['sleep','nap'].includes(bedMode)&&c.wellness.clothing==='cold')fail(409,'No puedes dormir con esta ropa');if(p.sleepBed&&!['sleep','nap','clean','private'].includes(bedMode))fail(400,'Interacción de cama inválida.');if(p.sleepBed&&bedMode==='private'&&c.wellness.privateRestAt&&now()-c.wellness.privateRestAt<180000)fail(409,'Espera unos minutos antes de repetir este momento privado.');if(p.sleepBed&&bedMode==='private'&&CHARACTERS.find(x=>x.id===c.characterId)?.adult!==true)fail(403,'Interacción exclusiva de personajes adultos.');
  if(p.sleepBed&&intimacy.reserved(c.zone.id,p.id))fail(409,'Esta cama está reservada para un encuentro privado.');
  let slot;if(action.kind==='sit'){const choices=seatSlots(p).map((_,i)=>i),free=i=>!peers(c).some(o=>o!==c&&o.seat?.propId===p.id&&o.seat.slot===i);if(requestedSlot!==undefined){if(!Number.isInteger(requestedSlot)||!choices.includes(requestedSlot))fail(400,'Selecciona un asiento válido.');if(!free(requestedSlot))fail(409,'Este asiento está ocupado.');slot=requestedSlot;}else{slot=choices.filter(free).sort((a,b)=>{const x=seatPosition(p,a),y=seatPosition(p,b);return Math.hypot(c.p.x-x.x,c.p.y-x.y)-Math.hypot(c.p.x-y.x,c.p.y-y.y);})[0];if(slot===undefined)fail(409,'Este asiento está ocupado.');}}
  const point=interactionPoint(map,p,slot);if(!point)fail(409,'No hay un acceso libre a este objeto.');
  if(c.zone.id==='eliminacion'&&ceremonyState&&!['preparation','summoning','finished','cancelled'].includes(ceremonyState.phase)&&(action.kind!=='sit'||ceremonyState.paused))fail(409,'La ceremonia está en curso.');
  if(action.kind==='sit'){c.seatChoice=true;c.sceneId=ceremonyState?.id;}
  if(c.seat||c.atSeat||c.sleeping)stand(c);if(!c.p.grounded)fail(409,'Espera a tocar el suelo.');
  if(Math.hypot(c.p.x-point.x,c.p.y-point.y)>65){if(arrived){c.pendingObject=null;return;}const path=worldPath(map,c.p,point);if(!path.length)fail(409,'No hay un sendero libre hasta este objeto.');c.pendingObject=p.id;c.pendingSeatSlot=slot;c.pendingBedMode=bedMode;c.p.path=path;c.input={x:0,y:0};c.lastInput=now();send(c,{type:'approach',name:action.name,path:c.p.path});return;}
  stopActorMotion(c,now());
  if(action.kind==='sanitation'){await sanitation.start(c,p,bedMode);return;}if(action.kind==='shelter-supply'){const result=await shelters.collect(c.user,p.shelterSupply,shelterContext(c));send(c,{type:'remembered',message:result.message});return;}
  if(action.kind==='sit'&&p.sleepBed&&['clean','private'].includes(bedMode)){c.seat={propId:p.id,slot,stand:point};c.atSeat=true;c.state=bedMode==='private'?'sleep':'idle';c.sleeping=bedMode==='private';if(c.sleeping)Object.assign(c.p,seatPosition(p,slot,c.characterId),{z:0,vz:0,grounded:true,falling:0});c.careBusy=true;c.activity=bedMode==='clean'?'clean-bed':'private-rest';c.bedActivity={kind:bedMode,until:now()+(bedMode==='clean'?5000:12000),bedId:p.id};send(c,{type:'bed-activity',kind:bedMode,until:c.bedActivity.until});presence(c);return;}
  if(action.kind==='sit'){if(p.sleepBed){const key=c.zone.id+':'+p.id,value={cleanliness:Math.max(0,(objectStates.get(key)?.cleanliness??100)-5)};objectStates.set(key,value);void saveBedding().catch(()=>{});room(c,{type:'object',objectId:p.id,value});}c.actionFrom={x:c.p.x,y:c.p.y};c.seat={propId:p.id,slot,stand:point};Object.assign(c.p,seatPosition(p,slot,c.characterId),{z:0,grounded:true});c.p.vz=0;c.p.falling=0;c.reaction=null;c.atSeat=true;c.sleeping=p.sleepBed===true||p.medicalBed===true&&c.characterId==='isabel';c.bedRestMode=c.sleeping?bedMode:null;c.napTarget=bedMode==='nap'?Math.min(100,c.vitals.sleep+25):null;c.napUntil=bedMode==='nap'?now()+180000:null;c.state=c.sleeping?'sleep':'sit';c.action=c.sleeping?null:'sit';c.actionAt=now();presence(c);return;}
  if(action.kind==='light'){const key=c.zone.id+':'+p.id,lit=objectStates.get(key)?.lit===false;objectStates.set(key,{lit});room(c,{type:'object',objectId:p.id,value:{lit}});return;}
  if(action.kind==='surveillance'){cameras.open(c);return;}
  if(action.kind==='memorial'){send(c,{type:'remembered',name:p.memorial.name,message:'Recordaste con amor a '+p.memorial.name+'.'});return;}
  if(action.kind==='mountain-view'){send(c,{type:'mountain-view',image:'/assets/maps/apocalypse/panorama-telescopio.webp?rev=20261029',title:'Panorama de la cima',text:'El sendero queda bajo tus pies. Para descender, sigue el paso oeste hacia la cresta, la escalinata y la caseta.'});return;}
  if(action.kind==='prayer'){send(c,{type:'prayer-open'});return;}
  if(action.kind==='personal-locker'){send(c,{type:'survival-open',context:{kind:'locker'},data:await survivalView(c.user)});return;}
  if(action.kind==='survival'){send(c,{type:'survival-open',context:p.survival,data:await survivalView(c.user,p.survival)});return;}
  if(action.kind==='water'){
   if(c.careBusy||c.eating||c.tradeBusy)fail(409,'Espera a terminar la acción anterior.');const activity=action.activity;if(activity==='drink'){send(c,{type:'survival-open',context:{kind:'water'},data:await survivalView(c.user)});return;}if(activity==='swim'&&survival.effect(c.zone.id,c.p).flood)fail(409,'La crecida impide nadar. Espera a que baje el agua.');if(!map.waterZone)fail(409,'Esta actividad requiere una orilla.');if(activity==='swim'){c.waterReturn={...point};c.swimming=true;c.state='swim';c.action=null;c.actionFrom=null;c.reaction=null;Object.assign(c.p,p.waterTarget,{z:0,grounded:true,moving:false,path:[]});c.input={x:0,y:0};c.wellness.hygiene.body=Math.min(100,c.wellness.hygiene.body+10);sendWellness(c);presence(c);return;}
   const field=activity+'At';if(activity!=='fish'&&now()-c.wellness.activity[field]<2000)fail(409,'Termina el movimiento anterior antes de repetir.');if(activity!=='fish')c.wellness.activity[field]=now();if(activity==='fish'){const token=Symbol('fish');c.activityToken=token;c.careBusy=true;c.activity='fish';c.activityAt=now();c.fishingTarget={...p.waterTarget};c.p.facing=p.waterTarget.x>c.p.x?1:-1;c.p.moving=false;presence(c);const timer=setTimeout(async()=>{if(c.activityToken!==token||!clients.has(c.ws)||c.zone.id!==map.id)return;if(c.wellness.life.status!=='alive'){c.activity=null;c.fishingTarget=null;c.careBusy=false;c.activityToken=null;return;}try{const caught=await survival.catchFishing(c.user,await survivalContext(c.user));c.wellness.activity.fishAt=now();c.gear=caught.personal;if(caught.catch?.kind==='food')c.hasPerishable=true;send(c,{type:'survival-personal',data:caught});await healthStore.saveBody(c.user.id,c.wellness);send(c,{type:'interaction',title:caught.catch?.kind==='food'?'Captura guardada':caught.catch?'Hallazgo del agua':'Sin captura',items:caught.catch?[caught.catch]:[],text:caught.message});}catch(error){send(c,{type:'error',message:error.status?error.message:'No se pudo guardar la captura.'});}finally{if(c.activityToken===token){c.activityToken=null;c.activity=null;c.fishingTarget=null;c.careBusy=false;presence(c);}}},3600);timer.unref?.();return;}c.careBusy=true;c.input={x:0,y:0};c.p.path=[];try{if(activity==='drink'){c.vitals.hunger=Math.min(100,c.vitals.hunger+1);c.wellness.exposure.heat=Math.max(0,c.wellness.exposure.heat-80);send(c,{type:'interaction',title:'Agua de la ribera',text:'Has bebido agua. Recuperas 1 punto de saciedad y reduces la exposición al calor.'});}else if(activity==='bathe'){c.wellness.hygiene.body=100;c.wellness.hygiene.feet=90;c.wellness.hygiene.hair=Math.max(c.wellness.hygiene.hair,75);c.wellness.conditions=c.wellness.conditions.filter(d=>!['poor-hygiene','bromodosis'].includes(d.id));send(c,{type:'interaction',title:'Aseo en la cascada',text:'Te has aseado. Mejoran la higiene corporal y el cuidado de los pies.'});}await healthStore.saveBody(c.user.id,c.wellness);await vitalsStore.save(c.user.id,c.vitals);sendWellness(c);sendVitals(c);}finally{c.activity=null;c.careBusy=false;presence(c);}return;
  }
  if(action.kind==='hospital'){
if(p.type==='medical-counter'||!(await clinicalAccess(c.user)).canUseSupplies){send(c,{type:'clinic',clinic:await clinic.snapshot(c.user)});return;}send(c,{type:'hospital',body:wellnessSnapshot(c.wellness),vitals:vitalView(c.vitals),supplies:(await healthStore.hospital(c.user.id,c.wellness)).supplies,staff:c.direct,...await clinicalAccess(c.user)});return;}
  if(action.kind==='fridge'){send(c,{type:'fridge',food:await foodStore.snapshot(c.user.id,await fridgeAccess(c.user,c))});return;}
  if(action.kind==='eat'){const result=recoverVitals(c.vitals,'eat',{now:now()});if(result.applied){c.vitals=result.vitals;await vitalsStore.save(c.user.id,c.vitals);sendVitals(c);}send(c,{type:'interaction',title:action.name,text:result.applied?'Has comido una ración. Tu reserva de saciedad se ha recuperado.':result.reason==='full'?'Ya has comido suficiente. Tu reserva de saciedad está completa.':'Espera un momento antes de tomar otra ración.'});return;}
  if(action.kind==='discover'){await db.run('INSERT INTO world_discoveries(user_id,zone,object_id,created) VALUES(?,?,?,?) ON CONFLICT(user_id,zone,object_id) DO NOTHING',c.user.id,c.zone.id,p.id,now());send(c,{type:'interaction',title:action.name,text:DISCOVERIES[p.discovery].text,discoveries:await discoveries(c.user)});return;}
  send(c,{type:'interaction',title:action.name,text:action.text});
 }
 async function changeZone(c,id,{force=false,returning=false}={}){
  const zone=zoneById(id);if(!zone)fail(404,'Zona desconocida.');id=zone.id;
  if(shelterForZone(id)&&!(force&&c.direct)&&!await canVisitShelters(c.user,c.characterId))await shelters.assertAccess(c.user,id);
  if(!enabled(await configuration(),'zone:'+id)&&!c.direct)fail(403,'El STAFF cerró esta zona.');
  if(!force&&WORLD_MAPS[c.zone.id].props.some(p=>p.portal?.zone===id&&p.portal.eventBlocked))fail(409,'La crecida cerró este paso. Asegura el puente o rodea por el bosque.');
  if(!force&&nearestPortal(c.p,c.zone.id)?.zone!==id)fail(409,'Acércate a la puerta o al acceso del mapa.');
  if([...clients.values()].filter(p=>p!==c&&roomKey(p)===(zone.private?id+':'+c.user.id:id)).length>=20)fail(409,'Esta sala está llena.');
  if(['fish','pray'].includes(c.activity)){c.activityToken=null;c.activity=null;c.fishingTarget=null;c.careBusy=false;}intimacy.cancel(c.user.id);trades.disconnected(c.user.id);cameras.close(c);const old=c.zone,sourcePortal=!force?nearestPortal(c.p,old.id):null,spawn=sourcePortal?.toSpawn&&WORLD_MAPS[id].spawns?.[sourcePortal.toSpawn];await refreshCorpses(zone.id);c.zone=zone;c.p=createWorldPlayer(id,scatter(id,spawn||{x:WORLD_MAPS[id].spawn[0],y:WORLD_MAPS[id].spawn[1]},c.user.id));c.input={x:0,y:0};c.state='idle';c.swimming=false;c.sleeping=false;c.atSeat=false;c.seat=null;c.pendingObject=null;c.action=null;c.march='';
  c.transitionAt=now();c.lastPath=0;c.seatChoice=false;c.autoSeat=null;if(!force&&!spawn){const back=WORLD_MAPS[id].props.find(p=>p.portal?.zone===old.id);if(back){const point={x:back.portal.x,y:back.portal.y+45};if(hasFloor(WORLD_MAPS[id],point.x,point.y)&&clearPoint(WORLD_MAPS[id],point.x,point.y))Object.assign(c.p,point);}}
  const refreshedRooms=new Set();for(const p of clients.values())if(p.zone.id===old.id&&!refreshedRooms.has(roomKey(p))){const group=peers(p);if(group.length){refreshedRooms.add(roomKey(p));deliverSharedWorldPacket(group,{type:'players',players:group.map(player),serverTime:now()},encodePacket);}}
  const visits=await db.one('SELECT visited FROM world_preferences WHERE user_id=?',c.user.id);await db.run('UPDATE world_preferences SET visited=? WHERE user_id=?',JSON.stringify([...new Set([...list(visits.visited),id])]),c.user.id);
  send(c,{type:'zone',memorials:await memorials.list(),zone:id,transition:{from:old.id,kind:sourcePortal?.auto?'road':'door'},objects:objectsFor(id),players:publicPlayers(c),history:await history(c),serverTime:now()});presence(c);await persist(c);
 }
 const ceremonies=createCeremonies({db,fail,now,can,online:()=>[...clients.values()].map(player),emit:broadcast,onChange:async change=>{
  seasonRoster=await ceremonies.contestants();
  if(change?.action==='start'){for(const c of clients.values())if(c.zone.id==='eliminacion'&&change.state.present.includes(c.user.id)){const i=change.state.present.indexOf(c.user.id);c.p=createWorldPlayer('eliminacion',councilAssembly(i));c.p.path=[];c.atSeat=false;c.seat=null;c.action=null;c.march='';c.state='idle';}}
  if(change?.action==='skip'){for(const c of clients.values())if(c.zone.id==='eliminacion'&&change.state.present.includes(c.user.id)){const assigned=seatPoint(rosterFor(c.user.id)?.seat||0),free=seat=>!peers(c).some(o=>o!==c&&o.seat?.propId===seat.propId&&o.seat.slot===seat.slot),seat=free(assigned)?assigned:Array.from({length:16},(_,i)=>seatPoint(i)).find(free);if(!seat)continue;Object.assign(c.p,seat,{z:0,path:[],grounded:true});c.seat={propId:seat.propId,slot:seat.slot,stand:seat.stand};c.sceneId=change.state.id;c.state='sit';c.atSeat=true;}}
  if(change&&['finish','cancel'].includes(change.action))for(const c of clients.values())if(c.zone.id==='eliminacion')await changeZone(c,'base',{force:true});
  if(!publishing){publishing=true;try{const connected=[...clients.values()],views=await ceremonies.views(connected.map(c=>c.user));connected.forEach((c,i)=>send(c,{type:'ceremony',...views[i],serverTime:now()}));}finally{publishing=false;}}
 }});
 let ceremonyState=null;const refresh=async()=>{ceremonyState=await ceremonies.load();};
 function queueMessage(c,raw){
  const receivedAt=now();
  if(receivedAt-c.windowAt>1000){c.windowAt=receivedAt;c.messages=0;}
  if(++c.messages>35){c.ws.close(4008,'Demasiados mensajes.');return;}
  let input;try{input=JSON.parse(raw.toString());}catch{return;}
  if(!input||typeof input!=='object')return;
  if(input.type==='standing'&&(input.action==='answer'||input.action==='choose')&&clients.has(c.ws)&&!c.disconnecting){
   void standing.handle(c,input,receivedAt);
   return;
  }
  if(input.type==='input'&&c.queuedMotion){
   c.queuedMotion.input=input;c.queuedMotion.receivedAt=receivedAt;return;
  }
  const packet={input,receivedAt};
  c.queuedMotion=input.type==='input'?packet:null;
  c.queue=c.queue.then(()=>{
   if(c.queuedMotion===packet)c.queuedMotion=null;
   return message(c,packet.input,packet.receivedAt);
  }).catch(e=>send(c,{type:'error',message:e.status?e.message:'No se pudo completar la acción.'}));
 }
 async function message(c,input,receivedAt){
  if(c.standingObserverOnly){
   if(standingViewers.has(c.ws)&&input.type==='standing'&&['subscribe','visit','chat'].includes(input.action))await standing.handle(c,input,receivedAt);
   return;
  }
  if(!clients.has(c.ws)||c.disconnecting)return;
  const t=now();
  if(input.type==='input'&&t-receivedAt>1000&&(Number(input.x)||Number(input.y)))return;
  if(input.type==='maria-voice-prepare'){if(c.characterId==='maria-villegas'&&t-(c.lastVoicePrepare||0)>2500&&await can(c.user,'direct')){c.lastVoicePrepare=t;mariaVoice.prepare();}return;}
  if(await standing.handle(c,input,receivedAt))return;
  if((gym.engaged(c.user.id)||standing.engaged(c.user.id))&&input.type!=='ping')return;
  if(await potato.handle(c,input))return;
  if(potato.engaged(c.user.id)&&input.type!=='ping')return;
  if(await chef.handle(c,input))return;
  if(chef.engaged(c.user.id)&&input.type!=='ping'){send(c,{type:'error',message:'Continúa esta acción dentro de Bonju Chef.'});return;}
  if(await protocol.handle(c,input))return;
  if(protocol.engaged(c.user.id)&&input.type!=='ping'){send(c,{type:'error',message:'Continúa esta acción dentro de The X Protocol.'});return;}
  if(await grip.handle(c,input))return;
  if(grip.engaged(c.user.id)&&input.type!=='ping'){send(c,{type:'error',message:'Continúa esta acción dentro de The Last Grip.'});return;}
  if(['stop','walk','stand','enter','interact','jump','water-return'].includes(input.type)||input.type==='input'&&(Number(input.x)||Number(input.y)))intimacy.cancel(c.user.id);
  if(['fish','pray'].includes(c.activity)&&(['stop','walk','stand','enter','interact','jump','water-return'].includes(input.type)||input.type==='input'&&(Number(input.x)||Number(input.y)))){c.activityToken=null;c.activity=null;c.fishingTarget=null;c.careBusy=false;presence(c);}
  if(c.bedActivity&&(['walk','stand','enter','interact'].includes(input.type)||input.type==='input'&&(Number(input.x)||Number(input.y)))){stand(c);presence(c);}
  if(c.sanitationSession&&input.type==='stand'){await sanitation.cancel(c.user.id);return;}
  if(c.careBusy&&input.type==='input'&&!Number(input.x)&&!Number(input.y)){c.input={x:0,y:0};return;}
  if(c.careBusy&&!['stop','ping','chat'].includes(input.type))fail(409,'Termina la acción actual antes de moverte.');
  if(c.wellness.life.status!=='alive'&&!['stop','ping'].includes(input.type))fail(409,c.wellness.life.status==='dead'?'Tu personaje ha fallecido. Dirección debe autorizar un nuevo inicio.':'Debes recuperar descanso antes de levantarte.');
  if(input.type==='water-return'){if(c.swimming&&c.waterReturn){const bank={...c.waterReturn};stopActorMotion(c,t);Object.assign(c.p,bank,{z:0,grounded:true,path:[],moving:false});c.waterReturn=null;c.swimming=false;c.state='idle';c.action=null;c.actionFrom=null;presence(c);}return;}
  if(input.type==='camera-close'){cameras.close(c,false);return;}
  if(input.type==='camera-select'){cameras.select(c,input.id);return;}
  if(input.type==='trade-request'){trades.request(c,input.target);return;}
  if(input.type==='stop'){stopActorMotion(c,t);return;}
  const isabelMedicalRest=c.characterId==='isabel'&&input.type==='interact'&&c.zone.id==='hospital-interior'&&WORLD_MAPS[c.zone.id].props.some(p=>p.id===input.objectId&&p.medicalBed);
  if(c.spectator&&!isabelMedicalRest&&!['input','stop','walk','enter','jump','chat','ping','reaction','stand','radio','radio-chat','maria-voice-prepare'].includes(input.type))fail(403,'Estás en modo espectador.');
  if(input.type==='input'){const locked=c.zone.id==='eliminacion'&&ceremonyState&&!['preparation','summoning','finished','cancelled'].includes(ceremonyState.phase)&&ceremonyState.participants.includes(c.user.id);if(locked)return;c.input={x:Math.max(-1,Math.min(1,Number(input.x)||0)),y:Math.max(-1,Math.min(1,Number(input.y)||0)),run:input.run===true};if(c.input.x||c.input.y){c.p.path=[];if(c.seat||c.atSeat||c.sleeping){const intent=c.input;stand(c);c.input=intent;}c.pendingObject=null;c.state='idle';c.atSeat=false;}c.lastInput=receivedAt;return;}
  if(input.type==='walk'){if(c.swimming)return;if(t-c.lastPath<350)return;c.lastPath=t;if(c.zone.id==='eliminacion'&&ceremonyState&&!['preparation','summoning','finished','cancelled'].includes(ceremonyState.phase))return;if(!Number.isFinite(input.x)||!Number.isFinite(input.y))return;if(c.seat||c.atSeat||c.sleeping)stand(c);stopActorMotion(c,t);c.p.path=worldPath(c.zone.id,c.p,input);c.atSeat=false;c.state='idle';send(c,{type:'route',path:c.p.path});return;}
  if(input.type==='interact'){if(c.swimming)return;c.lastInteract=t;await interact(c,input.objectId,false,input.slot,input.bedActivity||'sleep');return;}
  if(input.type==='stand'){if(c.zone.id==='eliminacion'&&ceremonyState?.paused)return;c.seatChoice=true;c.sceneId=ceremonyState?.id;stand(c);presence(c);return;}
  if(input.type==='jump'){if(c.swimming||c.sleeping||c.state==='sit'||c.zone.id==='eliminacion'&&ceremonyState&&!['preparation','summoning','finished','cancelled'].includes(ceremonyState.phase))return;if(t-c.p.jumpAt>850)jumpWorld(c.p,t,{quick:c.characterId==='maria-villegas'});return;}
  if(input.type==='enter'){if(c.swimming)return;await changeZone(c,input.zone,{returning:input.zone==='base'});return;}
  if(input.type==='accept'){if(!ceremonyState||ceremonyState.phase!=='summoning'||!ceremonyState.participants.includes(c.user.id))fail(403,'No tienes una convocatoria pendiente.');await changeZone(c,'eliminacion',{force:true});return;}
  if(input.type==='sit'){if(c.zone.id!=='eliminacion'||!ceremonyState?.participants.includes(c.user.id))fail(409,'No tienes un asiento asignado.');const seat=seatPoint(rosterFor(c.user.id)?.seat||0);await interact(c,seat.propId,false,seat.slot);return;}
  if(input.type==='reaction'){if(!['clap','laugh','surprise','angry','nervous','no','celebrate','sad'].includes(input.reaction)||t-c.reactionAt<1500)return;c.reaction=input.reaction;c.reactionAt=t;room(c,{type:'reaction',userId:c.user.id,reaction:c.reaction,created:t});return;}
  if(input.type==='radio-chat'){if(t-c.lastChat<1400)fail(429,'Espera antes de transmitir.');const contacts=await radioContacts(c),other=clientFor({id:input.target});if(!other||!contacts.some(p=>p.id===input.target))fail(403,'Ambos necesitan un walkie encendido y con carga, el mismo equipo y la radio reparada.');const line=clean(input.text,220);if(!line)return;c.lastChat=t;const m={id:randomUUID(),userId:c.user.id,name:c.user.name,text:'[Radio · '+other.user.name+'] '+line,created:t,radio:true};send(c,{type:'radio-message',message:m});send(other,{type:'radio-message',message:m});return;}
  if(input.type==='chat'){
   const isMaria=c.characterId==='maria-villegas'&&await can(c.user,'direct');if(isMaria&&!mariaVoice.canQueue())fail(429,'Espera a que María termine los anuncios en cola.');if(c.zone.private&&!isMaria)fail(403,'El confesionario es privado. Usa tu diario.');if(rosterFor(c.user.id)?.mutedUntil>t)fail(403,'Tu chat está silenciado temporalmente.');if(t-c.lastChat<1400)fail(429,'Espera un momento antes de volver a hablar.');const line=clean(input.text,220);if(!line)return;c.lastChat=t;
   if(!isMaria&&c.zone.id==='eliminacion'&&ceremonyState&&!['preparation','summoning','finished','cancelled'].includes(ceremonyState.phase)){await ceremonies.participant(c.user,{action:'speak',text:line});await refresh();return;}
   const m={id:randomUUID(),userId:c.user.id,name:c.user.name,text:line,created:t,x:c.p.x,y:c.p.y};await db.run('INSERT INTO world_chat(id,zone,sender,text,created) VALUES(?,?,?,?,?)',m.id,c.zone.id,c.user.id,line,t);for(const p of peers(c))if(Math.hypot(p.p.x-c.p.x,p.p.y-c.p.y)<=560)send(p,{type:'chat',message:m});cameras.chat(c,m);if(isMaria)mariaVoice.enqueue(m);return;
  }
  if(input.type==='announce'||input.type==='teleport'){
   if(!await can(c.user,'direct'))fail(403,'Solo el director puede dirigir la zona.');if(input.type==='announce'){const line=clean(input.text,600);if(!line)return;const isMaria=c.characterId==='maria-villegas';if(isMaria&&!mariaVoice.canQueue())fail(429,'Espera a que María termine los anuncios en cola.');const m={type:'announcement',userId:c.user.id,name:c.user.name,characterId:c.characterId,text:line,until:t+Math.min(30000,Math.max(6000,line.length*70))};broadcast(m);if(isMaria)mariaVoice.enqueue({id:randomUUID(),userId:c.user.id,text:line,created:t});await audit(c.user,'announce',{text:line});}
   else {const selected=[...clients.values()].filter(p=>input.target==='all'||p.user.id===input.target);for(const p of selected)await changeZone(p,input.zone,{force:true});await audit(c.user,'teleport',{target:input.target,zone:input.zone});}return;
  }
  if(input.type==='ping')send(c,{type:'pong',serverTime:t});
 }
 async function connect(ws,user,zone,pref,req){
  const member=await participation.synchronize(user,{staff:await can(user,'direct')||await can(user,'moderate')});
  const params=new URL(req.url,'http://localhost').searchParams;
  const map=WORLD_MAPS[zone.id],point=pref.lastZone===zone.id&&hasFloor(map,pref.x,pref.y)&&clearPoint(map,pref.x,pref.y)?{x:pref.x,y:pref.y}:undefined;
  const position=params.get('resume')==='1'&&point?point:scatter(zone.id,point||{x:map.spawn[0],y:map.spawn[1]},user.id);
  const c={compactMovement:params.get('movement')==='compact',spectator:member.role==='spectator',ws,user,zone,req,p:createWorldPlayer(zone.id,position),input:{x:0,y:0},characterId:pref.characterId,state:'idle',reaction:null,reactionAt:0,lastInput:0,lastPath:0,lastChat:0,savedAt:now()-randomInt(5000),gearWearAt:now()+randomInt(10000),missedPongs:0,windowAt:now(),messages:0,direct:await can(user,'direct'),moderate:await can(user,'moderate')};
  c.vitals=await vitalsStore.load(user.id);c.wellness=applyCharacterHealthProfile(await healthStore.loadBody(user.id),c.characterId);await healthStore.saveBody(user.id,c.wellness);await refreshCorpses(zone.id);c.wellnessSpeed=wellnessSnapshot(c.wellness).speedFactor;c.hasPerishable=perishable((await foodStore.snapshot(user.id)).inventory.items);await environmentReady;await refreshGear(c);
  const actor=await db.one('SELECT state FROM world_actors WHERE user_id=?',user.id);if(actor){const saved=JSON.parse(actor.state);if(saved.layout==='apocalypse-front-1'&&saved.zone===zone.id&&saved.ceremony===ceremonyState?.id&&ceremonyState&&!['finished','cancelled'].includes(ceremonyState.phase)){c.p=saved.p;c.state=saved.state;c.atSeat=saved.atSeat;c.march=saved.march;c.seat=saved.seat;c.seatChoice=saved.seatChoice;c.sceneId=saved.sceneId;}}
  stopActorMotion(c,now());
  if(c.seat&&[...clients.values()].some(o=>o.zone.id===c.zone.id&&o.seat?.propId===c.seat.propId&&o.seat.slot===c.seat.slot))stand(c);
  ws.on('close',(code,reason)=>{if(code!==1000&&code!==1001)console.warn('World socket closed:',code,String(reason||'').slice(0,100),'connected='+clients.size,'pending='+Math.ceil(ws.bufferedAmount/1024)+'KiB');void remove(c);});ws.on('pong',()=>c.missedPongs=0);ws.on('error',()=>{});ws.on('message',raw=>queueMessage(c,raw));c.queue=Promise.resolve();clients.set(ws,c);c.petId=(await shop.equipment(user))?.pet||null;
  await db.run('UPDATE world_preferences SET visited=?,updated=? WHERE user_id=?',JSON.stringify([...new Set([...pref.visited,zone.id])]),now(),user.id);if(ws.readyState!==WebSocket.OPEN){await remove(c);return;}
  send(c,{type:'welcome',gymJoined:gym.engaged(user.id),standingJoined:await standing.returnToArena(user.id),potatoJoined:await potato.returnToArena(user.id),shelters:await shelterView(user),mariaVoice:[...mariaVoice.live(),...(privateVoices.get(user.id)?.live()||[])],memorials:await memorials.list(),mapVersion:worldMapVersion(WORLD_MAPS),selfId:user.id,zone:zone.id,survival:await survival.snapshot(user,{staff:c.direct}),environment:survival.environment(environmentSnapshot(environmentState,now())),body:wellnessSnapshot(c.wellness),vitals:vitalView(c.vitals),objects:objectsFor(zone.id),players:publicPlayers(c),history:await history(c),...await ceremonies.view(user),serverTime:now()});try{mariaVoice.prepare();}catch{}await family.connect(c);await chef.attach(c);await protocol.attach(c);if(!protocol.engaged(c.user.id)&&!chef.engaged(c.user.id))await grip.attach(c);presence(c);
 }
 function connectGym(req,user,characterId,socket,head){
  if(stopping||gymPeers.size>=128)fail(503,'El lobby de Gym Camila está lleno.');
  const existing=[...gymPeers.values()].find(peer=>peer.user.id===user.id);
  if(existing){gym.disconnect(existing);gymPeers.delete(existing.ws);existing.ws.close(4002,'Tu cuenta abrió Gym Camila en otra pestaña.');}
  wss.handleUpgrade(req,socket,head,ws=>{
   const peer={ws,user,req,characterId,missedPongs:0,messages:0,windowAt:now()};
   gymPeers.set(ws,peer);
   ws.on('error',()=>{});
   ws.on('pong',()=>{peer.missedPongs=0;});
   ws.on('message',raw=>{
    if(!gymPeers.has(ws))return;
    if(now()-peer.windowAt>=1000){peer.windowAt=now();peer.messages=0;}
    if(++peer.messages>55)return;
    let input;try{input=JSON.parse(raw.toString());}catch{return;}
    void gym.handle(peer,input);
   });
   ws.on('close',()=>{if(gymPeers.delete(ws))gym.disconnect(peer);});
   send(peer,{type:'welcome',selfId:user.id,mariaVoice:mariaVoice.live()});
  });
 }
 function connectStandingViewer(req,user,socket,head){
  if(stopping||standingViewers.size>=128)fail(503,'La tribuna está llena.');
  for(const peer of standingViewers.values())if(peer.user.id===user.id)peer.ws.close(4002,'Tu cuenta abrió otra tribuna.');
  wss.handleUpgrade(req,socket,head,ws=>{
   const viewer={ws,user,req,standingObserverOnly:true,windowAt:now(),messages:0,missedPongs:0,queue:Promise.resolve()};
   standingViewers.set(ws,viewer);
   ws.on('error',()=>{});
   ws.on('pong',()=>{viewer.missedPongs=0;});
   ws.on('message',raw=>queueMessage(viewer,raw));
   ws.on('close',()=>{standing.disconnect(viewer);standingViewers.delete(ws);});
   send(viewer,{type:'welcome',selfId:user.id,mariaVoice:mariaVoice.live(),serverTime:now()});
  });
 }
 let upgrading=Promise.resolve();
 async function upgradeInner(req,socket,head){try{await family.ready;await sanitation.ready;await bedsReady;await beddingReady;await survivalReady;await shelterReady;await memorialReady;const url=new URL(req.url,'http://localhost');if(url.pathname!=='/api/world/live')return false;if(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host)fail(403,'Origen no autorizado.');const user=await getSession(req);await requireWorld(user);
   if(url.searchParams.get('gymCamila')==='1'){connectGym(req,user,await gymCharacter(user),socket,head);return true;}
   if(url.searchParams.get('standingViewer')==='1'){connectStandingViewer(req,user,socket,head);return true;}
   let zone=zoneById(url.searchParams.get('zone')||'base');if(!zone)fail(404,'Zona desconocida.');if(!enabled(await configuration(),'zone:'+zone.id)&&!await can(user,'direct'))fail(403,'Zona cerrada.');if(stopping||clients.size>=128)fail(503,'World está lleno.');
   for(const c of clients.values())if(c.user.id===user.id){c.ws.close(4002,'Tu cuenta abrió World en otra pestaña.');await remove(c);}
   if([...clients.values()].filter(c=>c.zone.id===zone.id&&(!zone.private||c.user.id===user.id)).length>=20)fail(409,'La zona está llena.');const pref=await preferences(user);const home=shelterForZone(zone.id);if(home&&!await can(user,'direct')&&!await canVisitShelters(user,pref.characterId)&&(!shelters.canEnter(user,pref.characterId,zone.id)||!(await shelters.identity(user)).active)){if(zone.id!==pref.lastZone)fail(403,'Solo puedes reanudar en un refugio construido que te corresponda.');zone=zoneById(home.outside);pref.lastZone=zone.id;[pref.x,pref.y]=WORLD_MAPS[zone.id].spawn;await db.run('UPDATE world_preferences SET last_zone=?,x=?,y=?,updated=? WHERE user_id=?',zone.id,Math.round(pref.x),Math.round(pref.y),now(),user.id);}await characterService.requireSelection(user,pref.characterId,await characterContext(user));if(zone.id!==pref.lastZone&&zone.id!=='base')fail(409,'Reanuda desde tu zona guardada o desde la base.');await refresh();seasonRoster=await ceremonies.contestants();await new Promise(resolve=>wss.handleUpgrade(req,socket,head,ws=>{
    // A browser can send protocol-subscribe as soon as it receives the 101.
    // Keep those frames buffered until connect installs the message handler.
    ws.pause();
    ws.on('error',()=>{});
    void connect(ws,user,zone,pref,req).catch(error=>{
     console.warn('World socket initialization failed:',String(error.message).slice(0,160));
     ws.close(1011,'World no pudo preparar la conexión.');
    }).finally(()=>{ws.resume();resolve();});
   }));return true;
  }catch(e){if(!socket.destroyed)socket.end('HTTP/1.1 '+(e.status||500)+' World access denied\r\nConnection: close\r\n\r\n');return true;}}
 function upgrade(req,socket,head){const task=upgrading.then(()=>upgradeInner(req,socket,head));upgrading=task.catch(()=>{});return task;}
 let lastTick=now(),tickCount=0;
 const physics=setInterval(()=>{
  const t=now(),elapsed=Math.max(0,Math.min(.15,(t-lastTick)/1000)),dt=Math.min(.05,elapsed);lastTick=t;tickCount++;intimacy.tick();cameras.tick();const environment=environmentState&&survival.environment(environmentSnapshot(environmentState,t));if(tickCount%20===0)trades.prune();if(environment&&tickCount%20===0)broadcast({type:'environment',environment});
  for(const c of clients.values()){
   if(c.disconnecting)continue;
   if(gym.engaged(c.user.id)||standing.engaged(c.user.id)||potato.engaged(c.user.id)){stopActorMotion(c,t);continue;}
   if(protocol.engaged(c.user.id)){stopActorMotion(c,t);if(!c.eating&&!c.careBusy&&!c.tradeBusy&&!(c.direct&&c.user.id===reviewStaffId)){c.vitals=stepVitals(c.vitals,{seconds:dt,seated:true});if(tickCount%20===0&&environment){const next=stepWellness(c.wellness,c.vitals,{seconds:1,environment,zone:'desafios',moving:false,hasPerishable:c.hasPerishable,now:t});c.wellness=next.body;c.vitals=next.vitals;sendWellness(c);void observeLife(c).catch(()=>{});}}if(tickCount%20===0)sendVitals(c);if(t-c.savedAt>5000){checkpoint(c,t);}continue;}
   if(chef.engaged(c.user.id)){stopActorMotion(c,t);if(tickCount%20===0)sendVitals(c);if(t-c.savedAt>5000){checkpoint(c,t);}continue;}
   if(grip.engaged(c.user.id)){stopActorMotion(c,t);if(!(c.direct&&c.user.id===reviewStaffId))c.vitals=stepVitals(c.vitals,{seconds:dt});if(tickCount%20===0)sendVitals(c);if(t-c.savedAt>5000){checkpoint(c,t);}continue;}
   if(c.wellness.life.status==='dead'){void observeLife(c).catch(()=>{});continue;}
   const movement=mobility(c.wellness,c.vitals);c.wellnessSpeed=movement.speedFactor*survival.effect(c.zone.id,c.p).slow;c.input.run=c.input.run===true&&movement.canRun;
   const s=ceremonyState,r=rosterFor(c.user.id),inScene=c.zone.id==='eliminacion'&&s?.participants.includes(c.user.id)&&!['preparation','summoning','finished','cancelled'].includes(s.phase);
   if(inScene&&s.paused){c.p.moving=false;continue;}
   if(inScene){c.input={x:0,y:0,ceremony:true};const elapsed=t-s.introStarted+s.introOffset;
    if(c.sceneId!==s.id){c.sceneId=s.id;c.seatChoice=false;c.autoSeat=null;c.march='';}
    if(!c.seatChoice&&!c.pendingObject&&!c.atSeat){
     if(s.phase==='intro'&&elapsed>=8000&&elapsed<25000&&c.march!=='approach'){c.p.path=worldPath('eliminacion',c.p,councilAssembly(r?.seat||0));c.march='approach';}
     if(s.phase==='intro'&&elapsed>=25000&&elapsed<38000){c.p.path=[];c.p.moving=false;}
     if((s.phase==='intro'&&elapsed>=38000||s.phase!=='intro'&&s.phase!=='eliminating')){
      const free=seat=>!peers(c).some(o=>o!==c&&o.seat?.propId===seat.propId&&o.seat.slot===seat.slot);
      const assigned=seatPoint(r?.seat||0),seat=c.autoSeat&&free(c.autoSeat)?c.autoSeat:free(assigned)?assigned:Array.from({length:16},(_,i)=>seatPoint(i)).find(free);
      if(seat){if(c.autoSeat?.propId!==seat.propId||c.autoSeat?.slot!==seat.slot||c.march!=='seat'){c.autoSeat=seat;c.p.path=worldPath('eliminacion',c.p,seat.stand);c.march='seat';}
       if(Math.hypot(c.p.x-seat.stand.x,c.p.y-seat.stand.y)<45){c.actionFrom={x:c.p.x,y:c.p.y};Object.assign(c.p,seat,{z:0,path:[],grounded:true});c.seat={propId:seat.propId,slot:seat.slot,stand:seat.stand};c.atSeat=true;c.state='sit';c.action='sit';c.actionAt=t;}}
     }
    }
    if(s.phase==='eliminating'&&s.eliminated.includes(c.user.id)&&t>s.exitAt-16000){if(c.atSeat){stand(c);c.state='walk';const exit=WORLD_MAPS.eliminacion.props.find(p=>p.portal?.zone==='desafios');if(exit)c.p.path=worldPath('eliminacion',c.p,exit.portal);}if(t>s.exitAt&&c.zone.id==='eliminacion')void changeZone(c,'base',{force:true}).catch(()=>{});}
   }else if(t-c.lastInput>1000)c.input={x:0,y:0};
   if(c.bedActivity&&t>=c.bedActivity.until){const activity=c.bedActivity;if(activity.kind==='clean'){objectStates.set(c.zone.id+':'+activity.bedId,{cleanliness:100});void saveBedding().catch(()=>{});room(c,{type:'object',objectId:activity.bedId,value:{cleanliness:100}});send(c,{type:'remembered',message:'Limpiaste la cama. Ya está preparada para descansar.'});}else{c.wellness.privateRestAt=t;c.vitals.stress=Math.max(0,c.vitals.stress-4);sendVitals(c);}stand(c);presence(c);}
   if(c.sleeping&&c.bedRestMode==='nap'&&(c.vitals.sleep>=c.napTarget||t>=c.napUntil)){stand(c);presence(c);send(c,{type:'remembered',message:'Terminó tu siesta. Recuperaste parte de tus reservas.'});}
   if(c.swimming){const area=WORLD_MAPS[c.zone.id].waterArea;if(area){const m=mobility(c.wellness,c.vitals);c.p.x=Math.max(area.left,Math.min(area.right,c.p.x+c.input.x*100*dt*m.speedFactor));c.p.y=Math.max(area.top,Math.min(area.bottom,c.p.y+c.input.y*100*dt*m.speedFactor));c.p.moving=!!(c.input.x||c.input.y);if(c.input.x)c.p.facing=c.input.x<0?-1:1;c.p.walk+=dt*5;c.wellness.hygiene.body=Math.min(100,c.wellness.hygiene.body+dt*.2);}}else if(c.careBusy||c.wellness.life.status==='fainted'||c.sleeping){c.p.moving=false;c.p.path=[];c.input={x:0,y:0};}else if(!c.atSeat){
    const movement=c.action==='stand'&&t-c.actionAt<550?{x:0,y:0}:{...c.input,now:t,speedFactor:c.wellnessSpeed||1};
    const steps=Math.max(1,Math.ceil(elapsed/.05));
    for(let i=0;i<steps;i++)stepWorld(c.p,movement,elapsed/steps,c.zone.id);
   }else c.p.moving=false;
   if(!c.eating&&!c.careBusy&&!c.tradeBusy&&!(c.direct&&c.user.id===reviewStaffId))c.vitals=stepVitals(c.vitals,{seconds:Math.max(0,dt),moving:c.p.moving,running:c.input.run===true,seated:c.state==='sit'});
   if(t>=c.gearWearAt&&!c.gearWearing&&!c.careBusy&&!c.eating&&c.wellness.life.status==='alive'){c.gearWearAt=t+10000;c.gearWearing=true;c.queue=c.queue.then(async()=>{if(!clients.has(c.ws))return;c.gear=await survival.wear(c.user,c.wellness,{seconds:10,moving:c.p.moving,running:c.input.run===true,wetness:c.wellness.wetness,outside:WORLD_MAPS[c.zone.id].sky==='interior'?0:1,now:t});sendWellness(c);send(c,{type:'survival-personal',data:{personal:c.gear}});}).catch(()=>{}).finally(()=>c.gearWearing=false);}
   if(tickCount%20===0){if(environment&&!c.eating&&!c.careBusy&&!c.tradeBusy&&!(c.direct&&c.user.id===reviewStaffId)){const map=WORLD_MAPS[c.zone.id],bed=c.seat&&map.props.find(p=>p.id===c.seat.propId),next=stepWellness(c.wellness,c.vitals,{seconds:1,environment,zone:c.zone.id,moving:c.p.moving,running:c.input.run===true,hazard:environmentalHazard(c.zone.id,c.p,map),hospitalRest:bed?.medicalBed===true,hasPerishable:c.hasPerishable,sleeping:c.sleeping===true,napping:c.bedRestMode==='nap',bedCleanliness:objectStates.get(c.zone.id+':'+bed?.id)?.cleanliness??100,now:t});const effect=survival.effect(c.zone.id,c.p);if(effect.fire||map.shelterRoom==='patio'&&map.props.some(p=>p.survival?.fixed&&p.survival.kind==='fire'&&Math.hypot(c.p.x-p.x,c.p.y-p.y)<260)){next.body.wetness=Math.max(0,next.body.wetness-.8);next.body.exposure.cold=Math.max(0,next.body.exposure.cold-2);for(const d of next.body.conditions)if(['chill','wet-chill'].includes(d.id))d.severity=Math.max(0,d.severity-.1);}if(effect.shelter&&['refugio-1','dormitorio-2'].includes(c.zone.id)){next.vitals.stress=Math.max(0,next.vitals.stress-.01);if(c.sleeping)next.vitals.sleep=Math.min(100,next.vitals.sleep+(.03+(effect.furniture?.025:0))*sleepClothingFactor(c.wellness));}if(!effect.power&&c.hasPerishable)next.body.foodWarmth=Math.min(1800,next.body.foodWarmth+.8);if(c.p.moving&&effect.slow<1)next.vitals.energy=Math.max(0,next.vitals.energy-.015);c.wellness=next.body;c.vitals=next.vitals;c.wellnessSpeed=wellnessSnapshot(next.body).speedFactor;sendWellness(c);void observeLife(c).catch(()=>{});}sendVitals(c);}
   if(c.pendingObject&&!c.p.path.length&&!c.interacting){const requested=c.pendingObject;c.interacting=true;c.queue=c.queue.then(()=>c.pendingObject===requested?interact(c,requested,true,c.pendingSeatSlot,c.pendingBedMode||'sleep'):null).catch(e=>{c.pendingObject=null;c.pendingSeatSlot=undefined;send(c,{type:'error',message:e.status?e.message:'No se pudo examinar el objeto.'});}).finally(()=>c.interacting=false);}
   const crossing=c.wellness.life.status==='alive'&&!c.swimming&&!inScene&&!c.atSeat&&!c.transitioning&&t-(c.transitionAt||0)>1000?nearestPortal(c.p,c.zone.id):null;if(crossing?.auto&&crossing.distance<1){c.transitioning=true;c.transitionAt=t;c.queue=c.queue.then(()=>changeZone(c,crossing.zone)).catch(e=>{c.p.path=[];c.input={x:0,y:0};if(crossing.trigger){const [l,,r]=crossing.trigger;c.p.x=l<c.zone.width/2?r+24:l-24;}send(c,{type:'error',message:e.status?e.message:'El acceso no está disponible.'});}).finally(()=>c.transitioning=false);}
   if(t-c.savedAt>5000){checkpoint(c,t);}
  }
  if(tickCount%2===0){const rooms=new Map();for(const c of clients.values()){if(gym.engaged(c.user.id)||standing.engaged(c.user.id)||potato.engaged(c.user.id)||protocol.engaged(c.user.id)||grip.engaged(c.user.id)||chef.engaged(c.user.id))continue;const p=player(c),signature=JSON.stringify(p);if(c.lastWire===signature&&(!c.needsFullMovement||t-(c.fullMovementAt||0)<2500))continue;c.lastWire=signature;
   const {x,y,z,walk,vz,facing,moving,grounded,...details}=p;
   const appearance=JSON.stringify(details),full=c.wireDetails!==appearance||t-(c.fullMovementAt||0)>=2500;
   c.needsFullMovement=!full;if(full){c.wireDetails=appearance;c.fullMovementAt=t;}
   const record=full?p:{userId:p.userId,x,y,z,walk,vz,facing,moving,grounded};
   const key=roomKey(c);if(!rooms.has(key))rooms.set(key,{c,players:[],compact:[]});const batch=rooms.get(key);batch.players.push(p);batch.compact.push(record);}
   for(const {c,players,compact} of rooms.values()){
    const audience=peers(c).filter(peer=>!peer.potatoSubscribed);
    deliverSharedWorldPacket(audience.filter(peer=>peer.compactMovement),{type:'move',players:compact,serverTime:t},encodePacket);
    deliverSharedWorldPacket(audience.filter(peer=>!peer.compactMovement),{type:'move',players,serverTime:t},encodePacket);
   }}
 },50);physics.unref();
 const stateTimer=setInterval(()=>{void survival.tick().catch(()=>{});void ceremonies.tick().then(refresh).catch(()=>{});},1000);stateTimer.unref();
 const heartbeat=setInterval(()=>{
  for(const viewer of [...standingViewers.values(),...gymPeers.values()]){
   if(viewer.ws.readyState!==WebSocket.OPEN)continue;
   if(++viewer.missedPongs>=3){viewer.ws.terminate();continue;}
   viewer.ws.ping();
   void getSession(viewer.req).then(user=>requireWorld(user)).catch(error=>{
    if(error.status===401||error.status===403)viewer.ws.close(4003,'El acceso terminó.');
   });
  }
  for(const c of clients.values()){if(++c.missedPongs>=3){console.warn('World socket heartbeat timeout','pending='+Math.ceil(c.ws.bufferedAmount/1024)+'KiB','players='+clients.size);c.ws.terminate();continue;}c.ws.ping();void getSession(c.req).then(async user=>{const map=await configuration();if(!user||!(await access(user)).canPlay||!enabled(map,'zone:'+c.zone.id)&&!await can(user,'direct'))c.ws.close(4003,'El acceso terminó.');if(user){try{await characterService.requireSelection(user,c.characterId,await characterContext(user));}catch(error){if(error.status===403||error.status===409)c.ws.close(4003,'Elige un personaje autorizado y disponible.');else throw error;}}c.direct=await can(user,'direct');c.moderate=await can(user,'moderate');}).catch(error=>{console.error('World session check deferred:',error.message);});}},15000);heartbeat.unref();
 async function moderate(input,user){if(String(input.resource).startsWith('challenge:')&&!isStaff(user?.id))fail(403,'Solo el staff puede abrir o cerrar los retos.');if(!await can(user,'direct'))fail(403,'Solo un director puede abrir o cerrar World.');if(typeof input.enabled!=='boolean'||!['world','challenge:ice-breaker','challenge:dodgeball',...WORLD_ZONES.map(z=>'zone:'+z.id)].includes(input.resource))fail(400,'Selecciona un acceso válido.');await db.transaction(async()=>{await db.run('INSERT INTO world_access(resource,enabled,updated_by,updated) VALUES(?,?,?,?) ON CONFLICT(resource) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated=excluded.updated',input.resource,input.enabled?1:0,user.id,now());await audit(user,'access',input);});settings=null;const map=await configuration();for(const c of clients.values()){send(c,{type:'access',resource:input.resource,enabled:input.enabled});if(!c.direct&&(!enabled(map,'world')&&!c.moderate||!enabled(map,'zone:'+c.zone.id))){send(c,{type:'revoked',message:'El STAFF cerró este espacio.'});c.ws.close(4003);}}}
 async function handle(req,res,url,user){const p=url.pathname,admin=p==='/api/moderation/world';if(!p.startsWith('/api/world/')&&!admin)return false;res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');
  if(admin){if(!user)fail(401,'Inicia sesión.');if(!await can(user,'direct'))fail(403,'Solo un director puede administrar World.');if(req.method==='PUT')await moderate(await body(req),user);else if(req.method!=='GET')fail(405,'Acción no permitida.');json(res,{access:await access(user),zones:await zones(user),challenge:await challenge(user)});return true;}
  if(p==='/api/world/access'&&req.method==='GET'){json(res,await access(user));return true;}await requireWorld(user);if(p==='/api/world/intro/start'&&req.method==='POST'){json(res,await intro.start(user));return true;}if(p==='/api/world/intro/complete'&&req.method==='POST'){json(res,await intro.complete(user,await body(req)));return true;}if(await shop.handleHttp(req,res,url,user,{body,json}))return true;if(await protocol.handleHttp(req,res,url,user,{body,json}))return true;if(!['GET','HEAD'].includes(req.method)&&p!=='/api/world/preferences'&&!await can(user,'direct')&&!await participation.canCompete(user)&&!((p==='/api/world/clothing'||p.startsWith('/api/world/clinic/')||p.startsWith('/api/world/family'))&&await clinic.isNurse(user.id)))fail(403,'Solo los participantes confirmados pueden realizar acciones de competencia.');if(protocol.enrolled(user.id)&&!['GET','HEAD'].includes(req.method)&&!p.startsWith('/api/world/clinic/')&&!['/api/world/inventory/consume','/api/world/health/treat','/api/world/health/discard'].includes(p))fail(409,'Termina la ceremonia antes de cambiar de personaje o transferir pertenencias.');if((gym.engaged(user.id)||standing.engaged(user.id)||grip.engaged(user.id)||chef.engaged(user.id))&&!['GET','HEAD'].includes(req.method)&&!p.startsWith('/api/world/clinic/')&&!await can(user,'direct'))fail(409,'Termina el episodio para cambiar tu inventario o personaje.');await beddingReady;await sanitation.ready;await bedsReady;await survivalReady;await shelterReady;if(p==='/api/world/beds'&&req.method==='GET'){json(res,{beds:bedCounts});return true;}if(p==='/api/world/beds'&&req.method==='PUT'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede administrar las camas.');const input=await body(req);if(!['refugio-1','dormitorio-2'].includes(input?.zone)||!Number.isInteger(input.count)||input.count<0||input.count>9)fail(400,'Selecciona refugio y entre cero y nueve camas.');for(const c of clients.values())if(c.zone.id===input.zone&&(c.sleeping||c.seat?.propId?.startsWith('world-bed-')))stand(c);bedCounts=applyWorldBeds(WORLD_MAPS,{...bedCounts,[input.zone]:input.count});await db.run('UPDATE world_environment SET state=?,updated=? WHERE id=?',JSON.stringify(bedCounts),now(),'beds');broadcast({type:'beds',beds:bedCounts});json(res,{beds:bedCounts});return true;}if(p==='/api/world/family'&&req.method==='GET'){json(res,await family.snapshot(user));return true;}if(p.startsWith('/api/world/family/')&&req.method==='POST'){const input=await body(req);if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Selecciona una acción de maternidad válida.');const actions={request:family.request,respond:family.respond,action:family.action},key=p.slice('/api/world/family/'.length),action=Object.hasOwn(actions,key)?actions[key]:null;if(!action)fail(404,'Acción desconocida.');json(res,await action(user,input));return true;}if(await clinic.handle(req,res,url,user)||await lifeService.handle(req,res,url,user))return true;
  if((p==='/api/world/hot-potato/entry'||p==='/api/world/last-standing/entry')&&req.method==='GET'){
   const profile=await preferences(user),standingEntry=p==='/api/world/last-standing/entry',staff=isStaff(user.id);
   if(standingEntry&&!staff&&(!standingCast.includes(profile.characterId)||!(await participation.role(user)).active)){
    json(res,{spectator:true});return true;
   }
   try{await characterService.requireSelection(user,profile.characterId,await characterContext(user));}
   catch(error){if([403,409].includes(error.status)){json(res,standingEntry&&!staff?{spectator:true}:{needsSelection:true});return true;}throw error;}
   json(res,{zone:profile.lastZone});return true;
  }
  if(p==='/api/world/shelters'&&req.method==='GET'){json(res,{shelters:await shelterView(user)});return true;}
  if(p==='/api/world/shelters/assign'&&req.method==='POST'){
   if(!await can(user,'direct'))fail(403,'Solo Dirección puede cambiar los refugios.');
   const input=await body(req),result=await shelters.assign(input||{});
   json(res,{...result,shelters:await shelterView(user)});return true;
  }
  if(p==='/api/world/shelters/contribute'&&req.method==='POST'){const c=clientFor(user);if(!c||c.careBusy||c.eating||c.tradeBusy||c.seat)fail(409,'Termina tu acción y acércate a la entrada del refugio.');const input=await body(req),result=await shelters.contribute(user,input?.home,shelterContext(c));json(res,{...result,shelters:await shelterView(user)});return true;}
  if(privateVoices.get(user.id)?.owns(url)&&await privateVoices.get(user.id).handleHttp(req,res,url))return true;
  if(await mariaVoice.handleHttp(req,res,url))return true;
  if(await grip.handleHttp(req,res,url,user))return true;
  if(p==='/api/world/bonju-chef'&&req.method==='GET'){json(res,{episode:await chef.status(user)});return true;}
  if(p==='/api/world/last-grip'&&req.method==='GET'){json(res,{episode:await grip.status(user),history:await grip.history()});return true;}
  if(grip.engaged(user.id)&&!['GET','HEAD'].includes(req.method)&&!admin&&!await can(user,'direct'))fail(409,'Termina el episodio para cambiar tu inventario o personaje.');
  if(p==='/api/world/characters'&&req.method==='GET'){json(res,{characterAvailability:await characterAvailability(user)});return true;}
  if(p==='/api/world/characters/release'&&req.method==='POST'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede liberar un personaje.');const input=await body(req);if(typeof input?.target!=='string'||!await db.one('SELECT id FROM users WHERE id=?',input.target))fail(400,'Selecciona una cuenta registrada.');const actor=clientFor({id:input.target});if(actor&&actor.wellness.life.status!=='dead')fail(409,'El participante debe desconectarse antes de liberar su personaje.');await characterService.release(input.target);await audit(user,'release-character',{target:input.target});json(res,{ok:true,characterAvailability:await characterAvailability(user)});return true;}
  if(p==='/api/world/survival'&&req.method==='GET'){json(res,await survivalView(user));return true;}
  if(p==='/api/world/radio'&&req.method==='GET'){json(res,{contacts:await radioContacts(clientFor(user))});return true;}
  if(p==='/api/world/survival/luggage'&&req.method==='GET'){json(res,await survivalView(user,{kind:'luggage',id:url.searchParams.get('id')}));return true;}
  if(p==='/api/world/survival/storage'&&req.method==='GET'){json(res,await survivalView(user,{kind:'chest',team:url.searchParams.get('teamId')}));return true;}
  if(p==='/api/world/survival/events'&&req.method==='PUT'){const shared=await survival.eventControl(user,await body(req),{staff:await can(user,'direct')});await audit(user,'event',{type:shared.event?.type||'control'});json(res,await survivalView(user));return true;}
  if(p==='/api/world/prayer'&&req.method==='POST'){
   const input=await body(req),c=clientFor(user);if(!PRAYER_REASONS.some(r=>r.id===input?.reason))fail(400,'Selecciona una intención válida.');
   if(!c||c.wellness.life.status!=='alive'||c.careBusy||c.eating||c.tradeBusy||c.seat)fail(409,'Acércate a la iglesia y termina tu acción anterior.');
   const ctx=await survivalContext(user);if(!ctx.near(null,'prayer'))fail(409,'Acércate a las escaleras de la iglesia o al altar.');
   if((c.gear?.cooldowns?.prayer||0)>now())fail(409,'Ya has tomado este momento de calma. Puedes repetirlo en unos minutos.');
   const token=Symbol('pray'),zone=c.zone.id;c.activityToken=token;c.activity='pray';c.activityAt=now();c.careBusy=true;stopActorMotion(c,now());presence(c);
   try{await new Promise(resolve=>setTimeout(resolve,PRAYER_DURATION));if(c.activityToken!==token||!clients.has(c.ws)||c.zone.id!==zone||c.wellness.life.status!=='alive')fail(409,'Interrumpiste la oración; no se aplicó ningún cambio.');const result=await survival.act(user,{action:'pray',reason:input.reason,requestId:randomUUID()},await survivalContext(user));c.wellness=result.body;c.vitals=result.vitals;c.gear=result.data.personal;sendWellness(c);sendVitals(c);json(res,{...result.data,body:wellnessSnapshot(c.wellness),vitals:vitalView(c.vitals)});}finally{if(c.activityToken===token){c.activityToken=null;c.activity=null;c.careBusy=false;presence(c);}}return true;
  }
  if(p==='/api/world/survival/flock'&&req.method==='PUT'){
   if(!await can(user,'direct'))fail(403,'Solo Dirección puede ajustar las aves del corral.');
   const input=await body(req);
   const shared=await survival.configureFlock(input||{},{staff:true});
   await audit(user,'coop-bird-count',{team:input.team,count:input.count});
   json(res,{shared});return true;
  }
  if(p==='/api/world/survival/action'&&req.method==='POST'){const input=await body(req),c=clientFor(user);if(!c||c.wellness.life.status!=='alive'||c.eating||c.careBusy||c.tradeBusy||c.seat)fail(409,'Termina la acción actual y acércate al recurso.');const ctx=await survivalContext(user,input?.teamId);c.careBusy=true;c.input={x:0,y:0};c.p.path=[];c.p.moving=false;try{const result=await survival.act(user,input,ctx);c.wellness=result.body;c.vitals=result.vitals;c.gear=result.data.personal;c.hasPerishable=perishable((await foodStore.snapshot(user.id)).inventory.items);sendWellness(c);sendVitals(c);await observeLife(c);send(c,{type:'survival-personal',data:result.data});json(res,{...result.data,body:wellnessSnapshot(c.wellness),vitals:vitalView(c.vitals)});}finally{c.careBusy=false;}return true;}
  if(p==='/api/world/staff/player-care'&&req.method==='POST'){
   if(!await can(user,'direct')&&!await can(user,'moderate'))fail(403,'Solo Staff puede ajustar la salud de un personaje.');
   const input=await body(req),action=input?.action;
   if(typeof input?.target!=='string'||!['clear-states','restore-needs','restore-health'].includes(action))fail(400,'Selecciona un personaje y una acción válida.');
   const staff=clientFor(user),target=clientFor({id:input.target});
   const inWorld=c=>c&&clients.has(c.ws)&&!protocol.engaged(c.user.id)&&!grip.engaged(c.user.id)&&!chef.engaged(c.user.id);
   const verifyTarget=()=>{
    if(!inWorld(staff)||!inWorld(target)||staff.zone.id!==target.zone.id)fail(409,'El personaje debe estar conectado en tu misma zona de World.');
    if(target.wellness.life.status==='dead')fail(409,'Usa la opción de revivir para un personaje fallecido.');
   };
   verifyTarget();
   await patientChange(target.user,async({body,vitals})=>{
    verifyTarget();
    if(action==='clear-states'){
     body.conditions=[];
     body.exposure=createWellness().exposure;
     body.wetness=0;
     body.infection=infectionState();
     body.clinical.injuries=[];
     body.clinical.casts={};
     body.clinical.mentalPressure=0;
     body.life.vomitUntil=0;
    }
    if(action==='restore-needs')Object.assign(vitals,{hunger:100,energy:100,sleep:100,stress:0});
    if(action==='restore-health')vitals.health=100;
    return {body,vitals};
   });
   json(res,{ok:true});return true;
  }
  if(p==='/api/world/health/profile'&&req.method==='POST'){const input=await body(req);if(typeof input?.procedureConsent!=='boolean')fail(400,'Confirma o rechaza el procedimiento.');json(res,await patientChange(user,async({body,vitals})=>{if(!body.reproductive.enabled)fail(409,'Este cuidado no corresponde al personaje.');body.reproductive.procedureConsent=input.procedureConsent;return {body,vitals};}));return true;}
  if(p==='/api/world/clinic-traits'&&req.method==='GET'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede consultar antecedentes.');const target=url.searchParams.get('userId');if(!target||!await db.one('SELECT id FROM users WHERE id=?',target))fail(400,'Selecciona una cuenta.');const value=clientFor({id:target})?.wellness||await healthStore.loadBody(target);json(res,{traits:value.clinical.traits,pregnant:value.reproductive.pregnant,infectionType:value.infection.type});return true;}if(p==='/api/world/clinic-traits'&&req.method==='PUT'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede registrar antecedentes del personaje.');const input=await body(req);if(typeof input?.target!=='string'||!await db.one('SELECT id FROM users WHERE id=?',input.target))fail(400,'Selecciona una cuenta.');json(res,await patientChange({id:input.target},async({body,vitals})=>{if(input.hivType!==undefined){if(!['hiv-1','hiv-2'].includes(input.hivType))fail(400,'Selecciona VIH-1 o VIH-2.');if(body.infection.type&&body.infection.type!==input.hivType)fail(409,'Este personaje ya tiene otro antecedente infeccioso registrado.');setInfection(body,input.hivType);}if(input.autism!==undefined)body.clinical.traits.autism=input.autism===true;if(input.downSyndrome!==undefined)body.clinical.traits.downSyndrome=input.downSyndrome===true;if(input.pregnant!==undefined){if(input.pregnant===true&&!pregnancyEligible(clientFor({id:input.target})?.characterId||''))fail(409,'Este personaje no tiene un perfil reproductivo aplicable.');body.reproductive.pregnant=input.pregnant===true;body.reproductive.tested=false;}return {body,vitals};}));return true;}
  if(p==='/api/world/intimacy/nearby'&&req.method==='GET'){const c=clientFor(user);if(!c)fail(409,'Entra al mundo primero.');json(res,{people:intimacy.candidates(c,url.searchParams.get('bedId')),hasProtection:c.wellness.medicines.condom>0});return true;}
  if(p==='/api/world/intimacy/request'&&req.method==='POST'){const c=clientFor(user);if(!c)fail(409,'Entra al mundo primero.');json(res,intimacy.request(c,await body(req)));return true;}
  if(p==='/api/world/intimacy/accept'&&req.method==='POST'){json(res,intimacy.accept(user,await body(req)));return true;}
  if(p==='/api/world/intimacy/decline'&&req.method==='POST'){json(res,intimacy.decline(user,(await body(req))?.requestId));return true;}
  if(p==='/api/world/intimacy/cancel'&&req.method==='POST'){intimacy.cancel(user.id);json(res,{ok:true});return true;}
  if(p==='/api/world/trade'&&req.method==='GET'){json(res,await trades.snapshot(user));return true;}
  if(p==='/api/world/trade/accept'&&req.method==='POST'){const input=await body(req);json(res,await trades.accept(user,input?.requestId));return true;}
  if(p==='/api/world/trade/decline'&&req.method==='POST'){const input=await body(req);json(res,trades.decline(user,input?.requestId));return true;}
  if(p==='/api/world/trade/close'&&req.method==='POST'){const input=await body(req);json(res,trades.close(user,input?.tradeId));return true;}
  if(p==='/api/world/trade/transfer'&&req.method==='POST'){json(res,await trades.transfer(user,await body(req)));return true;}
  if(p==='/api/world/environment'&&req.method==='GET'){json(res,{environment:await environmentNow(),canConfigure:await can(user,'direct')});return true;}
  if(p==='/api/world/environment'&&req.method==='PUT'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede cambiar la hora y el clima.');const input=await body(req);if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Selecciona una configuración válida.');await environmentReady;try{environmentState=await healthStore.configureEnvironment(input);}catch(error){fail(400,error.message);}const environment=await environmentNow();broadcast({type:'environment',environment});await audit(user,'environment',{weather:input.weather,hour:input.hour,rate:input.rate});json(res,{environment,canConfigure:true});return true;}
  if(p==='/api/world/health'&&req.method==='GET'){json(res,{body:await ownWellness(user),vitals:await ownVitals(user),environment:await environmentNow(),...await clinicalAccess(user)});return true;}
  if(p==='/api/world/clothing'&&req.method==='POST'){const input=await body(req);if(!input||!CLOTHING.some(c=>c.id===input.clothing))fail(400,'Elige una prenda disponible.');const gear=(await survival.snapshot(user)).personal;json(res,await patientChange(user,async({body,vitals})=>{if(input.clothing==='pajamas'&&!ownsPajamas(body))fail(403,'Esta pijama no está disponible para tu personaje.');if(input.clothing==='cold'&&clientFor(user)?.sleeping)fail(409,'Levántate antes de ponerte el abrigo térmico.');if(input.clothing==='cold'&&!innateThermal(body)&&!usableGear(gear,'coat'))fail(409,'Confecciona primero un abrigo en una mesa de trabajo; necesitas tela y cuerda.');return {body:syncClothing(gear,{...body,clothing:input.clothing}),vitals};}));return true;}
  if(p==='/api/world/health/treat'&&req.method==='POST'){const input=await body(req);if(!input||!Object.hasOwn(MEDICINE_BY_ID,input.medicineId))fail(400,'Selecciona un tratamiento válido.');if(MEDICINE_BY_ID[input.medicineId].prescription&&!await clinic.isNurse(user.id)&&!await can(user,'direct'))fail(403,'Este tratamiento requiere Enfermería. Solicita una cita en el puesto de atención.');const result=await patientChange(user,async({body,vitals})=>{try{return treatCondition(body,vitals,input.medicineId,{random:()=>randomInt(0,1000000)/1000000});}catch(error){fail(409,error.message);}});if(input.medicineId==='pregnancy-test')await family.testResult(user.id,result.body.reproductive.pregnancy==='positive');if(input.medicineId==='reproductive-care'&&result.body.reproductive.pregnancy!=='positive')await family.end(user.id);json(res,result);return true;}
  if(p==='/api/world/health/discard'&&req.method==='POST'){const input=await body(req);if(!input||!Object.hasOwn(MEDICINE_BY_ID,input.medicineId)||!Number.isInteger(input.quantity)||input.quantity<1||input.quantity>30)fail(400,'Selecciona un suministro propio y una cantidad válida.');const data=await patientChange(user,async({body,vitals})=>{if((body.medicines[input.medicineId]||0)<input.quantity)fail(409,'No tienes esa cantidad en tu botiquín.');body.medicines[input.medicineId]-=input.quantity;return {body,vitals};});json(res,data);return true;}
  if(p==='/api/world/hospital'&&req.method==='GET'){if(!nearHospital(user)&&!await can(user,'direct'))fail(409,'Acércate al botiquín o al armario médico del hospital.');if(!(await clinicalAccess(user)).canUseSupplies){json(res,{clinic:await clinic.snapshot(user),canUseSupplies:false,nurse:false,staff:false});return true;}const data=await healthStore.hospital(user.id,clientFor(user)?.wellness);json(res,{...data,vitals:await ownVitals(user),staff:await can(user,'direct'),...await clinicalAccess(user)});return true;}
  if(p==='/api/world/hospital/take'&&req.method==='POST'){if(!await clinic.isNurse(user.id)&&!await can(user,'direct'))fail(403,'El armario está reservado a Enfermería. Solicita una cita en el puesto de atención.');if(!nearHospital(user))fail(409,'Acércate al botiquín o al armario médico del hospital.');const input=await body(req);if(!input||!Object.hasOwn(MEDICINE_BY_ID,input.medicineId))fail(400,'Selecciona un tratamiento válido.');const data=await patientChange(user,async({body,stock,vitals})=>{const id=input.medicineId;if(stock[id]<1)fail(409,'Este material se ha agotado.');if(Object.values(body.medicines).reduce((a,b)=>a+b,0)>=30)fail(409,'Tu botiquín admite treinta unidades.');stock[id]--;body.medicines[id]++;return {body,vitals};});json(res,{...data,staff:await can(user,'direct')});return true;}
  if(p==='/api/world/hospital'&&req.method==='PUT'){if(!await can(user,'direct'))fail(403,'Solo Dirección puede administrar los suministros médicos.');const input=await body(req);if(!input||!['fill','empty','set'].includes(input.action))fail(400,'Selecciona una acción de suministros válida.');if(input.action==='set'&&(!Object.hasOwn(MEDICINE_BY_ID,input.medicineId)||!Number.isInteger(input.quantity)||input.quantity<0||input.quantity>99))fail(400,'Selecciona material y una cantidad entre 0 y 99.');const data=await patientChange(user,async({body,stock,vitals})=>{if(input.action==='set')stock[input.medicineId]=input.quantity;else for(const id of Object.keys(stock))stock[id]=input.action==='fill'?20:0;return {body,vitals};});await audit(user,'medical-stock',input);json(res,{...data,staff:true});return true;}
  if(p==='/api/world/bootstrap'&&req.method==='GET'){const participationStatus=await participation.synchronize(user,{staff:await can(user,'direct')||await can(user,'moderate')});seasonRoster=await ceremonies.contestants();const [profile,wallet,zoneList,game,completed,ceremony,vitals]=await Promise.all([preferences(user),progression.wallet(user.id),zones(user),challenge(user),db.all("SELECT DISTINCT level FROM arcade_runs WHERE user_id=? AND game_id='ice-breaker' AND status='won'",user.id),ceremonies.view(user),ownVitals(user)]);const home=shelterForZone(profile.lastZone);if(home&&!await can(user,'direct')&&!await canVisitShelters(user,profile.characterId)&&(!shelters.canEnter(user,profile.characterId,profile.lastZone)||!(await shelters.identity(user)).active)){profile.lastZone=home.outside;[profile.x,profile.y]=WORLD_MAPS[home.outside].spawn;await db.run('UPDATE world_preferences SET last_zone=?,x=?,y=?,updated=? WHERE user_id=?',profile.lastZone,Math.round(profile.x),Math.round(profile.y),now(),user.id);}json(res,{family:await family.snapshot(user),intro:{seen:true},participation:participationStatus,protocolInvite:protocol.entry(user.id),shop:await shop.snapshot(user),shelters:await shelterView(user),mapVersion:worldMapVersion(WORLD_MAPS),characterAvailability:await characterAvailability(user),survival:await survival.snapshot(user,{staff:await can(user,'direct')}),beds:bedCounts,access:await access(user),user:{id:user.id,name:user.name,role:participationStatus.role,staff:await can(user,'direct')||await can(user,'moderate'),wallet},profile,vitals,discoveries:await discoveries(user),zones:zoneList,challenge:game,completed:completed.map(r=>Number(r.level)),...ceremony,environment:await environmentNow(),body:await ownWellness(user),...await clinicalAccess(user),serverTime:now()});return true;}
  if(p==='/api/world/vitals'&&req.method==='GET'){json(res,{vitals:await ownVitals(user)});return true;}
  if(p==='/api/world/fridge'&&req.method==='GET'){const context=await fridgeAccess(user);if(!context.staff)requireFridge(user);json(res,await foodStore.snapshot(user.id,context));return true;}
  if(['/api/world/fridge/take','/api/world/fridge/deposit'].includes(p)&&req.method==='POST'){
   const holder=requireFridge(user),request=await body(req);
   if(!request||typeof request!=='object'||Array.isArray(request))fail(400,'Selecciona un alimento.');
   const context=await fridgeAccess(user,holder),snapshot=p.endsWith('/take')
    ?await foodStore.take(user.id,request,{...context,beforeTake:input=>survival.ration(user,input)})
    :await foodStore.deposit(user.id,request,context);
   holder.hasPerishable=perishable(snapshot.inventory.items);stockChanged(snapshot.revision);json(res,snapshot);return true;
  }
  if(p==='/api/world/fridge'&&req.method==='PUT'){const context=await foodAccess(user),input=await body(req),snapshot=await foodStore.manage(user.id,input,context);await audit(user,'food-stock',{action:input.action,teamId:input.teamId,foodId:input.foodId,quantity:input.quantity,amount:input.amount,name:input.name});stockChanged(snapshot.revision);json(res,snapshot);return true;}
  if(p==='/api/world/inventory'&&req.method==='GET'){const snapshot=await foodStore.snapshot(user.id);json(res,{revision:snapshot.revision,inventory:snapshot.inventory,body:await ownWellness(user),vitals:await ownVitals(user)});return true;}
  if(p==='/api/world/inventory/consume'&&req.method==='POST'){if((clientFor(user)?.wellness||await healthStore.loadBody(user.id)).life.status!=='alive')fail(409,'Debes estar consciente para comer.');
   const input=await body(req);if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.foodId!=='string')fail(400,'Selecciona un alimento válido.');const c=clientFor(user);if(c?.eating||c?.careBusy||c?.tradeBusy)fail(409,'Espera a terminar de comer.');if(c)c.eating=true;
   try{const result=await foodStore.consume(user.id,input.foodId,async(food,freshness)=>{const current=createVitals(c?.vitals||await vitalsStore.load(user.id));if(current.lastEatAt>=0&&now()-current.lastEatAt<EAT_COOLDOWN_MS)fail(409,'Espera unos segundos antes de comer otra porción.');const recovery=freshnessRecovery(food,freshness);const next=createVitals({...current,health:current.health+recovery.health,hunger:current.hunger+recovery.hunger,energy:current.energy+recovery.energy,lastEatAt:now()});if(!recovery.spoilage&&['health','hunger','energy'].every(key=>next[key]===current[key]))fail(409,'Tus reservas están completas. El alimento se queda en tu inventario.');const wellness=registerMeal(c?.wellness||await healthStore.loadBody(user.id),{...food,freshness,spoilage:recovery.spoilage});await healthStore.saveBody(user.id,wellness);await vitalsStore.save(user.id,next);return {applied:true,vitals:next,wellness};});if(c){c.vitals=result.vitals;c.wellness=result.wellness;sendVitals(c);sendWellness(c);}const snapshot=await foodStore.snapshot(user.id);if(c)c.hasPerishable=perishable(snapshot.inventory.items);json(res,{revision:snapshot.revision,inventory:snapshot.inventory,body:wellnessSnapshot(result.wellness),vitals:vitalView(result.vitals)});}
   finally{if(c)c.eating=false;}return true;
  }
  if(p==='/api/world/preferences'&&req.method==='PUT'){
   const input=await body(req),old=await preferences(user);if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Preferencias inválidas.');if(input.characterId!==undefined&&!ids.has(input.characterId))fail(400,'Personaje inválido.');if(input.favorites!==undefined&&(!Array.isArray(input.favorites)||input.favorites.length>CHARACTERS.length||input.favorites.some(id=>!ids.has(id))))fail(400,'Favoritos inválidos.');if(input.diary!==undefined&&(typeof input.diary!=='string'||input.diary.length>4000))fail(400,'El diario admite 4000 caracteres.');
   const current=clientFor(user);if(input.characterId!==undefined&&(current?.careBusy||current?.eating||current?.tradeBusy))fail(409,'Termina la acción actual antes de cambiar de personaje.');
   const save=async()=>db.run('UPDATE world_preferences SET character_id=?,favorites=?,diary=?,updated=? WHERE user_id=?',input.characterId??old.characterId,JSON.stringify(input.favorites?[...new Set(input.favorites)]:old.favorites),input.diary??old.diary,now(),user.id);
   if(input.characterId!==undefined)await characterService.claim(user,input.characterId,await characterContext(user),save);else await save();
   for(const c of clients.values())if(c.user.id===user.id){c.characterId=input.characterId??old.characterId;applyCharacterHealthProfile(c.wellness,c.characterId);await healthStore.saveBody(c.user.id,c.wellness);sendWellness(c);if(c.seat){const prop=WORLD_MAPS[c.zone.id].props.find(p=>p.id===c.seat.propId);if(prop?.seatContact)Object.assign(c.p,seatPosition(prop,c.seat.slot,c.characterId));}presence(c);}
   if(input.characterId!==undefined)await publishShelters();json(res,{profile:await preferences(user),characterAvailability:await characterAvailability(user)});return true;
  }
  if(p==='/api/world/challenges'&&req.method==='GET'){json(res,{challenge:await challenge(user)});return true;}
  if(p==='/api/world/rig-access'&&req.method==='GET'){if(!await can(user,'direct'))fail(403,'Esta revisión está reservada al STAFF.');json(res,{ok:true});return true;}
  if(p==='/api/world/ceremony'&&req.method==='GET'){json(res,await ceremonies.view(user));return true;}
  if(p==='/api/world/history'&&req.method==='GET'){json(res,{history:await ceremonies.history()});return true;}
  if(p==='/api/world/report'&&req.method==='POST'){const b=await body(req),reason=clean(b.reason,600);if(reason.length<5||!await db.one('SELECT id FROM users WHERE id=?',b.target))fail(400,'Selecciona una cuenta y describe lo ocurrido.');await audit(user,'report',{target:b.target,reason});json(res,{ok:true});return true;}
  if(p==='/api/world/ceremony/action'&&req.method==='POST'){json(res,await ceremonies.action(user,await body(req)));await refresh();return true;}
  if(p==='/api/world/ceremony/participate'&&req.method==='POST'){json(res,await ceremonies.participant(user,await body(req)));await refresh();return true;}
  if(p==='/api/world/roster'&&req.method==='POST'){json(res,await ceremonies.rosterAction(user,await body(req)));return true;}
  if(p==='/api/world/permissions'&&req.method==='PUT'){if(!isStaff(user.id))fail(403,'Solo el STAFF principal puede delegar permisos.');const b=await body(req);if(!await db.one('SELECT id FROM users WHERE id=?',b.target)||!Array.isArray(b.permissions)||b.permissions.some(p=>!['direct','moderate'].includes(p)))fail(400,'Cuenta o permisos inválidos.');await db.transaction(async()=>{await db.run('INSERT INTO world_permissions(user_id,permissions,updated_by,updated) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET permissions=excluded.permissions,updated_by=excluded.updated_by,updated=excluded.updated',b.target,JSON.stringify([...new Set(b.permissions)]),user.id,now());await audit(user,'permissions',b);});permissions=null;json(res,{ok:true});return true;}
  fail(404,'Función de World no encontrada.');
 }
 async function close(){stopping=true;await family.close();await clinic.close();await sanitation.close();await shelters.close();await protocol.close();await gym.close();for(const c of gymPeers.values())c.ws.terminate();gymPeers.clear();await standing.close();await potato.close();await chef.close();mariaVoice.close();for(const voice of privateVoices.values())voice.close();await grip.close();clearInterval(physics);clearInterval(stateTimer);clearInterval(heartbeat);await Promise.allSettled([...clients.values()].map(async c=>{await persist(c);c.ws.terminate();}));clients.clear();for(const c of standingViewers.values())c.ws.terminate();standingViewers.clear();wss.close();}
 async function canCompete(user){return participation.canCompete(user);}
 return {handle,upgrade,access,canDirect:user=>can(user,'direct'),challengeAccess,canCompete,close};
}
