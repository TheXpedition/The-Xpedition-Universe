import {OPTIONS,defaultLook} from './engine.mjs';
export const CANVAS=[768,1536];
export const SLOTS=Object.freeze(['hair-back','base','shoe','bottom','top','dress','jacket','hair-front','shadow','liner','lashes','blush','highlight','lips','belt','necklace','earrings','gloves','bag','glasses','hat','foreground']);
const root=new URL('./art/',import.meta.url);
const validPath=src=>typeof src==='string'&&/^[a-zA-Z0-9_/-]+\.(webp|png)$/.test(src)&&!src.startsWith('/')&&!src.split('/').includes('..');
const url=src=>{if(!validPath(src))throw Error('Ruta de arte inválida');return new URL(src,root).href};
export function validateManifest(m){
 if(!m||typeof m.version!=='string'||m.canvas?.[0]!==CANVAS[0]||m.canvas?.[1]!==CANVAS[1])throw Error('Lienzo de arte incorrecto');
 for(const k of ['base','lobby','runway','host'])if(!validPath(m[k]))throw Error('Falta recurso: '+k);
 for(const [field,ids] of Object.entries(OPTIONS)){
  if(['hairColor','clothingColor','shadowColor'].includes(field))continue;
  for(const id of ids){if(id==='none')continue;const item=m.items?.[field]?.[id];if(!item||!validPath(item.thumbnail)||!Array.isArray(item.layers)||!item.layers.length)throw Error('Falta arte: '+field+'/'+id);
   const variants=field==='hair'?'hairColor':['top','bottom','dress','jacket','shoes'].includes(field)?'clothingColor':field==='shadow'?'shadowColor':null;
   if(variants)for(const color of OPTIONS[variants])if(!Array.isArray(item.variants?.[color])||!item.variants[color].length)throw Error('Falta variante: '+field+'/'+id+'/'+color);
   for(const layers of [item.layers,...Object.values(item.variants||{})])for(const layer of layers){if(!SLOTS.includes(layer.slot)||layer.slot==='base'||!validPath(layer.src))throw Error('Capa inválida: '+field+'/'+id);}
  }
 }
 return m;
}
export function compose(m,look=defaultLook()){
 const layers=[{slot:'base',src:m.base}];
 for(const [field,id] of Object.entries(look)){
  if(id==='none'||(look.dress!=='none'&&['top','bottom'].includes(field)))continue;
  const item=m.items?.[field]?.[id];if(!item)continue;
  const color=field==='hair'?look.hairColor:['top','bottom','dress','jacket','shoes'].includes(field)?look.clothingColor:field==='shadow'?look.shadowColor:null;
  layers.push(...(item.variants?.[color]||item.layers));
 }
 return layers.sort((a,b)=>SLOTS.indexOf(a.slot)-SLOTS.indexOf(b.slot));
}
export async function loadManifest(fetcher=fetch){const r=await fetcher(new URL('manifest.json',root),{cache:'no-cache'});if(!r.ok)throw Error('Catálogo gráfico todavía no disponible');return validateManifest(await r.json())}
export function createRenderer(canvas,{capacity=48,decode=async src=>{const img=new Image();img.src=src;await img.decode();return img}}={}){
 const context=canvas.getContext('2d');canvas.width=CANVAS[0];canvas.height=CANVAS[1];
 const cache=new Map();let generation=0;
 function image(src){const key=url(src);if(cache.has(key)){const p=cache.get(key);cache.delete(key);cache.set(key,p);return p}const p=Promise.resolve().then(()=>decode(key)).then(img=>{if(img.width!==CANVAS[0]||img.height!==CANVAS[1])throw Error('Capa desalineada: '+src);return img}).catch(err=>{if(cache.get(key)===p)cache.delete(key);throw err});cache.set(key,p);while(cache.size>capacity)cache.delete(cache.keys().next().value);return p}
 return {async draw(manifest,look){const turn=++generation;const layers=compose(manifest,look);const images=await Promise.all(layers.map(l=>image(l.src)));if(turn!==generation)return false;context.clearRect(0,0,...CANVAS);for(const img of images)context.drawImage(img,0,0);return true}, async preload(manifest,look){await Promise.all(compose(manifest,look).map(l=>image(l.src)))},clear(){generation++;cache.clear();context.clearRect(0,0,...CANVAS)}};
}
export const artURL=url;
