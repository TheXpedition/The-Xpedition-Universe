const optionsFor=labels=>labels.map((label,index)=>({id:String(index+1),label}));
const choice=(prompt,labels,answer)=>({kind:'choice',prompt,options:optionsFor(labels),answer:String(answer+1)});
const boolean=(prompt,answer)=>({
 kind:'boolean',prompt,options:[{id:'true',label:'Verdadero'},{id:'false',label:'Falso'}],answer:String(answer)
});
const order=(prompt,labels)=>({kind:'order',prompt,options:optionsFor(labels),answer:optionsFor(labels).map(({id})=>id)});
const match=(prompt,left,right)=>({
 kind:'match',prompt,left:optionsFor(left).map(({id,label})=>({id:'left-'+id,label})),
 options:optionsFor(right),answer:Object.fromEntries(right.map((_,i)=>['left-'+(i+1),String(i+1)]))
});
const bank=[
 {id:'general',label:'Cultura general',round:[
  choice('¿Qué expedición completó la primera vuelta al mundo por mar documentada?',['La de Colón','La de Magallanes y Elcano','La de Cortés','La de Pizarro'],1),
  boolean('El alfabeto español incluye la letra ñ.',true),
  order('Ordena estos periodos de la historia europea según su inicio, del más antiguo al más reciente.',['Antigüedad','Edad Media','Renacimiento','Revolución Industrial']),
  match('Une cada obra con el autor al que se atribuye.',['Don Quijote de la Mancha','La Odisea','Cien años de soledad','Romeo y Julieta'],['Miguel de Cervantes','Homero','Gabriel García Márquez','William Shakespeare'])
 ],final:[
  choice('¿Qué instrumento suele tener 88 teclas?',['Violín','Flauta','Piano','Trompeta'],2),
  boolean('Un siglo equivale a 100 años.',true),
  choice('¿Cuál de estas disciplinas utiliza un tablero de 64 casillas?',['Tenis','Ajedrez','Natación','Ciclismo'],1),
  boolean('Febrero siempre tiene 28 días.',false),
  choice('¿Qué sistema de escritura utiliza puntos en relieve?',['Morse','Braille','Jeroglíficos','Taquigrafía'],1),
  boolean('El símbolo romano X representa el número diez.',true)
 ]},
 {id:'geography',label:'Geografía',round:[
  choice('¿Cuál es la capital de Colombia?',['Cali','Medellín','Cartagena','Bogotá'],3),
  boolean('La cordillera de los Andes se encuentra en América del Sur.',true),
  order('Ordena estas capitales de norte a sur.',['Ottawa','Ciudad de México','Bogotá','Lima']),
  match('Une cada país con su capital.',['Japón','Argentina','Portugal','Kenia'],['Tokio','Buenos Aires','Lisboa','Nairobi'])
 ],final:[
  choice('¿Qué océano separa América de Europa?',['Índico','Pacífico','Atlántico','Ártico'],2),
  boolean('Ecuador tiene costa en el océano Pacífico.',true),
  choice('¿En qué continente está el desierto del Sahara?',['Asia','África','América','Oceanía'],1),
  boolean('Uruguay limita al oeste con Chile.',false),
  choice('¿Cuál de estos países se encuentra en el Caribe?',['Islandia','Cuba','Nepal','Mongolia'],1),
  boolean('El río Nilo desemboca en el mar Mediterráneo.',true)
 ]},
 {id:'science',label:'Ciencia',round:[
  choice('¿Qué planeta es el más grande del sistema solar?',['Marte','Venus','Júpiter','Mercurio'],2),
  boolean('El sonido puede propagarse en el vacío.',false),
  order('Ordena estos planetas del más cercano al más lejano del Sol.',['Mercurio','Venus','Tierra','Marte']),
  match('Une cada elemento químico con su símbolo.',['Oxígeno','Hierro','Sodio','Carbono'],['O','Fe','Na','C'])
 ],final:[
  choice('¿Qué órgano bombea sangre por el cuerpo?',['Pulmón','Riñón','Corazón','Estómago'],2),
  boolean('Los delfines son mamíferos.',true),
  choice('¿Qué mide un termómetro?',['Velocidad','Temperatura','Presión','Distancia'],1),
  boolean('La Luna produce su propia luz visible como una estrella.',false),
  choice('¿Cuál es la fórmula química del agua?',['CO₂','O₂','NaCl','H₂O'],3),
  boolean('Los imanes tienen un polo norte y un polo sur.',true)
 ]},
 {id:'math',label:'Matemáticas',round:[
  choice('¿Cuánto es 12 × 8?',['84','92','96','108'],2),
  boolean('La raíz cuadrada principal de 81 es 9.',true),
  order('Ordena estas cantidades de menor a mayor.',['1/8','1/4','1/2','3/4']),
  match('Une cada operación con su resultado.',['7 × 6','63 ÷ 9','15 + 19','46 − 17'],['42','7','34','29'])
 ],final:[
  choice('¿Cuánto es el 25 % de 80?',['15','20','24','40'],1),
  boolean('Todos los números primos son impares.',false),
  choice('¿Cuántos grados tiene un ángulo recto?',['45°','60°','90°','180°'],2),
  boolean('El perímetro de un cuadrado de lado 5 es 20.',true),
  choice('Si x + 7 = 18, ¿cuánto vale x?',['9','10','11','12'],2),
  boolean('0,5 representa lo mismo que 1/4.',false)
 ]},
 {id:'pop',label:'Cultura Pop',round:[
  choice('¿Cómo se llama el vaquero protagonista de Toy Story?',['Buzz','Rex','Woody','Slinky'],2),
  boolean('Pikachu es un Pokémon de tipo eléctrico.',true),
  order('Ordena estas películas de animación por su estreno original, de la más antigua a la más reciente.',['El rey león (original animada)','Toy Story','Shrek','Frozen']),
  match('Une cada personaje con su historia.',['Hermione Granger','Darth Vader','Tails','Fiona'],['Harry Potter','Star Wars','Sonic the Hedgehog','Shrek'])
 ],final:[
  choice('¿A qué banda perteneció Freddie Mercury?',['Queen','ABBA','The Beatles','Fleetwood Mac'],0),
  boolean('Mario y Luigi son hermanos.',true),
  choice('¿Cómo se llama el reino de Elsa y Anna en Frozen?',['Gondor','Arendelle','Narnia','Mordor'],1),
  boolean('Batman vive en Metrópolis.',false),
  choice('¿Qué personaje de Disney pierde una zapatilla de cristal?',['Ariel','Cenicienta','Mulán','Rapunzel'],1),
  boolean('La canción Thriller la interpreta Michael Jackson.',true)
 ]}
];

const roundVariants={
 general:[
  [
   choice('¿Quién pintó La noche estrellada?',['Monet','Dalí','Van Gogh','Rembrandt'],2),
   boolean('El ajedrez comienza con 16 piezas por lado.',true),
   order('Ordena estas etapas de la vida humana de menor a mayor edad.',['Infancia','Adolescencia','Adultez','Vejez']),
   match('Vincula cada instrumento con su familia.',['Flauta','Violín','Tambor','Trompeta'],['Viento madera','Cuerda frotada','Percusión','Viento metal'])
  ],[
   choice('¿Qué se mide con un pluviómetro?',['Distancia','Precipitación','Temperatura','Humedad relativa'],1),
   boolean('La palabra «reconocer» se lee igual de izquierda a derecha que de derecha a izquierda.',true),
   order('Ordena estas tecnologías por su aparición histórica.',['Imprenta de tipos móviles de Gutenberg','Telégrafo eléctrico','Radio','Televisión electrónica']),
   match('Relaciona cada oficio con su actividad.',['Alfarero','Sastre','Cerrajero','Ebanista'],['Modelar barro','Confeccionar ropa','Reparar cerraduras','Fabricar muebles de madera'])
  ],[
   choice('¿Cuál de estas obras fue escrita por Mary Shelley?',['Frankenstein','Drácula','Jane Eyre','Orgullo y prejuicio'],0),
   boolean('Todos los meses del calendario gregoriano tienen exactamente cuatro semanas completas y ningún día adicional.',false),
   order('Ordena estas unidades de tiempo de la más corta a la más larga.',['Segundo','Minuto','Hora','Día']),
   match('Une cada obra con el nombre de quien la pintó.',['Las meninas','La persistencia de la memoria','El grito','La joven de la perla'],['Velázquez','Dalí','Munch','Vermeer'])
  ]
 ],
 geography:[
  [
   choice('¿Cuál de estos países tiene salida al mar Mediterráneo?',['Bolivia','Austria','Túnez','Hungría'],2),
   boolean('El río Amazonas desemboca en el océano Atlántico.',true),
   order('Ordena estas ciudades de oeste a este según su longitud.',['Los Ángeles','Nueva York','Londres','Roma']),
   match('Relaciona cada país con su moneda oficial.',['Reino Unido','Japón','India','Suiza'],['Libra esterlina','Yen','Rupia india','Franco suizo'])
  ],[
   choice('¿Qué estrecho separa España de Marruecos?',['Bering','Ormuz','Gibraltar','Bósforo'],2),
   boolean('El lago Titicaca se encuentra entre Perú y Bolivia.',true),
   order('Ordena estas capitales europeas de norte a sur.',['Oslo','Copenhague','Berlín','Madrid']),
   match('Une cada ciudad con el país al que pertenece.',['Kioto','Sevilla','Recife','Montreal'],['Japón','España','Brasil','Canadá'])
  ],[
   choice('¿En qué país se encuentra la ciudad de Petra?',['Jordania','Egipto','Irak','Grecia'],0),
   boolean('Madagascar está en el océano Índico.',true),
   order('Ordena estas capitales sudamericanas de norte a sur.',['Caracas','Quito','La Paz','Montevideo']),
   match('Vincula cada isla con el país al que pertenece.',['Sicilia','Tenerife','Córcega','Creta'],['Italia','España','Francia','Grecia'])
  ]
 ],
 science:[
  [
   choice('¿Qué gas absorben las plantas del aire al hacer fotosíntesis?',['Oxígeno','Helio','Hidrógeno','Dióxido de carbono'],3),
   boolean('La piel es un órgano del cuerpo humano.',true),
   order('Ordena estas estructuras de menor a mayor escala.',['Átomo','Molécula','Célula','Organismo']),
   match('Relaciona cada parte del cuerpo con su función.',['Pulmones','Riñones','Oído','Estómago'],['Intercambiar gases','Filtrar la sangre','Detectar sonidos','Mezclar los alimentos con jugos digestivos'])
  ],[
   choice('¿De qué tipo de energía dependen principalmente los paneles fotovoltaicos?',['Luz','Viento','Calor geotérmico','Mareas'],0),
   boolean('El hierro es el elemento químico de símbolo He.',false),
   order('Ordena estas etapas del desarrollo de una mariposa.',['Huevo','Oruga','Crisálida','Mariposa adulta']),
   match('Une cada magnitud con su unidad del Sistema Internacional.',['Longitud','Masa','Tiempo','Temperatura absoluta'],['Metro','Kilogramo','Segundo','Kelvin'])
  ],[
   choice('¿Qué nombre recibe el cambio de estado de gas a líquido?',['Fusión','Sublimación','Condensación','Evaporación'],2),
   boolean('El Sol es una estrella.',true),
   order('Ordena estos cuerpos del menor al mayor diámetro aproximado.',['Luna','Marte','Tierra','Saturno']),
   match('Une cada planeta con su descripción.',['Venus','Marte','Urano','Neptuno'],['El más caliente','El planeta rojo','Gira casi de lado','El más alejado del Sol'])
  ]
 ],
 math:[
  [
   choice('Si tres cuadernos cuestan 18, ¿cuánto cuestan cinco al mismo precio unitario?',['25','30','32','36'],1),
   boolean('El número 1 se considera primo.',false),
   order('Ordena estos decimales de menor a mayor.',['0,08','0,18','0,81','0,88']),
   match('Empareja cada fracción con su porcentaje.',['1/5','1/2','3/4','9/10'],['20 %','50 %','75 %','90 %'])
  ],[
   choice('¿Qué número completa la secuencia 3, 6, 12, 24?',['26','36','42','48'],3),
   boolean('La suma de dos números impares siempre es par.',true),
   order('Ordena estos enteros de menor a mayor.',['−12','−5','0','2']),
   match('Une cada potencia con su valor.',['2³','3³','4²','5²'],['8','27','16','25'])
  ],[
   choice('¿Cuál es el promedio de 4, 8 y 12?',['6','7','8','10'],2),
   boolean('El número 15 es un múltiplo de 4.',false),
   order('Ordena estas proporciones de mayor a menor.',['98 %','3/4','0,51','2/5']),
   match('Relaciona cada figura con su número de lados.',['Triángulo','Pentágono','Heptágono','Decágono'],['3','5','7','10'])
  ]
 ],
 pop:[
  [
   choice('¿Quién dirigió la película Tiburón de 1975?',['Steven Spielberg','George Lucas','James Cameron','Ridley Scott'],0),
   boolean('SpongeBob SquarePants vive en una piña.',true),
   order('Ordena estas consolas por su primera fecha de lanzamiento.',['Super Nintendo','PlayStation','Nintendo DS','Nintendo Switch']),
   match('Une cada detective con su obra o serie.',['Sherlock Holmes','Hercule Poirot','Velma Dinkley','Benoit Blanc'],['Estudio en escarlata','Muerte en el Nilo','Scooby-Doo','Knives Out'])
  ],[
   choice('¿Cómo se llama la hermana de Elsa en Frozen?',['Merida','Moana','Anna','Rapunzel'],2),
   boolean('Link es el nombre de la princesa que da título a The Legend of Zelda.',false),
   order('Ordena estas películas de Pixar por el año de su estreno.',['Bichos: Una aventura en miniatura','Monsters, Inc.','WALL·E','Intensamente']),
   match('Une cada banda con una de sus canciones.',['Nirvana','ABBA','Queen','Oasis'],['Smells Like Teen Spirit','Dancing Queen','We Will Rock You','Wonderwall'])
  ],[
   choice('¿Qué personaje de Star Wars dice «Yo soy tu padre»?',['Obi-Wan','Yoda','Han Solo','Darth Vader'],3),
   boolean('El videojuego Tetris se basa en piezas formadas por cuatro cuadrados.',true),
   order('Ordena estas películas por su primer estreno.',['Jurassic Park','Matrix','El viaje de Chihiro','Avatar']),
   match('Une cada protagonista con su videojuego.',['Lara Croft','Kratos','Samus Aran','Aloy'],['Tomb Raider','God of War','Metroid','Horizon Zero Dawn'])
  ]
 ]
};

const finalVariants={
 general:[
  choice('¿Con qué dispositivo se observa una célula?',['Cronómetro','Microscopio','Prismáticos','Brújula'],1),
  boolean('El número romano L vale cincuenta.',true),
  choice('¿De qué país es originario el tango flamenco?',['España','Argentina','México','Portugal'],0),
  boolean('El ecuador terrestre divide a la Tierra en hemisferio norte y hemisferio sur.',true),
  choice('¿Qué parte del alcornoque se usa para fabricar tapones de corcho?',['Raíces','Corteza','Flores','Hojas'],1),
  boolean('Un año bisiesto tiene 366 días.',true),
  choice('¿Qué signo de puntuación se usa para cerrar una pregunta directa en español?',['!','?',';',':'],1),
  boolean('El portugués y el italiano pertenecen a la familia de lenguas romances.',true),
  choice('¿Qué elemento distingue la bandera olímpica?',['Cuatro estrellas','Cinco aros','Tres franjas','Seis triángulos'],1),
  boolean('El arpa es un instrumento de percusión.',false),
  choice('¿Cuál es la pieza de ajedrez que se desplaza en forma de L?',['Torre','Peón','Caballo','Alfil'],2),
  boolean('Los días de la semana se escriben normalmente con minúscula inicial en español.',true)
 ],
 geography:[
  choice('¿Cuál es la capital de Australia?',['Sídney','Melbourne','Canberra','Perth'],2),
  boolean('Portugal limita por tierra con España.',true),
  choice('¿Cuál de estos ríos pasa por París?',['Tíber','Sena','Támesis','Danubio'],1),
  boolean('La República Dominicana comparte una isla con Haití.',true),
  choice('¿En qué país está el salar de Uyuni?',['Bolivia','Ecuador','Venezuela','Uruguay'],0),
  boolean('Nueva Zelanda está en Europa.',false),
  choice('¿Qué país ocupa la mayor parte de la península arábiga?',['Omán','Catar','Arabia Saudita','Kuwait'],2),
  boolean('El mar Caspio se comunica directamente con el océano mediante un estrecho natural.',false),
  choice('¿En qué país está el Kilimanjaro?',['Kenia','Tanzania','Uganda','Etiopía'],1),
  boolean('El canal de Panamá comunica el mar Caribe con el océano Pacífico.',true),
  choice('¿En qué ciudad está la torre CN?',['Vancouver','Toronto','Ottawa','Calgary'],1),
  boolean('El estado estadounidense de Alaska tiene costa en el océano Ártico.',true)
 ],
 science:[
  choice('¿Cuál es el metal líquido a 20 °C y presión normal de esta lista?',['Cobre','Aluminio','Mercurio','Hierro'],2),
  boolean('Los hongos pertenecen al reino animal.',false),
  choice('¿Qué tipo de animal es una salamandra?',['Reptil','Anfibio','Pez','Mamífero'],1),
  boolean('La luz viaja más rápido en el vacío que en el agua.',true),
  choice('¿En qué parte de la planta se absorbe normalmente la mayor parte del agua del suelo?',['Flores','Raíces','Frutos','Semillas'],1),
  boolean('La Tierra gira alrededor de su propio eje.',true),
  choice('¿Qué componente de la sangre transporta la mayor parte del oxígeno?',['Plaquetas','Glóbulos rojos','Glóbulos blancos','Agua del plasma'],1),
  boolean('Un camaleón es un mamífero.',false),
  choice('¿Qué fuerza mantiene a la Luna en órbita alrededor de la Tierra?',['Fricción','Magnetismo','Gravedad','Empuje'],2),
  boolean('El diamante está formado por carbono.',true),
  choice('¿Qué pigmento da a muchas plantas su color verde?',['Melanina','Clorofila','Hemoglobina','Queratina'],1),
  boolean('Las arañas adultas tienen seis patas.',false)
 ],
 math:[
  choice('¿Cuánto es 144 ÷ 12?',['10','11','12','14'],2),
  boolean('La suma de los ángulos interiores de un triángulo plano es 180°.',true),
  choice('¿Qué número es el mínimo común múltiplo de 4 y 6?',['8','12','18','24'],1),
  boolean('El valor absoluto de −7 es 7.',true),
  choice('¿Cuánto es 2⁵?',['10','16','25','32'],3),
  boolean('Dividir 1 entre 0 da como resultado 0.',false),
  choice('¿Qué fracción equivale a 0,125?',['1/8','1/6','1/5','1/4'],0),
  boolean('El número 91 es primo.',false),
  choice('¿Cuál es el área de un rectángulo de 6 cm por 9 cm?',['15 cm²','30 cm²','48 cm²','54 cm²'],3),
  boolean('−3 es mayor que −9.',true),
  choice('¿Qué número multiplicado por 7 da 63?',['7','8','9','11'],2),
  boolean('Un kilómetro equivale a cien metros.',false)
 ],
 pop:[
  choice('¿Cómo se llama el ratón que protagoniza Ratatouille?',['Remy','Gusteau','Linguini','Django'],0),
  boolean('La serie Los Simpson transcurre principalmente en Springfield.',true),
  choice('¿Quién interpreta a Neo en Matrix?',['Hugh Jackman','Tom Cruise','Keanu Reeves','Brad Pitt'],2),
  boolean('Totoro es un personaje creado por Studio Ghibli.',true),
  choice('¿Cómo se llama la escuela de magia a la que asiste Harry Potter?',['Narnia','Hogwarts','Westeros','Durmstrang'],1),
  boolean('Minecraft fue creado originalmente por Nintendo.',false),
  choice('¿Quién canta Rolling in the Deep?',['Rihanna','Adele','Beyoncé','Shakira'],1),
  boolean('Dory aparece en Buscando a Nemo.',true),
  choice('¿Cómo se llama el reino ficticio de Black Panther?',['Genosha','Wakanda','Latveria','Sokovia'],1),
  boolean('Yoshi debutó en un juego de la serie Final Fantasy.',false),
  choice('¿Qué actor interpreta a Jack Sparrow?',['Orlando Bloom','Johnny Depp','Javier Bardem','Geoffrey Rush'],1),
  boolean('Sailor Moon comenzó como un manga antes de tener una serie de anime.',true)
 ]
};

export const standingCategories=Object.freeze(bank.map(({id,label})=>Object.freeze({id,label})));
export const standingRoundPools=Object.freeze(Object.fromEntries(bank.map(({id,round})=>[
 id,round.map((_,format)=>['round-'+id+'-'+format,...roundVariants[id].map((_,edition)=>'round-'+id+'-'+format+'-v'+(edition+2))])
])));
export const standingFinalPools=Object.freeze(Object.fromEntries(bank.map(({id,final})=>[
 id,[...final,...finalVariants[id]].map((_,index)=>'final-'+id+'-'+index)
])));
export const standingQuestions=Object.freeze(Object.fromEntries(bank.flatMap(({id,round,final})=>[
 ...[round,...roundVariants[id]].flatMap((questions,edition)=>questions.map((question,format)=>[standingRoundPools[id][format][edition],question])),
 ...[...final,...finalVariants[id]].map((question,index)=>[standingFinalPools[id][index],question])
])));

const normalizedPrompt=question=>question.prompt.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const prompts=Object.values(standingQuestions).map(normalizedPrompt);
if(new Set(prompts).size!==prompts.length)throw Error('El banco de The Last Standing contiene una pregunta repetida.');
