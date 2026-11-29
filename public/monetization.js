'use strict';
const publicContact=()=>state.config?.monetization?.contactEmail||'lopezvillegasdavid01@gmail.com';
const privacyContactLink=()=> 'mailto:'+publicContact()+'?subject='+encodeURIComponent('Privacidad y datos de mi cuenta · The Xpedition');
function renderPrivacy(){
 const advertising=state.config?.monetization?.adsense.enabled;
 $('#main').innerHTML=`<article class="privacy-page"><span class="eyebrow">TU LUGAR EN EL UNIVERSO</span><h1>Privacidad y contacto.</h1><p class="privacy-date">Actualizada el 19 de octubre de 2026</p><p>Esta página explica cómo funciona la comunidad de The Xpedition y cómo ponerte en contacto con su responsable.</p><h2>Tu cuenta y tu perfil.</h2><p>Guardamos el correo, nombre, contraseña protegida o identificación del proveedor de acceso, avatar, biografía y los datos de perfil que elijas completar. El nombre, avatar, biografía, nivel y datos de identidad visibles aparecen en tu perfil. Tu correo de acceso no se publica; la orientación solo se muestra si activas su visibilidad.</p><h2>Lo que compartes.</h2><p>Las publicaciones, comentarios y reacciones son visibles en la comunidad. Los chats y sus adjuntos se consultan entre los miembros de cada conversación. Los archivos y registros se almacenan en el servidor y los servicios de almacenamiento utilizados por el sitio. Las imágenes de publicaciones y portadas pasan por una revisión automática antes de mostrarse.</p><h2>Tu progreso.</h2><p>Guardamos tickets, monedas, experiencia, compras y partidas para que puedas continuar con la misma cuenta. Los tickets y las monedas son elementos internos del juego, sin conversión a dinero real. Las partidas archivadas sin terminar caducan después de 24 horas.</p><h2>Sesión y almacenamiento del navegador.</h2><p>Usamos una cookie de sesión para mantener tu acceso y almacenamiento local para preferencias, borradores, coordinación entre pestañas y copias de recuperación del simulador. Puedes desactivar el guardado automático. Borrar el almacenamiento del navegador puede cerrar tu sesión o quitar borradores locales; no reinicia los datos guardados en tu cuenta.</p><h2>Servicios externos y publicidad.</h2><p>El acceso opcional con Google utiliza los servicios de Google/Firebase y las tipografías se cargan desde Google Fonts. ${advertising?'La publicidad utiliza Google AdSense. La gestión de consentimiento y los controles disponibles se presentan mediante la plataforma publicitaria configurada.':'La publicidad de AdSense todavía no está activada; la preparación del sitio no carga anuncios ni crea una recompensa por ver publicidad.'} Abrir un enlace externo te lleva a un servicio con sus propias condiciones de privacidad.</p><h2>Seguridad y moderación.</h2><p>Usamos datos técnicos y límites de actividad para proteger cuentas, evitar recompensas repetidas y contar visitas únicas. Solo las cuentas de Staff autorizadas pueden retirar publicaciones y comentarios de la comunidad. El contenido retirado se conserva para permitir su restauración.</p><h2>Contacto y solicitudes.</h2><p>Para consultas sobre tus datos, cambios o una solicitud de eliminación de cuenta, escribe a <a href="${esc(privacyContactLink())}">${esc(publicContact())}</a>. Para identificar tu solicitud basta con indicar la cuenta; no envíes tu contraseña.</p><a class="btn secondary" href="#universo">Volver al universo ${icon('arrow')}</a></article>`;
}

/* No publisher ID, approval or consent configuration means no third-party ad requests. */
let adScript=null,adsUnavailable=false;
function loadDisplayAds(client){
 if(adScript)return adScript;
 adScript=new Promise((resolve,reject)=>{const script=document.createElement('script');script.async=true;script.crossOrigin='anonymous';script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+encodeURIComponent(client);script.onload=resolve;script.onerror=reject;document.head.append(script);});return adScript;
}
async function placeDisplayAd(){
 const config=state.config?.monetization?.adsense;if(adsUnavailable||!config?.enabled)return;
 const main=$('#main');if(!main||$('.ad-placement',main))return;
 const simulator=state.route==='simuladores';
 const catalog=simulator?$('#simulatorCatalog',main):null;
 if(simulator?!catalog:!['inicio','explorar','noticias','universo'].includes(state.route))return;
 const slot=simulator?config.simulatorSlot:config.slot;if(!slot)return;
 const section=document.createElement('aside');
 section.className=simulator?'ad-placement simulator-ad':'ad-placement';
 section.setAttribute('aria-label','Publicidad');
 section.dataset.commercial='';
 const label=document.createElement('span');label.textContent='PUBLICIDAD';
 const ins=document.createElement('ins');ins.className='adsbygoogle';ins.style.display='block';
 Object.assign(ins.dataset,{adClient:config.publisher,adSlot:slot,adFormat:simulator?'horizontal':'auto',fullWidthResponsive:simulator?'false':'true'});
 section.append(label,ins);
 if(catalog)catalog.before(section);else main.append(section);
 try{await loadDisplayAds(config.publisher);if(section.isConnected)(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch{adsUnavailable=true;section.remove();}
}
const displayAdObserver=new MutationObserver(()=>{void placeDisplayAd();});
const observeDisplayAds=()=>displayAdObserver.observe($('#main'),{childList:true});
observeDisplayAds();
window.addEventListener('pagehide',()=>displayAdObserver.disconnect());
window.addEventListener('pageshow',event=>{if(event.persisted)observeDisplayAds();});
