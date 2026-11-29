# Último Refugio

Juego de supervivencia zombi **cooperativo para 2 jugadores** (o más) en vista
isométrica, inspirado en Project Zomboid pero más accesible y con algo más de
acción. Sandbox infinito: saquear, comer, beber, curarse, construir y aguantar el
mayor número de días.

## Descargas listas para jugar

| Sistema | Archivo |
|---|---|
| Windows 10/11 | [`descargas/UltimoRefugio-Windows.zip`](descargas/UltimoRefugio-Windows.zip) |
| macOS (Apple Silicon e Intel) | [`descargas/UltimoRefugio-Mac.zip`](descargas/UltimoRefugio-Mac.zip) |

Cada zip trae un `LEEME.txt` con las instrucciones completas (instalación,
cómo jugar en cooperativo por LAN o internet, controles y consejos).

En resumen: un PC abre el juego (anfitrión) y el otro entra con el navegador
en la dirección que aparece en el menú «Invitar a tu compañero», o con su propio
ejecutable mediante «Unirse a otra partida».

## Qué tiene

- Gráficos 3D prerenderizados de aspecto realista: motor propio de trazado de rayos
  con iluminación suave, oclusión ambiental, relieve y antialiasing; personajes
  modelados con anatomía (torso, manos con dedos, cuello, calzado), ropa con
  costuras, bolsillos, cuellos, puños y cordones, pelo con mechones, sangre seca y
  fresca en manchas; los zombis visten según dónde estaban (policías, médicos,
  bomberos, obreros, granjeros…). Marcha sin deslizamientos y una animación
  distinta para cada tipo de arma (puños, cuchillo, machete, contundentes, bate,
  hacha, mazo, katana, lanza, motosierra, pistola, revólver, escopetas, rifle de
  cerrojo, fusil, subfusil, ballesta y lanzamientos), además de recarga,
  empujones, pisotones, tambaleo, derribos, caídas y muertes.
- Árboles con ramas de verdad y copas de cientos de racimos de hojas (también
  otoñales y secos), pinos por capas de ramas caídas, matorrales secos.
- Fluidez: 20 actualizaciones por segundo con interpolación en el cliente,
  suelo pre-dibujado por trozos, arranque y frenado suaves, y sprites generados en
  paralelo (todos los núcleos) que se guardan en disco para cargar al instante.
- Ventana de juego propia (motor Chromium de Edge/Chrome en modo aplicación,
  perfil dedicado y GPU forzada); al cerrarla se guarda y se sale.
- Ventanas rotas: se cruzan trepando; los zombis las pasan arrastrándose, caen
  de bruces al otro lado y tardan en levantarse.
- Escenario con texturas en relieve (césped que invade aceras y caminos,
  bordillos, asfalto agrietado, parqué, baldosas, agua con brillos), detalles
  sueltos (matas, flores, hojas, piedras, basura), cuadros, cortinas y persianas,
  bajantes, chimeneas, coches abandonados con polvo y óxido, sombras del sol,
  luz suave y mucha sangre: chorros, manchas y charcos que se quedan en el suelo.

- Mundo generado al azar de 240×240 casillas: pueblo con 32 casas, supermercado,
  hospital, comisaría, bomberos, ferretería, farmacia, restaurante, bar, tienda de
  caza, taller, escuela y almacén; además granja, lago con cabaña, cabaña de caza,
  campamento, gasolinera, control militar y base militar.
- Botín por contenedor (neveras, alacenas, cajones, armarios, taquillas, armeros,
  cajas militares, maleteros…) con tablas distintas según el tipo de edificio.
- 117 objetos: comida perecedera y enlatada, bebida, medicinas, 24 armas cuerpo a
  cuerpo con durabilidad (motosierra incluida), 8 armas de fuego (ballesta
  silenciosa incluida), granadas, bombas caseras, bengalas, molotov,
  herramientas, materiales, chalecos, mochilas, semillas y libros de habilidad.
- Combate con derribos: golpes fuertes y empujones (clic derecho) tumban zombis,
  que en el suelo reciben más daño y se pueden rematar de un pisotón.
- Supervivencia exigente: hambre, sed, cansancio, resistencia, sangrado, heridas
  que se infectan, intoxicación y **virus por mordida** (solo lo cura un antiviral).
- Zombis con oído y vista: el ruido los atrae, rompen puertas, ventanas y
  barricadas; corredores, gordos, policías y soldados; hordas nocturnas crecientes.
- Día/noche, lluvia, corte de luz y de agua a los pocos días, linternas, fogatas.
- 34 recetas: barricadas, muros, puertas, cofres, fogatas, colectores de lluvia,
  huertos, trampas, armas improvisadas, cocina y medicina.
- 4 habilidades que suben con el uso y con libros.
- Muerte permanente: si uno muere, vuelve al amanecer con un personaje nuevo
  mientras el otro siga vivo. Si mueren todos, la partida termina.
- Guardado automático en el PC anfitrión.

## Cómo está hecho

Un único ejecutable escrito en Go que contiene el servidor de la partida y el
cliente web (HTML5 Canvas + WebAudio, sin dependencias externas ni archivos de
imagen o sonido: todo se genera por código). El servidor simula el mundo a 20 Hz
y los clientes se conectan por WebSocket.

```
main.go        servidor HTTP/WebSocket, arranque, apertura del navegador
game.go        estado del mundo, bucle, clima, hordas, red
player.go      jugadores, combate, inventario, interacción, fabricación
zombie.go      IA de los zombis (sentidos, ruido, campos de flujo)
worldgen.go    generación procedural del mapa y de los edificios
defs.go        objetos, recetas, tablas de botín, tipos de edificio
save.go        guardado y carga (gzip + JSON)
platform*.go   navegador, UPnP, consola de Windows
web/           cliente: motor de sprites 3D (r3d.js), personajes y animaciones
               (chars.js), escenario (art.js), generación en paralelo
               (spr.js + worker.js), efectos y sangre (fx.js), render
               isométrico, interfaz y sonido
paquete/       LEEME.txt y lanzador de macOS que van dentro de los zips
```

## Compilar

Requiere Go 1.22 o superior.

```bash
go test ./...
go run . -dev          # modo desarrollo: trucos por chat (/give, /tp, /spawn, /spawnat, /time…)
./build.sh             # genera descargas/UltimoRefugio-Windows.zip y -Mac.zip
```

Opciones del ejecutable: `-port 27015`, `-nobrowser`, `-servidor` (no se cierra
solo), `-seed N`, `-save ruta`.
