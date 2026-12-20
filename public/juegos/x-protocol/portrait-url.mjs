export function protocolStandingArt(id){
 return id==='felix'?'/juegos/shared/ice-breaker/art/ready/felix.webp':'/juegos/cast-apocalypse/'+id+'-original.png';
}
export function protocolPortrait(id){
 if(id==='felix')return '/juegos/shared/ice-breaker/art/portraits/felix.webp';
 return id==='luciano'||id==='nacho'
  ? '/juegos/cast-apocalypse/'+id+'-portrait-f4e4bc.webp'
  : '/juegos/x-protocol/art/portraits/'+id+'-face.webp';
}
