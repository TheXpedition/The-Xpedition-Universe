export const PHASES=[
  "hair",
  "clothes",
  "accessories",
  "makeup"
];
export const DURATIONS={
  "intro": 12000,
  "hair": 120000,
  "clothes": 240000,
  "accessories": 120000,
  "makeup": 120000,
  "runway": 20000
};
export const CATEGORIES=[
  "Supervivencia chic",
  "Y2K",
  "Alta costura",
  "Gótico editorial",
  "Alfombra roja",
  "Streetwear",
  "Futurismo",
  "Moda reciclada",
  "Glam rock",
  "Old money"
];
export const OPTIONS={
  "hair": [
    "liso-largo",
    "ondas",
    "coleta-alta",
    "coleta-baja",
    "trenzas",
    "bob",
    "flequillo",
    "mono",
    "rizado",
    "semirecogido",
    "doble-mono",
    "shag"
  ],
  "hairColor": [
    "negro",
    "castano",
    "rubio",
    "cobrizo",
    "rosa",
    "morado",
    "azul",
    "plata"
  ],
  "top": [
    "basico",
    "corset",
    "camisa",
    "denim",
    "sport",
    "cuero",
    "plumas",
    "metalico",
    "tejido",
    "asimetrico"
  ],
  "bottom": [
    "pantalon",
    "cargo",
    "falda",
    "mini",
    "jeans",
    "acampanado",
    "short",
    "palazzo"
  ],
  "dress": [
    "none",
    "gala",
    "mini",
    "satin",
    "goth",
    "patchwork",
    "asimetrico"
  ],
  "jacket": [
    "none",
    "blazer",
    "bomber",
    "cuero",
    "denim",
    "abrigo",
    "bolero"
  ],
  "shoes": [
    "botas",
    "tacones",
    "tenis",
    "plataformas",
    "sandalias",
    "mocasines"
  ],
  "clothingColor": [
    "negro",
    "blanco",
    "rojo",
    "rosa",
    "morado",
    "verde",
    "azul",
    "dorado",
    "plata",
    "beige"
  ],
  "earrings": [
    "none",
    "aros",
    "perlas",
    "estrellas",
    "cruces",
    "largos"
  ],
  "necklace": [
    "none",
    "cadena",
    "choker",
    "perlas",
    "cristal",
    "colgante"
  ],
  "hat": [
    "none",
    "boina",
    "gorra",
    "cowboy",
    "sombrero",
    "diadema"
  ],
  "glasses": [
    "none",
    "cat-eye",
    "redondas",
    "rectangulares",
    "aviador"
  ],
  "bag": [
    "none",
    "mini",
    "clutch",
    "crossbody",
    "tote"
  ],
  "belt": [
    "none",
    "cuero",
    "cadena",
    "tachuelas",
    "hebilla"
  ],
  "gloves": [
    "none",
    "malla",
    "largos",
    "cuero"
  ],
  "shadow": [
    "none",
    "natural",
    "smokey",
    "glitter",
    "editorial",
    "cut-crease"
  ],
  "shadowColor": [
    "negro",
    "marron",
    "rosa",
    "rojo",
    "morado",
    "azul",
    "verde",
    "dorado",
    "plata"
  ],
  "liner": [
    "none",
    "fino",
    "cat-eye",
    "grafico",
    "doble"
  ],
  "lashes": [
    "none",
    "natural",
    "volumen",
    "dramaticas"
  ],
  "lips": [
    "none",
    "nude",
    "rojo",
    "rosa",
    "vino",
    "negro",
    "gloss"
  ],
  "blush": [
    "none",
    "durazno",
    "rosa",
    "bronce"
  ],
  "highlight": [
    "none",
    "suave",
    "intenso"
  ]
};
export const FIELDS={
  "hair": [
    "hair",
    "hairColor"
  ],
  "clothes": [
    "top",
    "bottom",
    "dress",
    "jacket",
    "shoes",
    "clothingColor"
  ],
  "accessories": [
    "earrings",
    "necklace",
    "hat",
    "glasses",
    "bag",
    "belt",
    "gloves"
  ],
  "makeup": [
    "shadow",
    "shadowColor",
    "liner",
    "lashes",
    "lips",
    "blush",
    "highlight"
  ]
};
function fail(msg){throw new Error(msg)}

export function defaultLook(){return Object.fromEntries(Object.entries(OPTIONS).map(([k,v])=>[k,v[0]]))}

export function createGame({id,players,staff,category,durations={}}){
 if(typeof id!=='string'||!id||!Array.isArray(players)||players.length!==16||!Array.isArray(staff)||!CATEGORIES.includes(category))fail('Configuración inválida');
 const ids=[...players,...staff].map(p=>p.id);
 if(ids.some(id=>typeof id!=='string'||!id||id.length>128)||new Set(ids).size!==ids.length)fail('Identidades repetidas o inválidas');
 const times={...DURATIONS};for(const k of Object.keys(times)){if(durations[k]!==undefined){if(!Number.isInteger(durations[k])||durations[k]<5000||durations[k]>600000)fail('Duración inválida');times[k]=durations[k]}}
 const people=players.map(p=>({id:p.id,name:String(p.name).slice(0,80),characterId:String(p.characterId||'').slice(0,100)}));
 const judges=staff.map(p=>({id:p.id,name:String(p.name).slice(0,80)}));
 return {id,category,players:people,staff:judges,durations:times,phase:'lobby',until:null,pausedAt:null,revision:0,runwayIndex:0,looks:Object.fromEntries(people.map(p=>[p.id,defaultLook()])),votes:[],ready:[],results:null};
}

function voterIds(g,target){return [...g.players,...g.staff].map(p=>p.id).filter(id=>id!==target)}

function finishRunway(g){const target=g.players[g.runwayIndex].id;for(const voter of voterIds(g,target))if(!g.votes.some(v=>v.target===target&&v.voter===voter))g.votes.push({target,voter,stars:1,default:true})}

function rank(g){const rows=g.players.map(p=>{const votes=g.votes.filter(v=>v.target===p.id);return {...p,stars:votes.reduce((n,v)=>n+v.stars,0),votes:votes.length}}).sort((a,b)=>b.stars-a.stars||a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id));return rows.map((r,i)=>({...r,place:i&&rows[i-1].stars===r.stars?rows.findIndex(x=>x.stars===r.stars)+1:i+1}))}

function advance(g,at){if(g.phase==='intro')g.phase='hair';else if(PHASES.includes(g.phase)){let i=PHASES.indexOf(g.phase);g.phase=PHASES[i+1]||'runway'}else if(g.phase==='runway'){finishRunway(g);if(g.runwayIndex===g.players.length-1){g.phase='finished';g.results=rank(g)}else g.runwayIndex++}else return;g.until=g.phase==='finished'?null:at+g.durations[g.phase];g.revision++}

export function tick(state,now){if(state.pausedAt!==null||state.until===null||now<state.until)return state;const g=JSON.parse(JSON.stringify(state));while(g.until!==null&&now>=g.until)advance(g,g.until);return g}

export function dispatch(state,actor,command,now){
 let g=tick(state,now);if(g===state)g=JSON.parse(JSON.stringify(state));if(!actor||command.gameId!==g.id||command.phase!==g.phase)fail('Estado desactualizado');
 const player=g.players.some(p=>p.id===actor.id),staff=g.staff.some(p=>p.id===actor.id)&&actor.staff===true;if(!player&&!staff)fail('Sin autorización');
 const a=command.action;
 if(a==='ready'&&player&&g.phase==='lobby'){g.ready=[...new Set([...g.ready,actor.id])]}
 else if(a==='start'&&staff&&g.phase==='lobby'){g.phase='intro';g.until=now+g.durations.intro}
 else if(a==='pause'&&staff&&g.until!==null&&g.pausedAt===null){g.pausedAt=now}
 else if(a==='resume'&&staff&&g.pausedAt!==null){g.until+=now-g.pausedAt;g.pausedAt=null}
 else if(a==='cancel'&&staff&&!['finished','cancelled'].includes(g.phase)){g.phase='cancelled';g.until=null;g.pausedAt=null}
 else if(a==='select'&&player&&g.pausedAt===null&&PHASES.includes(g.phase)){if(!FIELDS[g.phase].includes(command.field)||!OPTIONS[command.field]?.includes(command.value))fail('Opción no permitida');g.looks[actor.id][command.field]=command.value;if(command.field==='top'||command.field==='bottom')g.looks[actor.id].dress='none'}
 else if(a==='vote'&&(player||staff)&&g.phase==='runway'&&g.pausedAt===null){const target=g.players[g.runwayIndex].id;if(command.target!==target||actor.id===target||!Number.isInteger(command.stars)||command.stars<1||command.stars>5)fail('Voto inválido');g.votes=g.votes.filter(v=>v.target!==target||v.voter!==actor.id);g.votes.push({target,voter:actor.id,stars:command.stars,default:false})}
 else fail('Acción no permitida');
 g.revision++;return g;
}

export function snapshot(g,actor){const self=g.players.find(p=>p.id===actor?.id),staff=g.staff.some(p=>p.id===actor?.id)&&actor?.staff===true;const target=g.phase==='runway'?g.players[g.runwayIndex]:null;const canVote=!!target&&(!!self||staff)&&actor?.id!==target.id;return {id:g.id,revision:g.revision,category:g.category,phase:g.phase,until:g.until,pausedAt:g.pausedAt,players:g.players,ready:g.ready,staff,self:self?.id||null,look:self?g.looks[self.id]:null,runwayIndex:g.runwayIndex,model:target?{...target,look:g.looks[target.id]}:null,canVote,vote:canVote?g.votes.find(v=>v.target===target.id&&v.voter===actor?.id)?.stars??1:null,results:g.phase==='finished'?g.results:null}}
