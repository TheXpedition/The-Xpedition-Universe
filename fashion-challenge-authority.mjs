import {createGame,dispatch,tick,snapshot} from './public/juegos/fashion-challenge/engine.mjs';
// Adapter boundary: load/save MUST be scoped to World server + episode id.
// All callers must supply identity from the existing trusted World session, never from a client payload.
// A single authoritative worker per key is required; multi-worker deployments need a transactional CAS/lock.
export function createFashionAuthority({load,save,now=Date.now}){
 if(typeof load!=='function'||typeof save!=='function')throw Error('Persistent storage adapter required');
 const queue=new Map();
 function serialized(key,fn){if(typeof key!=='string'||!key)throw Error('Missing server scope');const previous=queue.get(key)||Promise.resolve();const task=previous.catch(()=>{}).then(fn);queue.set(key,task);const cleanup=()=>{if(queue.get(key)===task)queue.delete(key)};task.then(cleanup,cleanup);return task}
 async function current(key){const state=await load(key);if(!state)throw Error('No existe el reto');const updated=tick(state,now());if(updated.revision!==state.revision)await save(key,updated);return updated}
 return {
  create(key,actor,config){return serialized(key,async()=>{if(actor?.staff!==true)throw Error('Sin autorización');const old=await load(key);if(old&&!['finished','cancelled'].includes(old.phase))throw Error('Ya existe una partida activa');const g=createGame(config);await save(key,g);return snapshot(g,actor)})},
  state(key,actor){return serialized(key,async()=>snapshot(await current(key),actor))},
  command(key,actor,command){return serialized(key,async()=>{const g=dispatch(await current(key),actor,command,now());await save(key,g);return snapshot(g,actor)})},
 };
}
