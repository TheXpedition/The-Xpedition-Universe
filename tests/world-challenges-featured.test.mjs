import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORLD_CHALLENGE_CARDS} from '../public/juegos/world-challenge-cards.mjs';

const source=fs.readFileSync(new URL('../public/juegos/world-ui.mjs',import.meta.url),'utf8');
const start=source.indexOf('function renderChallenges(root){');
const end=source.indexOf('function renderShop(root){',start);
const markup=source.slice(start,end);

test('season challenges are shown in competition order with the first five completed',()=>{
 assert(start>0&&end>start);
 const season=WORLD_CHALLENGE_CARDS.filter(item=>item.status);
 assert.deepEqual(season.map(c=>c.id),['the-last-grip','bonju-chef','the-hunt','hot-potato','the-last-standing','gym-camila']);
 assert.deepEqual(season.map(c=>c.status),['completed','completed','completed','completed','completed','current']);
 assert.equal(season[2].description,'Rastrea pistas y encuentra a Maria por el mundo antes que tus rivales.');
 assert.deepEqual(season.map(c=>c.lobby),['/juegos/last-grip/','/juegos/bonju-chef/',undefined,'/juegos/hot-potato/index.html','/juegos/the-last-standing/','/juegos/gym-camila/']);
 assert.match(markup,/Completado/);
 assert.match(markup,/Próximos Retos/);
});

test('upcoming challenges are informational and the catalog keeps the supplied cover art',()=>{
 const upcoming=WORLD_CHALLENGE_CARDS.filter(item=>!item.status);
 assert.deepEqual(upcoming.map(c=>c.id),['apo-cars','the-x-feud','critical-flow','the-brain','the-witching-hour','make-that-noise','death-zone','tactical-sketch','bunker-grid','shatter-point','knockout']);
 assert(upcoming.every(item=>!item.lobby));
 assert.equal(new Set(WORLD_CHALLENGE_CARDS.map(c=>c.id)).size,17);
 assert.match(markup,/<article class="featured-challenge challenge-informative"/);
 assert.match(markup,/loading="lazy" decoding="async"/);
 for(const card of WORLD_CHALLENGE_CARDS){
  const data=fs.readFileSync(new URL('../public'+card.image,import.meta.url));
  assert.equal(data.toString('ascii',0,4),'RIFF');
  assert.equal(data.toString('ascii',8,12),'WEBP');
 }
});
