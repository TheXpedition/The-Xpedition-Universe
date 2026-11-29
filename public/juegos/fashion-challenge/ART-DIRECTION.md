# The Fashion Challenge — World
Estado: desarrollo aislado. No publicar ni enlazar desde World hasta superar la revisión visual y multijugador.

## Dirección artística (requisito de aceptación)
- Referencias: cast original de Apocalypse II, public/juegos/world-characters.mjs, art de Hot Potato, The Last Grip, apocalypse-refinement.css y game-chrome.css. No cambiar archivos existentes.
- Modelo adulta universal, ilustración 2D angular de World, contorno negro grueso, colores planos, cel shading, facciones expresivas. No avatar 3D, emoji, muñeco genérico, ni partes de diferentes estilos.
- Pose editorial fija, cuerpo completo, misma silueta y anclajes. Base vestida con top y short neutros. Todas las capas se dibujan en un lienzo RGBA idéntico, propuesto 768x1536; no recortar automáticamente ni alterar la pose entre archivos.
- Orden de composición: cabello trasero, base, calzado, inferior, superior o vestido, chaqueta, cabello delantero, maquillaje, accesorios y elementos de primer plano. Definir excepciones para sombrero/cabello y vestido/inferior. Cada prenda debe tener miniatura real y recursos de color aprobados; no aplicar filtros indiscriminados al contorno o piel.
- Set panorámico original de estudio industrial rosa/cobre, con suelo libre, camerinos y pasarela. Lobby usa sprites reales de los 16 inscritos (no modelos ni retratos en cajas). Bonju original con voz o diálogo inferior.
- Interfaz compacta, cobre/metal oscuro con rosa editorial, World Condensed, componentes compartidos. Panel de catálogo desplazable, modelo siempre visible. Sin scroll de toda la página en paisaje salvo accesibilidad. No anunciar que el arte provisional es definitivo.

## Flujo
Staff selecciona categoría, 16 cuentas/characters elegibles y tiempos. Introducción de Bonju. Peinado 2 min, ropa 4 min, accesorios 2 min, maquillaje 2 min, pasarela 20 s por look (configurable). Al acabar cada reloj, se conserva la última selección válida; nadie necesita confirmar para guardarla. Staff puede pausar/reanudar. Las elecciones no se revelan hasta la pasarela. En cada turno, 15 participantes + Staff pueden votar 1–5; valor inicial y voto no modificado = 1. Sin autovotos. Una calificación por identidad, reemplazable hasta el cierre. Empates comparten puesto. Resultados únicamente al finalizar.
- Tiempos, categoría, desempate y tratamiento de ausentes por defecto son propuestas pendientes de aprobación.
- Servidor autoritativo usa sesión World confiable, servidor/episodio como scope, persistencia durable, protección contra comandos de rondas antiguas y reconexión. No aceptar rol Staff ni identidad aportados por cliente.
- No publicar catálogo hasta validar cada combinación y cargar recursos. No mostrar botones de opciones sin arte en producción.

## Contrato de arte
art/manifest.json: version, canvas [768,1536], base (url), lobby (url), runway (url), host (url), items: field -> id -> {layers:[{slot,src}], thumbnail, variants?}. URLs locales y lista blanca. Validar todos los archivos y dimensiones. WebP transparente sin alterar registro; precargar base y primera ronda, decodificar siguientes en segundo plano, caché acotada. Hacer revisión visual por peinado, tops, vestidos, chaquetas, calzado, accesorios y maquillaje y combinaciones conflictivas.

## Antes de publicación
- 16 clientes, Staff real, espectadores, desconexión/reconexión, reanudación tras reinicio, separación de servidores, votos tardíos/repetidos, permisos, empate y resultados.
- PC, móvil horizontal y vertical, iPad; controles táctiles, navegación por teclado, foco visible, reducción de animaciones, carga en red lenta.
- Verificar en una rama de preview y entorno separado. No modificar Render de producción, rutas de otros retos ni partidas en curso.
