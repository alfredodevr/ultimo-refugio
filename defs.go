package main

// ---------------------------------------------------------------------------
// Definiciones estáticas del juego: suelos, objetos, ítems, recetas y botín.
// El cliente recibe estas tablas al conectarse, así que no hay ids duplicados
// en el JavaScript: todo se resuelve por clave.
// ---------------------------------------------------------------------------

// Tipos de suelo.
const (
	G_GRASS = iota
	G_DIRT
	G_ROAD
	G_ROADLV // carretera con línea (vía vertical)
	G_ROADLH // carretera con línea (vía horizontal)
	G_SIDEWALK
	G_WOOD
	G_TILE
	G_CONCRETE
	G_WATER
	G_SAND
	G_FOREST
	G_CARPET
	G_PARKING
	G_FIELD
)

var groundKeys = []string{"grass", "dirt", "road", "roadlv", "roadlh", "sidewalk", "wood", "tile",
	"concrete", "water", "sand", "forest", "carpet", "parking", "field"}

// Objetos que ocupan una casilla.
const (
	O_NONE = iota
	O_WALL_BRICK
	O_WALL_WOOD
	O_WALL_WHITE
	O_WALL_METAL
	O_WALL_CONCRETE
	O_WALL_LOG // muro construido por jugadores
	O_FENCE_WOOD
	O_FENCE_METAL
	O_DOOR
	O_DOOR_OPEN
	O_DOOR_LOCKED
	O_DOOR_BARR
	O_DOOR_METAL // puerta reforzada cerrada (armerías)
	O_WINDOW
	O_WINDOW_BROKEN
	O_WINDOW_BARR
	O_TREE
	O_PINE
	O_BUSH
	O_BUSH_BERRY
	O_ROCK
	O_FRIDGE
	O_CUPBOARD
	O_COUNTER
	O_STOVE
	O_SINK
	O_TABLE
	O_SOFA
	O_BED
	O_WARDROBE
	O_DRESSER
	O_BOOKSHELF
	O_TV
	O_TOILET
	O_MEDCAB
	O_DESK
	O_FILECAB
	O_LOCKER
	O_SHELF
	O_CRATE
	O_CARDBOX
	O_MILCRATE
	O_GUNLOCKER
	O_TOOLBOX
	O_TRASH
	O_VENDING
	O_REGISTER
	O_FREEZER
	O_MEDSHELF
	O_HOSPBED
	O_WORKBENCH
	O_BARREL
	O_GASPUMP
	O_CAR_A // coche orientado en X (ancla), ocupa también x+1
	O_CAR_B // coche orientado en Y (ancla), ocupa también y+1
	O_CAR_PART
	O_TENT
	O_SLEEPBAG
	O_CHEST
	O_FIRE_OFF
	O_FIRE_ON
	O_COLLECTOR
	O_SOIL
	O_CROP1
	O_CROP2
	O_CROP3
	O_SPIKES
	O_PILE
	O_CORPSE
	O_HAY
	O_WELL
	O_COUNT
)

type ObjDef struct {
	Key    string  `json:"k"`
	Name   string  `json:"n"`
	Solid  bool    `json:"s,omitempty"`
	Opaque bool    `json:"o,omitempty"`
	Wall   bool    `json:"w,omitempty"`  // se dibuja recortado dentro de edificios
	Slow   bool    `json:"sl,omitempty"` // se puede cruzar, pero despacio
	Cont   string  `json:"c,omitempty"`  // tabla de botín por defecto (es contenedor)
	Act    string  `json:"a,omitempty"`  // acción principal [E]
	Act2   string  `json:"a2,omitempty"` // acción secundaria [Q]
	HP     int     `json:"-"`            // resistencia si se puede romper
	Cap    float64 `json:"-"`            // capacidad en kg de contenedores
	Built  bool    `json:"-"`            // construido por jugadores (se puede desmontar)
}

var objDefs = [O_COUNT]ObjDef{
	O_NONE:          {Key: "none"},
	O_WALL_BRICK:    {Key: "wall_brick", Name: "Pared de ladrillo", Solid: true, Opaque: true, Wall: true},
	O_WALL_WOOD:     {Key: "wall_wood", Name: "Pared de madera", Solid: true, Opaque: true, Wall: true},
	O_WALL_WHITE:    {Key: "wall_white", Name: "Pared", Solid: true, Opaque: true, Wall: true},
	O_WALL_METAL:    {Key: "wall_metal", Name: "Pared metálica", Solid: true, Opaque: true, Wall: true},
	O_WALL_CONCRETE: {Key: "wall_concrete", Name: "Muro de hormigón", Solid: true, Opaque: true, Wall: true},
	O_WALL_LOG:      {Key: "wall_log", Name: "Muro de tablas", Solid: true, Opaque: true, Wall: true, HP: 320, Act2: "Desmontar", Built: true},
	O_FENCE_WOOD:    {Key: "fence_wood", Name: "Valla de madera", Solid: true},
	O_FENCE_METAL:   {Key: "fence_metal", Name: "Valla metálica", Solid: true},
	O_DOOR:          {Key: "door", Name: "Puerta", Solid: true, Opaque: true, Wall: true, HP: 110, Act: "Abrir"},
	O_DOOR_OPEN:     {Key: "door_open", Name: "Puerta", Wall: true, Act: "Cerrar"},
	O_DOOR_LOCKED:   {Key: "door_locked", Name: "Puerta cerrada con llave", Solid: true, Opaque: true, Wall: true, HP: 110, Act: "Forzar"},
	O_DOOR_BARR:     {Key: "door_barr", Name: "Puerta con barricada", Solid: true, Opaque: true, Wall: true, HP: 380, Act2: "Quitar barricada"},
	O_DOOR_METAL:    {Key: "door_metal", Name: "Puerta reforzada", Solid: true, Opaque: true, Wall: true, HP: 500, Act: "Forzar"},
	O_WINDOW:        {Key: "window", Name: "Ventana", Solid: true, Wall: true, HP: 25, Act: "Romper"},
	O_WINDOW_BROKEN: {Key: "window_broken", Name: "Ventana rota", Wall: true, Slow: true},
	O_WINDOW_BARR:   {Key: "window_barr", Name: "Ventana con barricada", Solid: true, Opaque: true, Wall: true, HP: 300, Act2: "Quitar barricada"},
	O_TREE:          {Key: "tree", Name: "Árbol", Solid: true, HP: 100},
	O_PINE:          {Key: "pine", Name: "Pino", Solid: true, HP: 100},
	O_BUSH:          {Key: "bush", Name: "Arbusto", Slow: true, Act: "Buscar"},
	O_BUSH_BERRY:    {Key: "bush_berry", Name: "Arbusto con bayas", Slow: true, Act: "Recoger bayas"},
	O_ROCK:          {Key: "rock", Name: "Rocas", Solid: true, Act: "Recoger piedra"},
	O_FRIDGE:        {Key: "fridge", Name: "Nevera", Solid: true, Cont: "fridge", Act: "Abrir", Cap: 40},
	O_CUPBOARD:      {Key: "cupboard", Name: "Alacena", Solid: true, Cont: "cupboard", Act: "Abrir", Cap: 30},
	O_COUNTER:       {Key: "counter", Name: "Cajones de cocina", Solid: true, Cont: "counter", Act: "Abrir", Cap: 25},
	O_STOVE:         {Key: "stove", Name: "Estufa", Solid: true},
	O_SINK:          {Key: "sink", Name: "Fregadero", Solid: true, Act: "Beber", Act2: "Llenar botellas"},
	O_TABLE:         {Key: "table", Name: "Mesa", Solid: true},
	O_SOFA:          {Key: "sofa", Name: "Sofá", Solid: true, Act: "Dormir"},
	O_BED:           {Key: "bed", Name: "Cama", Solid: true, Act: "Dormir"},
	O_WARDROBE:      {Key: "wardrobe", Name: "Armario", Solid: true, Cont: "wardrobe", Act: "Abrir", Cap: 40},
	O_DRESSER:       {Key: "dresser", Name: "Cómoda", Solid: true, Cont: "dresser", Act: "Abrir", Cap: 20},
	O_BOOKSHELF:     {Key: "bookshelf", Name: "Estantería", Solid: true, Cont: "bookshelf", Act: "Abrir", Cap: 25},
	O_TV:            {Key: "tv", Name: "Televisor", Solid: true},
	O_TOILET:        {Key: "toilet", Name: "Inodoro", Solid: true, Act: "Beber (agua sucia)", Act2: "Llenar botellas"},
	O_MEDCAB:        {Key: "medcab", Name: "Botiquín de baño", Solid: true, Cont: "medcab", Act: "Abrir", Cap: 12},
	O_DESK:          {Key: "desk", Name: "Escritorio", Solid: true, Cont: "desk", Act: "Abrir", Cap: 20},
	O_FILECAB:       {Key: "filecab", Name: "Archivador", Solid: true, Cont: "desk", Act: "Abrir", Cap: 20},
	O_LOCKER:        {Key: "locker", Name: "Casillero", Solid: true, Cont: "locker", Act: "Abrir", Cap: 25},
	O_SHELF:         {Key: "shelf", Name: "Estante", Solid: true, Cont: "shelf", Act: "Buscar", Cap: 40},
	O_CRATE:         {Key: "crate", Name: "Caja de madera", Solid: true, Cont: "crate", Act: "Abrir", Cap: 50},
	O_CARDBOX:       {Key: "cardbox", Name: "Caja de cartón", Solid: true, Cont: "cardbox", Act: "Abrir", Cap: 25},
	O_MILCRATE:      {Key: "milcrate", Name: "Caja militar", Solid: true, Cont: "milcrate", Act: "Abrir", Cap: 60},
	O_GUNLOCKER:     {Key: "gunlocker", Name: "Armero", Solid: true, Cont: "gunlocker", Act: "Abrir", Cap: 40},
	O_TOOLBOX:       {Key: "toolbox", Name: "Carro de herramientas", Solid: true, Cont: "toolbox", Act: "Abrir", Cap: 40},
	O_TRASH:         {Key: "trash", Name: "Basurero", Solid: true, Cont: "trash", Act: "Rebuscar", Cap: 20},
	O_VENDING:       {Key: "vending", Name: "Máquina expendedora", Solid: true, Cont: "vending", Act: "Abrir", Cap: 30},
	O_REGISTER:      {Key: "register", Name: "Mostrador", Solid: true, Cont: "register", Act: "Abrir", Cap: 20},
	O_FREEZER:       {Key: "freezer", Name: "Congelador", Solid: true, Cont: "freezer", Act: "Abrir", Cap: 50},
	O_MEDSHELF:      {Key: "medshelf", Name: "Estante médico", Solid: true, Cont: "medshelf", Act: "Buscar", Cap: 30},
	O_HOSPBED:       {Key: "hospbed", Name: "Camilla", Solid: true, Act: "Dormir"},
	O_WORKBENCH:     {Key: "workbench", Name: "Banco de trabajo", Solid: true, Cont: "toolbox", Act: "Abrir", Cap: 40},
	O_BARREL:        {Key: "barrel", Name: "Barril", Solid: true, Cont: "barrel", Act: "Abrir", Cap: 30},
	O_GASPUMP:       {Key: "gaspump", Name: "Surtidor de gasolina", Solid: true, Act: "Llenar bidón"},
	O_CAR_A:         {Key: "car_a", Name: "Coche abandonado", Solid: true, Cont: "car", Act: "Abrir maletero", Cap: 50},
	O_CAR_B:         {Key: "car_b", Name: "Coche abandonado", Solid: true, Cont: "car", Act: "Abrir maletero", Cap: 50},
	O_CAR_PART:      {Key: "car_part", Name: "Coche abandonado", Solid: true},
	O_TENT:          {Key: "tent", Name: "Tienda de campaña", Solid: true, Cont: "tent", Act: "Abrir", Cap: 30},
	O_SLEEPBAG:      {Key: "sleepbag", Name: "Saco de dormir", Act: "Dormir", Act2: "Recoger", Built: true},
	O_CHEST:         {Key: "chest", Name: "Cofre", Solid: true, Cont: "empty", Act: "Abrir", Act2: "Desmontar", Cap: 80, HP: 150, Built: true},
	O_FIRE_OFF:      {Key: "fire_off", Name: "Fogata apagada", Solid: true, Act: "Encender", Act2: "Añadir leña", Built: true},
	O_FIRE_ON:       {Key: "fire_on", Name: "Fogata", Solid: true, Act: "Apagar", Act2: "Añadir leña", Built: true},
	O_COLLECTOR:     {Key: "collector", Name: "Colector de lluvia", Solid: true, Act: "Beber", Act2: "Llenar botellas", HP: 120, Built: true},
	O_SOIL:          {Key: "soil", Name: "Tierra arada", Act: "Sembrar", Act2: "Quitar", Built: true},
	O_CROP1:         {Key: "crop1", Name: "Brote", Act: "Regar"},
	O_CROP2:         {Key: "crop2", Name: "Planta creciendo", Act: "Regar"},
	O_CROP3:         {Key: "crop3", Name: "Cultivo maduro", Act: "Cosechar"},
	O_SPIKES:        {Key: "spikes", Name: "Trampa de púas", Act2: "Desmontar", Built: true},
	O_PILE:          {Key: "pile", Name: "Objetos en el suelo", Cont: "empty", Act: "Recoger"},
	O_CORPSE:        {Key: "corpse", Name: "Cadáver", Cont: "empty", Act: "Registrar"},
	O_HAY:           {Key: "hay", Name: "Paca de heno", Solid: true},
	O_WELL:          {Key: "well", Name: "Pozo de agua", Solid: true, Act: "Beber", Act2: "Llenar botellas"},
}

// ---------------------------------------------------------------------------
// Ítems
// ---------------------------------------------------------------------------

type ItemDef struct {
	ID    string  `json:"id"`
	Name  string  `json:"n"`
	Desc  string  `json:"d,omitempty"`
	W     float64 `json:"w"`
	Stack int     `json:"st"`
	Cat   string  `json:"c"` // food drink med weapon gun throw ammo tool mat wear bag seed book place
	Icon  string  `json:"i"` // "forma:color"
	Tag   string  `json:"tag,omitempty"`

	Hunger  float64 `json:"hu,omitempty"`
	Thirst  float64 `json:"th,omitempty"`
	Energy  float64 `json:"en,omitempty"` // reduce el cansancio
	Heal    float64 `json:"he,omitempty"`
	Sick    float64 `json:"si,omitempty"` // prob. de enfermar al consumir
	Perish  float64 `json:"pe,omitempty"` // días hasta pudrirse (0 = nunca)
	Becomes string  `json:"be,omitempty"`
	Use     string  `json:"u,omitempty"`

	Dmg    float64 `json:"dmg,omitempty"`
	Range  float64 `json:"rg,omitempty"`
	CD     float64 `json:"cd,omitempty"`
	Multi  int     `json:"mu,omitempty"`
	Dur    int     `json:"dur,omitempty"`
	Stam   float64 `json:"sm,omitempty"`
	Knock  float64 `json:"kn,omitempty"`
	Noise  float64 `json:"no,omitempty"`
	Ammo   string  `json:"am,omitempty"`
	Mag    int     `json:"mag,omitempty"`
	Spread float64 `json:"sp,omitempty"`
	Pel    int     `json:"pl,omitempty"`
	Auto   bool    `json:"au,omitempty"`
	Chop   bool    `json:"ch,omitempty"` // tala árboles
	Pry    bool    `json:"pry,omitempty"`
	Smash  float64 `json:"smash,omitempty"` // multiplicador contra estructuras

	Armor float64 `json:"ar,omitempty"`
	Cap   float64 `json:"cap,omitempty"`
	Skill string  `json:"sk,omitempty"`
	Crop  string  `json:"crop,omitempty"`
}

var itemList = []ItemDef{
	// --- Comida ---
	{ID: "lata_frijoles", Name: "Lata de frijoles", W: 0.4, Stack: 10, Cat: "food", Icon: "can:#b5462f", Hunger: 34, Desc: "Comida enlatada. No se pudre."},
	{ID: "lata_atun", Name: "Lata de atún", W: 0.25, Stack: 10, Cat: "food", Icon: "can:#3d6fa8", Hunger: 24, Tag: "carne"},
	{ID: "lata_sopa", Name: "Sopa enlatada", W: 0.4, Stack: 10, Cat: "food", Icon: "can:#c98a2b", Hunger: 28, Thirst: 12},
	{ID: "lata_fruta", Name: "Fruta en almíbar", W: 0.4, Stack: 10, Cat: "food", Icon: "can:#d8b13a", Hunger: 20, Thirst: 12},
	{ID: "cereal", Name: "Caja de cereal", W: 0.3, Stack: 5, Cat: "food", Icon: "box:#d9a441", Hunger: 26, Thirst: -5},
	{ID: "papas_fritas", Name: "Papas fritas", W: 0.1, Stack: 10, Cat: "food", Icon: "bag:#d94f3a", Hunger: 14, Thirst: -8},
	{ID: "chocolate", Name: "Barra de chocolate", W: 0.1, Stack: 10, Cat: "food", Icon: "bar:#5b3520", Hunger: 14, Energy: 6},
	{ID: "galletas", Name: "Galletas", W: 0.15, Stack: 10, Cat: "food", Icon: "box:#b9824a", Hunger: 17, Thirst: -4},
	{ID: "pan", Name: "Pan", W: 0.3, Stack: 5, Cat: "food", Icon: "bread:#c9954f", Hunger: 22, Perish: 3},
	{ID: "manzana", Name: "Manzana", W: 0.15, Stack: 10, Cat: "food", Icon: "fruit:#c8372d", Hunger: 12, Thirst: 6, Perish: 5},
	{ID: "queso", Name: "Queso", W: 0.25, Stack: 5, Cat: "food", Icon: "cheese:#e3b93c", Hunger: 20, Perish: 5},
	{ID: "carne_cruda", Name: "Carne cruda", W: 0.4, Stack: 5, Cat: "food", Icon: "meat:#b3413f", Hunger: 18, Sick: 0.75, Perish: 2, Desc: "Cocínala en una fogata o estufa.", Tag: "carne"},
	{ID: "carne_asada", Name: "Carne asada", W: 0.35, Stack: 5, Cat: "food", Icon: "meat:#7a4526", Hunger: 50, Perish: 3},
	{ID: "pescado_crudo", Name: "Pescado crudo", W: 0.35, Stack: 5, Cat: "food", Icon: "fish:#7d9bb0", Hunger: 14, Sick: 0.6, Perish: 2, Tag: "carne"},
	{ID: "pescado_asado", Name: "Pescado asado", W: 0.3, Stack: 5, Cat: "food", Icon: "fish:#b07a3c", Hunger: 40, Perish: 3},
	{ID: "arroz", Name: "Bolsa de arroz", W: 0.5, Stack: 5, Cat: "mat", Icon: "bag:#e8e2d0", Desc: "Hay que cocinarlo con agua en una olla."},
	{ID: "arroz_cocido", Name: "Arroz cocido", W: 0.4, Stack: 5, Cat: "food", Icon: "bowl:#efe9da", Hunger: 38, Thirst: 5, Perish: 3},
	{ID: "zanahoria", Name: "Zanahoria", W: 0.12, Stack: 20, Cat: "food", Icon: "carrot:#e2792a", Hunger: 11, Thirst: 4, Perish: 8, Tag: "verdura"},
	{ID: "papa", Name: "Papa", W: 0.18, Stack: 20, Cat: "food", Icon: "fruit:#b8935a", Hunger: 8, Sick: 0.15, Perish: 12, Tag: "verdura", Desc: "Mejor asada."},
	{ID: "papa_asada", Name: "Papa asada", W: 0.18, Stack: 10, Cat: "food", Icon: "fruit:#8a6233", Hunger: 28, Perish: 4},
	{ID: "tomate", Name: "Tomate", W: 0.12, Stack: 20, Cat: "food", Icon: "fruit:#d93a2b", Hunger: 10, Thirst: 8, Perish: 5, Tag: "verdura"},
	{ID: "repollo", Name: "Repollo", W: 0.4, Stack: 10, Cat: "food", Icon: "fruit:#8fbf5a", Hunger: 15, Thirst: 5, Perish: 7, Tag: "verdura"},
	{ID: "estofado", Name: "Estofado", W: 0.6, Stack: 5, Cat: "food", Icon: "bowl:#a8632e", Hunger: 70, Thirst: 20, Heal: 5, Perish: 3},
	{ID: "bayas", Name: "Bayas silvestres", W: 0.05, Stack: 30, Cat: "food", Icon: "berries:#7b3fa0", Hunger: 6, Thirst: 4, Perish: 3},
	{ID: "racion_militar", Name: "Ración militar", W: 0.5, Stack: 5, Cat: "food", Icon: "box:#5c6b3a", Hunger: 60, Energy: 5},
	// --- Bebida ---
	{ID: "botella_agua", Name: "Botella de agua", W: 0.5, Stack: 10, Cat: "drink", Icon: "bottle:#58a6e0", Thirst: 42, Becomes: "botella_vacia"},
	{ID: "botella_sucia", Name: "Botella de agua sucia", W: 0.5, Stack: 10, Cat: "drink", Icon: "bottle:#8a8f5a", Thirst: 42, Sick: 0.5, Becomes: "botella_vacia", Desc: "Hiérvela en una olla para purificarla."},
	{ID: "botella_vacia", Name: "Botella vacía", W: 0.05, Stack: 10, Cat: "mat", Icon: "bottle:#cfd8dc", Desc: "Llénala en un fregadero, pozo o colector."},
	{ID: "refresco", Name: "Refresco", W: 0.35, Stack: 10, Cat: "drink", Icon: "can:#d12f2f", Thirst: 26, Hunger: 5, Energy: 3},
	{ID: "cerveza", Name: "Cerveza", W: 0.35, Stack: 10, Cat: "drink", Icon: "bottle:#9a6a1f", Thirst: 16, Energy: -5},
	{ID: "whisky", Name: "Whisky", W: 0.6, Stack: 5, Cat: "drink", Icon: "bottle:#b5651d", Thirst: 6, Energy: -10, Desc: "También sirve para desinfectar o hacer cócteles molotov."},
	{ID: "bebida_energetica", Name: "Bebida energética", W: 0.3, Stack: 10, Cat: "drink", Icon: "can:#2fbf5b", Thirst: 16, Energy: 22},
	// --- Medicina ---
	{ID: "venda", Name: "Venda", W: 0.05, Stack: 20, Cat: "med", Icon: "bandage:#f1ece0", Use: "bandage", Desc: "Detiene el sangrado."},
	{ID: "trapo", Name: "Trapo", W: 0.05, Stack: 30, Cat: "med", Icon: "rag:#a39a86", Use: "rag", Desc: "Venda improvisada: detiene el sangrado pero puede infectar la herida."},
	{ID: "desinfectante", Name: "Desinfectante", W: 0.2, Stack: 10, Cat: "med", Icon: "bottle:#7fd1c3", Use: "disinfect", Desc: "Limpia heridas y evita infecciones."},
	{ID: "antibioticos", Name: "Antibióticos", W: 0.05, Stack: 10, Cat: "med", Icon: "pill:#e6e04a", Use: "antibiotic", Desc: "Cura heridas infectadas y malestar estomacal."},
	{ID: "analgesicos", Name: "Analgésicos", W: 0.05, Stack: 10, Cat: "med", Icon: "pill:#e07a7a", Use: "painkiller", Heal: 18, Desc: "Recupera algo de salud."},
	{ID: "botiquin", Name: "Botiquín", W: 0.6, Stack: 3, Cat: "med", Icon: "kit:#d43b3b", Use: "firstaid", Heal: 45, Desc: "Cura bastante salud, detiene el sangrado y limpia heridas."},
	{ID: "antiviral", Name: "Antiviral experimental", W: 0.1, Stack: 3, Cat: "med", Icon: "syringe:#9b5de5", Use: "antiviral", Desc: "Lo único que detiene el virus zombi. Muy raro: hospital y base militar."},
	{ID: "vitaminas", Name: "Vitaminas", W: 0.05, Stack: 10, Cat: "med", Icon: "pill:#f29f3d", Use: "vitamin", Energy: 15},
	// --- Armas cuerpo a cuerpo ---
	{ID: "cuchillo", Name: "Cuchillo de cocina", W: 0.3, Stack: 1, Cat: "weapon", Icon: "knife:#c9ced3", Tag: "cuchillo", Dmg: 16, Range: 1.05, CD: 0.45, Multi: 1, Dur: 60, Stam: 5, Knock: 0.2, Noise: 3},
	{ID: "cuchillo_caza", Name: "Cuchillo de caza", W: 0.4, Stack: 1, Cat: "weapon", Icon: "knife:#8d99a6", Tag: "cuchillo", Dmg: 23, Range: 1.1, CD: 0.45, Multi: 1, Dur: 130, Stam: 5, Knock: 0.2, Noise: 3},
	{ID: "sarten", Name: "Sartén", W: 1.0, Stack: 1, Cat: "weapon", Icon: "pan:#3b3b3f", Dmg: 15, Range: 1.15, CD: 0.7, Multi: 1, Dur: 70, Stam: 7, Knock: 0.5, Noise: 6},
	{ID: "martillo", Name: "Martillo", W: 0.8, Stack: 1, Cat: "weapon", Icon: "hammer:#8a8f96", Dmg: 15, Range: 1.1, CD: 0.6, Multi: 1, Dur: 140, Stam: 6, Knock: 0.4, Noise: 4, Desc: "Imprescindible para construir.", Tag: "martillo"},
	{ID: "porra", Name: "Porra policial", W: 0.8, Stack: 1, Cat: "weapon", Icon: "bat:#22252b", Dmg: 19, Range: 1.25, CD: 0.6, Multi: 1, Dur: 160, Stam: 6, Knock: 0.5, Noise: 4},
	{ID: "bate", Name: "Bate de béisbol", W: 1.2, Stack: 1, Cat: "weapon", Icon: "bat:#b98a4e", Dmg: 24, Range: 1.4, CD: 0.8, Multi: 2, Dur: 95, Stam: 9, Knock: 0.8, Noise: 5},
	{ID: "bate_clavos", Name: "Bate con clavos", W: 1.4, Stack: 1, Cat: "weapon", Icon: "bat:#7a4a2a", Dmg: 35, Range: 1.4, CD: 0.85, Multi: 2, Dur: 75, Stam: 10, Knock: 0.8, Noise: 5},
	{ID: "tubo", Name: "Tubo de metal", W: 1.5, Stack: 1, Cat: "weapon", Icon: "pipe:#9aa3ad", Dmg: 22, Range: 1.35, CD: 0.8, Multi: 1, Dur: 150, Stam: 9, Knock: 0.7, Noise: 5},
	{ID: "llave_inglesa", Name: "Llave inglesa", W: 1.2, Stack: 1, Cat: "weapon", Icon: "wrench:#a8b0b8", Dmg: 20, Range: 1.15, CD: 0.7, Multi: 1, Dur: 170, Stam: 7, Knock: 0.5, Noise: 4},
	{ID: "palanca", Name: "Palanca", W: 1.6, Stack: 1, Cat: "weapon", Icon: "crowbar:#b03030", Dmg: 26, Range: 1.35, CD: 0.9, Multi: 1, Dur: 280, Stam: 9, Knock: 0.7, Noise: 5, Pry: true, Smash: 2, Desc: "Abre puertas con llave en silencio. Casi irrompible."},
	{ID: "pala", Name: "Pala", W: 1.8, Stack: 1, Cat: "weapon", Icon: "shovel:#8b6b47", Dmg: 22, Range: 1.55, CD: 1.0, Multi: 2, Dur: 120, Stam: 11, Knock: 0.9, Noise: 5, Desc: "Permite arar parcelas de cultivo.", Tag: "pala"},
	{ID: "hacha_piedra", Name: "Hacha de piedra", W: 1.3, Stack: 1, Cat: "weapon", Icon: "axe:#8f8f86", Dmg: 24, Range: 1.25, CD: 0.95, Multi: 1, Dur: 50, Stam: 10, Knock: 0.6, Noise: 5, Chop: true, Smash: 1.5, Tag: "hacha"},
	{ID: "hacha", Name: "Hacha", W: 2.0, Stack: 1, Cat: "weapon", Icon: "axe:#c23b32", Dmg: 40, Range: 1.3, CD: 1.0, Multi: 1, Dur: 140, Stam: 12, Knock: 0.7, Noise: 5, Chop: true, Smash: 2.5, Desc: "Tala árboles y destroza zombis.", Tag: "hacha"},
	{ID: "machete", Name: "Machete", W: 1.0, Stack: 1, Cat: "weapon", Icon: "sword:#aeb6bd", Dmg: 36, Range: 1.35, CD: 0.65, Multi: 2, Dur: 160, Stam: 8, Knock: 0.4, Noise: 4},
	{ID: "lanza", Name: "Lanza artesanal", W: 1.0, Stack: 1, Cat: "weapon", Icon: "spear:#9c7a4d", Dmg: 28, Range: 1.95, CD: 0.85, Multi: 1, Dur: 32, Stam: 8, Knock: 0.5, Noise: 3, Desc: "Mucho alcance, poca durabilidad."},
	{ID: "mazo", Name: "Mazo", W: 4.0, Stack: 1, Cat: "weapon", Icon: "hammer:#4f5359", Dmg: 52, Range: 1.45, CD: 1.4, Multi: 2, Dur: 220, Stam: 20, Knock: 1.2, Noise: 8, Smash: 5, Desc: "Lento y pesado. Derriba puertas y muros."},
	{ID: "katana", Name: "Katana", W: 1.1, Stack: 1, Cat: "weapon", Icon: "sword:#e8eef2", Dmg: 56, Range: 1.5, CD: 0.6, Multi: 3, Dur: 220, Stam: 8, Knock: 0.3, Noise: 3, Desc: "Una reliquia de coleccionista. Letal."},
	{ID: "cuchillo_carnicero", Name: "Cuchillo de carnicero", W: 0.6, Stack: 1, Cat: "weapon", Icon: "cleaver:#b9c1c8", Tag: "cuchillo", Dmg: 24, Range: 1.05, CD: 0.5, Multi: 1, Dur: 90, Stam: 5, Knock: 0.3, Noise: 3},
	{ID: "bate_aluminio", Name: "Bate de aluminio", W: 1.0, Stack: 1, Cat: "weapon", Icon: "bat:#c9ccd0", Dmg: 26, Range: 1.4, CD: 0.75, Multi: 2, Dur: 200, Stam: 9, Knock: 0.85, Noise: 5},
	{ID: "hacha_bombero", Name: "Hacha de bombero", W: 2.6, Stack: 1, Cat: "weapon", Icon: "axe:#b02a22", Dmg: 48, Range: 1.4, CD: 1.05, Multi: 2, Dur: 180, Stam: 13, Knock: 0.85, Noise: 5, Chop: true, Smash: 3, Tag: "hacha", Desc: "Pesada y brutal. Tala, revienta puertas y parte zombis por la mitad."},
	{ID: "pico", Name: "Pico", W: 3.0, Stack: 1, Cat: "weapon", Icon: "pick:#5d646b", Dmg: 44, Range: 1.35, CD: 1.15, Multi: 1, Dur: 200, Stam: 14, Knock: 0.95, Noise: 5, Smash: 3},
	{ID: "palo_golf", Name: "Palo de golf", W: 0.8, Stack: 1, Cat: "weapon", Icon: "golf:#c9ccd0", Dmg: 21, Range: 1.5, CD: 0.7, Multi: 2, Dur: 80, Stam: 8, Knock: 0.8, Noise: 4},
	{ID: "palo_hockey", Name: "Palo de hockey", W: 0.9, Stack: 1, Cat: "weapon", Icon: "hockey:#8a6238", Dmg: 18, Range: 1.6, CD: 0.7, Multi: 2, Dur: 90, Stam: 8, Knock: 1.0, Noise: 4},
	{ID: "motosierra", Name: "Motosierra", W: 5.0, Stack: 1, Cat: "weapon", Icon: "chainsaw:#e06a17", Dmg: 15, Range: 1.3, CD: 0.12, Multi: 3, Dur: 300, Stam: 1.2, Knock: 0.25, Noise: 40, Auto: true, Desc: "Mantén pulsado para destrozar todo lo que tengas delante. Muy ruidosa. Se reposta con un bidón de gasolina."},
	// --- Armas de fuego ---
	{ID: "pistola", Name: "Pistola 9mm", W: 0.9, Stack: 1, Cat: "gun", Icon: "pistol:#3a3d42", Dmg: 46, Range: 16, CD: 0.38, Ammo: "mun_9mm", Mag: 15, Spread: 0.07, Pel: 1, Noise: 38},
	{ID: "escopeta", Name: "Escopeta", W: 3.2, Stack: 1, Cat: "gun", Icon: "shotgun:#5a4632", Dmg: 30, Range: 10, CD: 1.0, Ammo: "cartuchos", Mag: 6, Spread: 0.2, Pel: 6, Noise: 52},
	{ID: "rifle_caza", Name: "Rifle de caza", W: 3.5, Stack: 1, Cat: "gun", Icon: "rifle:#6b4a2b", Dmg: 125, Range: 24, CD: 1.3, Ammo: "mun_308", Mag: 5, Spread: 0.02, Pel: 1, Noise: 52},
	{ID: "fusil", Name: "Fusil de asalto", W: 3.4, Stack: 1, Cat: "gun", Icon: "rifle:#2f3a2c", Dmg: 55, Range: 20, CD: 0.13, Ammo: "mun_556", Mag: 30, Spread: 0.075, Pel: 1, Noise: 48, Auto: true},
	{ID: "revolver", Name: "Revólver .357", W: 1.1, Stack: 1, Cat: "gun", Icon: "revolver:#8a9096", Dmg: 72, Range: 17, CD: 0.55, Ammo: "mun_357", Mag: 6, Spread: 0.05, Pel: 1, Noise: 42},
	{ID: "subfusil", Name: "Subfusil", W: 2.4, Stack: 1, Cat: "gun", Icon: "smg:#26282c", Dmg: 30, Range: 14, CD: 0.09, Ammo: "mun_9mm", Mag: 30, Spread: 0.11, Pel: 1, Noise: 40, Auto: true, Desc: "Automático: mantén pulsado. Gasta munición de 9 mm muy rápido."},
	{ID: "escopeta_recortada", Name: "Escopeta recortada", W: 2.2, Stack: 1, Cat: "gun", Icon: "sawnoff:#5a4632", Dmg: 28, Range: 7, CD: 0.6, Ammo: "cartuchos", Mag: 2, Spread: 0.32, Pel: 7, Noise: 55, Desc: "Dos disparos devastadores a corta distancia."},
	{ID: "ballesta", Name: "Ballesta", W: 3.0, Stack: 1, Cat: "gun", Icon: "crossbow:#5e3f22", Dmg: 95, Range: 20, CD: 1.4, Ammo: "virotes", Mag: 1, Spread: 0.02, Pel: 1, Noise: 4, Desc: "Silenciosa. La mayoría de los virotes se pueden recuperar del suelo."},
	{ID: "mun_9mm", Name: "Munición 9mm", W: 0.02, Stack: 60, Cat: "ammo", Icon: "ammo:#c9a227"},
	{ID: "cartuchos", Name: "Cartuchos de escopeta", W: 0.04, Stack: 40, Cat: "ammo", Icon: "ammo:#c0392b"},
	{ID: "mun_308", Name: "Munición .308", W: 0.03, Stack: 40, Cat: "ammo", Icon: "ammo:#b87333"},
	{ID: "mun_556", Name: "Munición 5.56", W: 0.02, Stack: 90, Cat: "ammo", Icon: "ammo:#6f8f3f"},
	{ID: "mun_357", Name: "Munición .357", W: 0.03, Stack: 40, Cat: "ammo", Icon: "ammo:#a0a6ac"},
	{ID: "virotes", Name: "Virotes", W: 0.05, Stack: 30, Cat: "ammo", Icon: "bolt:#8a6a3a", Desc: "Munición de ballesta. Se fabrican con palos y clavos."},
	// --- Arrojadizas ---
	{ID: "molotov", Name: "Cóctel molotov", W: 0.6, Stack: 5, Cat: "throw", Icon: "molotov:#e2711d", Use: "molotov", Desc: "Equípalo y lánzalo: crea un área de fuego."},
	{ID: "granada", Name: "Granada", W: 0.4, Stack: 5, Cat: "throw", Icon: "grenade:#4f5a33", Use: "grenade", Desc: "Equípala, lánzala y aléjate: explota al segundo. Destroza todo alrededor."},
	{ID: "bomba_casera", Name: "Bomba casera", W: 0.8, Stack: 5, Cat: "throw", Icon: "pipebomb:#5d646b", Use: "pipebomb", Desc: "Explosivo improvisado. Cuidado con la onda expansiva."},
	{ID: "bengala", Name: "Bengala", W: 0.2, Stack: 10, Cat: "throw", Icon: "flare:#d8261c", Use: "flare", Desc: "Ilumina la zona y atrae a los zombis durante medio minuto."},
	{ID: "despertador", Name: "Despertador", W: 0.3, Stack: 5, Cat: "throw", Icon: "clock:#d9d9d9", Use: "alarm", Desc: "Equípalo y lánzalo: su alarma atrae a los zombis lejos de ti."},
	// --- Herramientas ---
	{ID: "sierra", Name: "Sierra", W: 0.8, Stack: 1, Cat: "tool", Icon: "saw:#b0b7bd", Desc: "Convierte troncos en tablas.", Tag: "sierra"},
	{ID: "linterna", Name: "Linterna", W: 0.4, Stack: 1, Cat: "tool", Icon: "flash:#e0c341", Dur: 100, Desc: "Pulsa F para encenderla. Gasta pilas."},
	{ID: "pilas", Name: "Pilas", W: 0.1, Stack: 10, Cat: "tool", Icon: "battery:#3aa655", Use: "battery", Desc: "Recarga la linterna."},
	{ID: "encendedor", Name: "Encendedor", W: 0.05, Stack: 1, Cat: "tool", Icon: "lighter:#e04e39", Desc: "Enciende fogatas.", Tag: "fuego"},
	{ID: "olla", Name: "Olla", W: 1.0, Stack: 1, Cat: "tool", Icon: "pot:#7d848c", Desc: "Para hervir agua y cocinar.", Tag: "olla"},
	{ID: "cana_pescar", Name: "Caña de pescar", W: 0.6, Stack: 1, Cat: "tool", Icon: "rod:#8a6a3a", Desc: "Úsala junto al agua (tecla E)."},
	{ID: "bidon_vacio", Name: "Bidón vacío", W: 0.8, Stack: 2, Cat: "tool", Icon: "jerry:#9aa0a6", Desc: "Llénalo en una gasolinera."},
	{ID: "bidon_gasolina", Name: "Bidón de gasolina", W: 4.0, Stack: 2, Cat: "tool", Icon: "jerry:#c0392b", Desc: "Combustible para cócteles molotov."},
	// --- Materiales ---
	{ID: "tabla", Name: "Tabla", W: 0.8, Stack: 20, Cat: "mat", Icon: "plank:#b98a55"},
	{ID: "clavos", Name: "Clavos", W: 0.02, Stack: 100, Cat: "mat", Icon: "nails:#9aa3ad"},
	{ID: "tronco", Name: "Tronco", W: 3.0, Stack: 6, Cat: "mat", Icon: "log:#7a5230"},
	{ID: "palo", Name: "Palo", W: 0.3, Stack: 20, Cat: "mat", Icon: "stick:#8a6a3a"},
	{ID: "piedra", Name: "Piedra", W: 0.6, Stack: 10, Cat: "mat", Icon: "stone:#8d8d8d"},
	{ID: "sabana", Name: "Sábana", W: 0.4, Stack: 5, Cat: "mat", Icon: "cloth:#d8d3c4", Desc: "Rásgala para obtener trapos."},
	{ID: "cinta", Name: "Cinta adhesiva", W: 0.1, Stack: 10, Cat: "mat", Icon: "tape:#8f9499"},
	{ID: "cuerda", Name: "Cuerda", W: 0.3, Stack: 10, Cat: "mat", Icon: "rope:#c2a56b"},
	{ID: "chatarra", Name: "Chatarra", W: 0.7, Stack: 20, Cat: "mat", Icon: "scrap:#7f868c"},
	// --- Protección y mochilas ---
	{ID: "chaqueta_cuero", Name: "Chaqueta de cuero", W: 1.5, Stack: 1, Cat: "wear", Icon: "jacket:#4a3426", Armor: 0.25, Desc: "Reduce el daño y la probabilidad de mordida."},
	{ID: "chaqueta_bombero", Name: "Chaqueta de bombero", W: 2.5, Stack: 1, Cat: "wear", Icon: "jacket:#c9a227", Armor: 0.35},
	{ID: "chaleco_policia", Name: "Chaleco antibalas", W: 2.5, Stack: 1, Cat: "wear", Icon: "vest:#27303d", Armor: 0.42},
	{ID: "chaleco_militar", Name: "Armadura militar", W: 3.5, Stack: 1, Cat: "wear", Icon: "vest:#4f5d33", Armor: 0.58},
	{ID: "mochila_improvisada", Name: "Mochila improvisada", W: 0.4, Stack: 1, Cat: "bag", Icon: "backpack:#a39a86", Cap: 5},
	{ID: "mochila_escolar", Name: "Mochila escolar", W: 0.5, Stack: 1, Cat: "bag", Icon: "backpack:#3f7fbf", Cap: 8},
	{ID: "mochila_grande", Name: "Mochila de senderismo", W: 0.8, Stack: 1, Cat: "bag", Icon: "backpack:#c0562b", Cap: 15},
	{ID: "bolso_militar", Name: "Mochila militar", W: 1.0, Stack: 1, Cat: "bag", Icon: "backpack:#55613a", Cap: 22},
	// --- Semillas ---
	{ID: "semillas_zanahoria", Name: "Semillas de zanahoria", W: 0.02, Stack: 20, Cat: "seed", Icon: "seeds:#e2792a", Crop: "zanahoria"},
	{ID: "semillas_papa", Name: "Semillas de papa", W: 0.02, Stack: 20, Cat: "seed", Icon: "seeds:#b8935a", Crop: "papa"},
	{ID: "semillas_tomate", Name: "Semillas de tomate", W: 0.02, Stack: 20, Cat: "seed", Icon: "seeds:#d93a2b", Crop: "tomate"},
	{ID: "semillas_repollo", Name: "Semillas de repollo", W: 0.02, Stack: 20, Cat: "seed", Icon: "seeds:#8fbf5a", Crop: "repollo"},
	// --- Libros ---
	{ID: "libro_lucha", Name: "Manual de defensa personal", W: 0.4, Stack: 1, Cat: "book", Icon: "book:#a83232", Skill: "lucha", Desc: "Léelo para ganar experiencia en Lucha."},
	{ID: "libro_punteria", Name: "Manual de tiro", W: 0.4, Stack: 1, Cat: "book", Icon: "book:#32508a", Skill: "punteria", Desc: "Léelo para ganar experiencia en Puntería."},
	{ID: "libro_carpinteria", Name: "Manual de carpintería", W: 0.4, Stack: 1, Cat: "book", Icon: "book:#8a6a32", Skill: "carpinteria", Desc: "Léelo para ganar experiencia en Carpintería."},
	{ID: "libro_supervivencia", Name: "Guía de supervivencia", W: 0.4, Stack: 1, Cat: "book", Icon: "book:#3f8a45", Skill: "supervivencia", Desc: "Léelo para ganar experiencia en Supervivencia."},
	// --- Colocables ---
	{ID: "saco_dormir", Name: "Saco de dormir", W: 1.2, Stack: 1, Cat: "place", Icon: "sleepbag:#3f8a6a", Desc: "Colócalo desde el menú de fabricación para dormir en cualquier parte."},
}

var items = map[string]*ItemDef{}

func init() {
	for i := range itemList {
		items[itemList[i].ID] = &itemList[i]
	}
}

// Armas "naturales".
var fistDef = ItemDef{ID: "", Name: "Puños", Dmg: 6, Range: 1.0, CD: 0.5, Multi: 1, Stam: 5, Knock: 1.1, Noise: 2}

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------

type Ing struct {
	Item string `json:"i,omitempty"`
	Tag  string `json:"g,omitempty"`
	N    int    `json:"n"`
}

type Recipe struct {
	ID    string   `json:"id"`
	Name  string   `json:"n"`
	Cat   string   `json:"c"`
	In    []Ing    `json:"in"`
	Tools []string `json:"tl,omitempty"` // etiquetas o ids de herramientas (no se consumen)
	Out   string   `json:"out,omitempty"`
	OutN  int      `json:"on,omitempty"`
	Back  string   `json:"bk,omitempty"`  // ítem devuelto (p. ej. bidón vacío)
	Build int      `json:"b,omitempty"`   // objeto que se construye
	On    string   `json:"onx,omitempty"` // "door" => se aplica sobre puerta/ventana, "ground" => sobre pasto/tierra
	Near  string   `json:"near,omitempty"`
	Skill string   `json:"sk,omitempty"`
	Lvl   int      `json:"lv,omitempty"`
	XP    float64  `json:"-"`
	XPSk  string   `json:"-"`
	Desc  string   `json:"d,omitempty"`
}

var recipes = []Recipe{
	// Supervivencia
	{ID: "trapos", Name: "Rasgar sábana", Cat: "Supervivencia", In: []Ing{{Item: "sabana", N: 1}}, Out: "trapo", OutN: 4},
	{ID: "cuerda", Name: "Trenzar cuerda", Cat: "Supervivencia", In: []Ing{{Item: "trapo", N: 3}}, Out: "cuerda", OutN: 1},
	{ID: "mochila_improvisada", Name: "Mochila improvisada", Cat: "Supervivencia", In: []Ing{{Item: "sabana", N: 1}, {Item: "cuerda", N: 1}}, Out: "mochila_improvisada", OutN: 1, XP: 10, XPSk: "supervivencia"},
	{ID: "saco_dormir", Name: "Saco de dormir", Cat: "Supervivencia", In: []Ing{{Item: "sabana", N: 2}, {Item: "trapo", N: 4}}, Out: "saco_dormir", OutN: 1, XP: 10, XPSk: "supervivencia"},
	{ID: "cana_pescar", Name: "Caña de pescar", Cat: "Supervivencia", In: []Ing{{Item: "palo", N: 1}, {Item: "cuerda", N: 1}, {Item: "clavos", N: 1}}, Out: "cana_pescar", OutN: 1, XP: 10, XPSk: "supervivencia"},
	{ID: "palos", Name: "Partir tronco en palos", Cat: "Supervivencia", In: []Ing{{Item: "tronco", N: 1}}, Tools: []string{"hacha"}, Out: "palo", OutN: 4},
	// Medicina
	{ID: "venda", Name: "Vendas esterilizadas", Cat: "Medicina", In: []Ing{{Item: "trapo", N: 2}, {Item: "desinfectante", N: 1}}, Out: "venda", OutN: 3},
	{ID: "desinfectante", Name: "Desinfectante casero", Cat: "Medicina", In: []Ing{{Item: "whisky", N: 1}}, Out: "desinfectante", OutN: 2},
	// Armas
	{ID: "lanza", Name: "Lanza artesanal", Cat: "Armas", In: []Ing{{Item: "palo", N: 1}, {Item: "cinta", N: 1}, {Item: "cuchillo", N: 1}}, Out: "lanza", OutN: 1, XP: 8, XPSk: "carpinteria", Desc: "Ata un cuchillo a un palo."},
	{ID: "lanza2", Name: "Lanza afilada", Cat: "Armas", In: []Ing{{Item: "palo", N: 2}}, Tools: []string{"cuchillo"}, Out: "lanza", OutN: 1, XP: 8, XPSk: "carpinteria", Desc: "Afila la punta de un palo."},
	{ID: "hacha_piedra", Name: "Hacha de piedra", Cat: "Armas", In: []Ing{{Item: "palo", N: 1}, {Item: "piedra", N: 2}, {Item: "cuerda", N: 1}}, Out: "hacha_piedra", OutN: 1, XP: 10, XPSk: "supervivencia"},
	{ID: "bate_clavos", Name: "Bate con clavos", Cat: "Armas", In: []Ing{{Item: "bate", N: 1}, {Item: "clavos", N: 6}}, Tools: []string{"martillo"}, Out: "bate_clavos", OutN: 1, XP: 10, XPSk: "carpinteria"},
	{ID: "virotes", Name: "Virotes", Cat: "Armas", In: []Ing{{Item: "palo", N: 2}, {Item: "clavos", N: 2}}, Tools: []string{"cuchillo"}, Out: "virotes", OutN: 3, XP: 4, XPSk: "carpinteria", Desc: "Munición para la ballesta."},
	{ID: "bomba_casera", Name: "Bomba casera", Cat: "Armas", In: []Ing{{Item: "tubo", N: 1}, {Item: "cinta", N: 1}, {Item: "clavos", N: 6}, {Item: "mun_9mm", N: 10}}, Out: "bomba_casera", OutN: 1, Skill: "carpinteria", Lvl: 1, XP: 10, XPSk: "carpinteria", Desc: "Pólvora de 10 balas de 9 mm, clavos y un tubo."},
	{ID: "repostar", Name: "Repostar motosierra", Cat: "Armas", In: []Ing{{Item: "bidon_gasolina", N: 1}}, Tools: []string{"motosierra"}, Out: "motosierra", OutN: 1, Desc: "Llena el depósito con un bidón de gasolina."},
	{ID: "molotov", Name: "Cóctel molotov", Cat: "Armas", In: []Ing{{Item: "botella_vacia", N: 1}, {Item: "trapo", N: 1}, {Item: "whisky", N: 1}}, Tools: []string{"fuego"}, Out: "molotov", OutN: 1},
	{ID: "molotov3", Name: "Cócteles molotov x3", Cat: "Armas", In: []Ing{{Item: "botella_vacia", N: 3}, {Item: "trapo", N: 3}, {Item: "bidon_gasolina", N: 1}}, Tools: []string{"fuego"}, Out: "molotov", OutN: 3, Back: "bidon_vacio"},
	// Cocina
	{ID: "carne_asada", Name: "Asar carne", Cat: "Cocina", In: []Ing{{Item: "carne_cruda", N: 1}}, Out: "carne_asada", OutN: 1, Near: "fire", XP: 8, XPSk: "supervivencia"},
	{ID: "pescado_asado", Name: "Asar pescado", Cat: "Cocina", In: []Ing{{Item: "pescado_crudo", N: 1}}, Out: "pescado_asado", OutN: 1, Near: "fire", XP: 8, XPSk: "supervivencia"},
	{ID: "papa_asada", Name: "Asar papa", Cat: "Cocina", In: []Ing{{Item: "papa", N: 1}}, Out: "papa_asada", OutN: 1, Near: "fire", XP: 4, XPSk: "supervivencia"},
	{ID: "hervir", Name: "Hervir agua", Cat: "Cocina", In: []Ing{{Item: "botella_sucia", N: 1}}, Tools: []string{"olla"}, Out: "botella_agua", OutN: 1, Near: "fire", XP: 2, XPSk: "supervivencia"},
	{ID: "arroz_cocido", Name: "Cocer arroz", Cat: "Cocina", In: []Ing{{Item: "arroz", N: 1}, {Item: "botella_agua", N: 1}}, Tools: []string{"olla"}, Out: "arroz_cocido", OutN: 2, Back: "botella_vacia", Near: "fire", XP: 8, XPSk: "supervivencia"},
	{ID: "estofado", Name: "Estofado", Cat: "Cocina", In: []Ing{{Tag: "verdura", N: 2}, {Tag: "carne", N: 1}, {Item: "botella_agua", N: 1}}, Tools: []string{"olla"}, Out: "estofado", OutN: 2, Back: "botella_vacia", Near: "fire", XP: 15, XPSk: "supervivencia", Desc: "2 verduras + carne o atún + agua."},
	// Construcción
	{ID: "tablas", Name: "Serrar tablas", Cat: "Construcción", In: []Ing{{Item: "tronco", N: 1}}, Tools: []string{"sierra"}, Out: "tabla", OutN: 3, XP: 5, XPSk: "carpinteria"},
	{ID: "tablas2", Name: "Tablas toscas", Cat: "Construcción", In: []Ing{{Item: "tronco", N: 1}}, Tools: []string{"hacha"}, Out: "tabla", OutN: 1, XP: 3, XPSk: "carpinteria"},
	{ID: "barricada", Name: "Barricada", Cat: "Construcción", In: []Ing{{Item: "tabla", N: 2}, {Item: "clavos", N: 4}}, Tools: []string{"martillo"}, Build: -1, On: "door", XP: 12, XPSk: "carpinteria", Desc: "Refuerza una puerta o ventana."},
	{ID: "fogata", Name: "Fogata", Cat: "Construcción", In: []Ing{{Item: "tronco", N: 1}, {Item: "palo", N: 2}}, Build: O_FIRE_OFF, XP: 6, XPSk: "supervivencia", Desc: "Para cocinar y dar luz. Enciéndela con un encendedor."},
	{ID: "cofre", Name: "Cofre", Cat: "Construcción", In: []Ing{{Item: "tabla", N: 4}, {Item: "clavos", N: 4}}, Tools: []string{"martillo"}, Build: O_CHEST, XP: 15, XPSk: "carpinteria", Desc: "Almacena 80 kg."},
	{ID: "muro", Name: "Muro de tablas", Cat: "Construcción", In: []Ing{{Item: "tabla", N: 3}, {Item: "clavos", N: 4}}, Tools: []string{"martillo"}, Build: O_WALL_LOG, Skill: "carpinteria", Lvl: 1, XP: 15, XPSk: "carpinteria"},
	{ID: "puerta", Name: "Puerta", Cat: "Construcción", In: []Ing{{Item: "tabla", N: 4}, {Item: "clavos", N: 6}}, Tools: []string{"martillo"}, Build: O_DOOR, Skill: "carpinteria", Lvl: 2, XP: 20, XPSk: "carpinteria"},
	{ID: "colector", Name: "Colector de lluvia", Cat: "Construcción", In: []Ing{{Item: "tabla", N: 3}, {Item: "clavos", N: 4}, {Item: "chatarra", N: 2}}, Tools: []string{"martillo"}, Build: O_COLLECTOR, Skill: "carpinteria", Lvl: 1, XP: 20, XPSk: "carpinteria", Desc: "Acumula agua potable cuando llueve. Solo al aire libre."},
	{ID: "puas", Name: "Trampa de púas", Cat: "Construcción", In: []Ing{{Item: "palo", N: 4}, {Item: "clavos", N: 4}}, Build: O_SPIKES, XP: 10, XPSk: "carpinteria", Desc: "Hiere y frena a los zombis que la pisan."},
	{ID: "parcela", Name: "Parcela de cultivo", Cat: "Construcción", In: []Ing{}, Tools: []string{"pala"}, Build: O_SOIL, On: "ground", XP: 5, XPSk: "supervivencia", Desc: "Ara la tierra para sembrar semillas."},
	{ID: "poner_saco", Name: "Colocar saco de dormir", Cat: "Construcción", In: []Ing{{Item: "saco_dormir", N: 1}}, Build: O_SLEEPBAG},
}

var recipeByID = map[string]*Recipe{}

func init() {
	for i := range recipes {
		recipeByID[recipes[i].ID] = &recipes[i]
	}
}

// Devolución al desmontar una estructura.
var dismantle = map[int][]Ing{
	O_WALL_LOG:    {{Item: "tabla", N: 2}, {Item: "clavos", N: 2}},
	O_CHEST:       {{Item: "tabla", N: 3}, {Item: "clavos", N: 2}},
	O_COLLECTOR:   {{Item: "tabla", N: 2}, {Item: "chatarra", N: 2}},
	O_SPIKES:      {{Item: "palo", N: 2}, {Item: "clavos", N: 2}},
	O_SLEEPBAG:    {{Item: "saco_dormir", N: 1}},
	O_DOOR_BARR:   {{Item: "tabla", N: 1}, {Item: "clavos", N: 2}},
	O_WINDOW_BARR: {{Item: "tabla", N: 1}, {Item: "clavos", N: 2}},
}

// ---------------------------------------------------------------------------
// Habilidades
// ---------------------------------------------------------------------------

var skillNames = map[string]string{"lucha": "Lucha", "punteria": "Puntería", "carpinteria": "Carpintería", "supervivencia": "Supervivencia"}
var skillXP = []float64{0, 100, 250, 500, 900, 1500}

func skillLevel(xp float64) int {
	l := 0
	for i, t := range skillXP {
		if xp >= t {
			l = i
		}
	}
	return l
}

// ---------------------------------------------------------------------------
// Tablas de botín
// ---------------------------------------------------------------------------

type LootE struct {
	Item string
	Wt   float64
	Min  int
	Max  int
}
type LootTable struct {
	Min, Max int // número de tiradas
	Empty    float64
	E        []LootE
}

var lootTables = map[string]*LootTable{
	"empty": {0, 0, 1, nil},
	"fridge": {1, 4, 0.1, []LootE{{"botella_agua", 10, 1, 2}, {"refresco", 8, 1, 2}, {"cerveza", 6, 1, 3}, {"carne_cruda", 6, 1, 2},
		{"queso", 6, 1, 1}, {"manzana", 7, 1, 3}, {"tomate", 4, 1, 2}, {"zanahoria", 4, 1, 3}, {"pescado_crudo", 2, 1, 1}, {"pan", 4, 1, 1}, {"bebida_energetica", 2, 1, 1}}},
	"cupboard": {1, 4, 0.12, []LootE{{"lata_frijoles", 10, 1, 2}, {"lata_atun", 9, 1, 2}, {"lata_sopa", 9, 1, 2}, {"lata_fruta", 6, 1, 1},
		{"cereal", 6, 1, 1}, {"arroz", 6, 1, 1}, {"galletas", 7, 1, 2}, {"papas_fritas", 6, 1, 2}, {"chocolate", 5, 1, 2}, {"olla", 4, 1, 1}, {"whisky", 2, 1, 1}, {"pan", 3, 1, 1}}},
	"counter": {1, 3, 0.15, []LootE{{"cuchillo", 9, 1, 1}, {"sarten", 6, 1, 1}, {"olla", 5, 1, 1}, {"encendedor", 6, 1, 1}, {"trapo", 8, 1, 3},
		{"botella_vacia", 7, 1, 2}, {"cinta", 4, 1, 1}, {"pilas", 4, 1, 2}, {"despertador", 2, 1, 1}, {"cuerda", 2, 1, 1}, {"cuchillo_carnicero", 2.5, 1, 1}}},
	"wardrobe": {1, 3, 0.15, []LootE{{"sabana", 12, 1, 2}, {"trapo", 6, 1, 3}, {"mochila_escolar", 4, 1, 1}, {"chaqueta_cuero", 3, 1, 1},
		{"bate", 3, 1, 1}, {"saco_dormir", 1.5, 1, 1}, {"mochila_grande", 1, 1, 1}, {"cuerda", 2, 1, 1}, {"katana", 0.15, 1, 1}, {"bate_aluminio", 1.5, 1, 1}, {"palo_golf", 1.5, 1, 1}, {"palo_hockey", 0.8, 1, 1}}},
	"dresser": {1, 3, 0.2, []LootE{{"pilas", 7, 1, 2}, {"linterna", 5, 1, 1}, {"analgesicos", 5, 1, 2}, {"encendedor", 5, 1, 1}, {"despertador", 6, 1, 1},
		{"chocolate", 4, 1, 1}, {"vitaminas", 3, 1, 1}, {"mun_9mm", 1.5, 4, 12}, {"pistola", 0.6, 1, 1}, {"cinta", 3, 1, 1}, {"venda", 3, 1, 2},
		{"libro_supervivencia", 1, 1, 1}, {"sabana", 4, 1, 1}, {"revolver", 0.45, 1, 1}, {"mun_357", 0.9, 3, 8}, {"bengala", 0.8, 1, 1}}},
	"bookshelf": {0, 2, 0.3, []LootE{{"libro_lucha", 3, 1, 1}, {"libro_punteria", 2.5, 1, 1}, {"libro_carpinteria", 3.5, 1, 1}, {"libro_supervivencia", 3.5, 1, 1},
		{"pilas", 2, 1, 1}, {"cinta", 2, 1, 1}, {"despertador", 2, 1, 1}}},
	"medcab": {1, 3, 0.1, []LootE{{"venda", 12, 1, 3}, {"desinfectante", 8, 1, 1}, {"analgesicos", 8, 1, 2}, {"antibioticos", 3, 1, 1}, {"vitaminas", 5, 1, 1}, {"botiquin", 1, 1, 1}}},
	"desk": {0, 2, 0.3, []LootE{{"pilas", 6, 1, 2}, {"cinta", 6, 1, 1}, {"linterna", 3, 1, 1}, {"encendedor", 3, 1, 1}, {"chocolate", 4, 1, 1}, {"analgesicos", 3, 1, 1},
		{"galletas", 3, 1, 1}, {"libro_carpinteria", 0.8, 1, 1}, {"refresco", 3, 1, 1}}},
	"locker": {0, 2, 0.3, []LootE{{"mochila_escolar", 6, 1, 1}, {"bate", 3, 1, 1}, {"papas_fritas", 5, 1, 1}, {"refresco", 5, 1, 1}, {"trapo", 4, 1, 2}, {"galletas", 4, 1, 1},
		{"libro_lucha", 1, 1, 1}, {"cinta", 3, 1, 1}, {"botella_agua", 4, 1, 1}}},
	"shelf": {1, 3, 0.25, []LootE{{"lata_frijoles", 5, 1, 2}, {"galletas", 5, 1, 2}, {"botella_agua", 5, 1, 2}, {"pilas", 3, 1, 2}, {"cinta", 3, 1, 1}, {"trapo", 3, 1, 2}}},
	"crate": {1, 3, 0.2, []LootE{{"tabla", 8, 1, 4}, {"clavos", 8, 5, 20}, {"chatarra", 8, 1, 3}, {"cuerda", 5, 1, 2}, {"trapo", 5, 1, 4}, {"lata_frijoles", 4, 1, 4},
		{"botella_vacia", 4, 1, 3}, {"cinta", 4, 1, 2}, {"lata_sopa", 3, 1, 3}}},
	"cardbox": {1, 3, 0.2, []LootE{{"lata_frijoles", 6, 1, 3}, {"lata_atun", 6, 1, 3}, {"cereal", 5, 1, 2}, {"galletas", 5, 1, 3}, {"botella_agua", 6, 1, 3},
		{"trapo", 4, 1, 3}, {"pilas", 3, 1, 3}, {"arroz", 4, 1, 2}, {"refresco", 4, 1, 3}}},
	"trash":    {0, 2, 0.35, []LootE{{"botella_vacia", 10, 1, 2}, {"trapo", 8, 1, 2}, {"chatarra", 6, 1, 2}, {"cinta", 2, 1, 1}, {"palo", 3, 1, 1}}},
	"vending":  {2, 5, 0.1, []LootE{{"papas_fritas", 10, 1, 3}, {"chocolate", 10, 1, 3}, {"refresco", 10, 1, 3}, {"galletas", 8, 1, 2}, {"bebida_energetica", 5, 1, 2}, {"botella_agua", 6, 1, 2}}},
	"register": {0, 2, 0.3, []LootE{{"cinta", 5, 1, 1}, {"pilas", 5, 1, 2}, {"encendedor", 5, 1, 1}, {"chocolate", 5, 1, 2}, {"pistola", 0.8, 1, 1}, {"mun_9mm", 1.5, 5, 12}, {"bate", 2, 1, 1}}},
	"freezer":  {1, 4, 0.15, []LootE{{"carne_cruda", 10, 1, 3}, {"pescado_crudo", 6, 1, 2}, {"queso", 4, 1, 2}, {"pan", 4, 1, 2}}},
	"medshelf": {1, 4, 0.12, []LootE{{"venda", 12, 1, 4}, {"desinfectante", 9, 1, 2}, {"analgesicos", 8, 1, 3}, {"antibioticos", 6, 1, 2}, {"vitaminas", 6, 1, 2},
		{"botiquin", 3, 1, 1}, {"antiviral", 0.5, 1, 1}}},
	"toolbox": {1, 4, 0.1, []LootE{{"martillo", 8, 1, 1}, {"sierra", 6, 1, 1}, {"clavos", 12, 8, 30}, {"cinta", 8, 1, 2}, {"llave_inglesa", 6, 1, 1}, {"palanca", 4, 1, 1},
		{"tubo", 5, 1, 1}, {"chatarra", 8, 1, 3}, {"linterna", 4, 1, 1}, {"pilas", 5, 1, 3}, {"cuerda", 4, 1, 2}, {"bidon_vacio", 3, 1, 1}}},
	"barrel": {0, 2, 0.4, []LootE{{"chatarra", 8, 1, 3}, {"bidon_gasolina", 3, 1, 1}, {"trapo", 5, 1, 3}, {"botella_sucia", 5, 1, 3}, {"tubo", 2, 1, 1}}},
	"car": {0, 3, 0.3, []LootE{{"llave_inglesa", 5, 1, 1}, {"botella_agua", 6, 1, 2}, {"trapo", 6, 1, 2}, {"bidon_gasolina", 3, 1, 1}, {"bidon_vacio", 3, 1, 1},
		{"linterna", 4, 1, 1}, {"mochila_escolar", 2, 1, 1}, {"papas_fritas", 4, 1, 2}, {"cinta", 4, 1, 1}, {"botiquin", 1.5, 1, 1}, {"palanca", 2, 1, 1}, {"cuerda", 3, 1, 1}, {"refresco", 4, 1, 2}, {"bengala", 2, 1, 2}, {"palo_golf", 0.8, 1, 1}, {"escopeta_recortada", 0.35, 1, 1}, {"revolver", 0.25, 1, 1}}},
	"tent": {1, 3, 0.1, []LootE{{"saco_dormir", 6, 1, 1}, {"mochila_grande", 5, 1, 1}, {"lata_frijoles", 8, 1, 3}, {"linterna", 5, 1, 1}, {"encendedor", 6, 1, 1},
		{"botella_agua", 8, 1, 2}, {"cuchillo_caza", 3, 1, 1}, {"cuerda", 5, 1, 2}, {"olla", 4, 1, 1}, {"cana_pescar", 3, 1, 1}, {"libro_supervivencia", 2, 1, 1}, {"ballesta", 0.8, 1, 1}, {"virotes", 1.5, 3, 6}, {"bengala", 2, 1, 2}}},
	"milcrate": {2, 4, 0.05, []LootE{{"mun_556", 10, 15, 40}, {"mun_9mm", 9, 10, 30}, {"racion_militar", 10, 1, 3}, {"fusil", 2.5, 1, 1}, {"pistola", 4, 1, 1},
		{"botiquin", 5, 1, 2}, {"chaleco_militar", 2, 1, 1}, {"bolso_militar", 2.5, 1, 1}, {"machete", 3, 1, 1}, {"antiviral", 0.8, 1, 1}, {"cartuchos", 4, 6, 14}, {"linterna", 3, 1, 1}, {"pilas", 4, 2, 4}, {"subfusil", 1.5, 1, 1}, {"granada", 3, 1, 2}, {"bengala", 3, 1, 3}}},
	"gunlocker": {2, 4, 0, []LootE{{"pistola", 8, 1, 1}, {"escopeta", 5, 1, 1}, {"mun_9mm", 12, 10, 30}, {"cartuchos", 9, 6, 16}, {"chaleco_policia", 5, 1, 1}, {"porra", 4, 1, 1}, {"rifle_caza", 1.5, 1, 1}, {"mun_308", 3, 5, 10}, {"subfusil", 2, 1, 1}, {"revolver", 3, 1, 1}, {"mun_357", 4, 6, 14}}},
	// --- Tablas por tipo de edificio ---
	"super_shelf": {2, 5, 0.12, []LootE{{"lata_frijoles", 10, 1, 4}, {"lata_atun", 9, 1, 4}, {"lata_sopa", 9, 1, 4}, {"lata_fruta", 7, 1, 3}, {"cereal", 8, 1, 3},
		{"arroz", 7, 1, 3}, {"galletas", 8, 1, 3}, {"papas_fritas", 8, 1, 4}, {"chocolate", 7, 1, 4}, {"botella_agua", 10, 1, 4}, {"refresco", 8, 1, 4}, {"bebida_energetica", 4, 1, 2},
		{"cerveza", 5, 1, 4}, {"whisky", 2.5, 1, 1}, {"pilas", 3, 1, 3}, {"encendedor", 2, 1, 1}, {"pan", 3, 1, 2}, {"manzana", 4, 1, 4}}},
	"tool_shelf": {2, 4, 0.1, []LootE{{"martillo", 8, 1, 1}, {"sierra", 7, 1, 1}, {"clavos", 14, 10, 40}, {"hacha", 3.5, 1, 1}, {"pala", 5, 1, 1}, {"palanca", 4.5, 1, 1},
		{"cinta", 8, 1, 3}, {"cuerda", 8, 1, 3}, {"linterna", 5, 1, 1}, {"pilas", 7, 1, 4}, {"tabla", 8, 2, 6}, {"tubo", 4, 1, 1}, {"bidon_vacio", 4, 1, 1},
		{"semillas_zanahoria", 3, 2, 5}, {"semillas_papa", 3, 2, 5}, {"semillas_tomate", 3, 2, 5}, {"semillas_repollo", 3, 2, 5}, {"mazo", 1.2, 1, 1}, {"libro_carpinteria", 2, 1, 1}, {"encendedor", 3, 1, 1}, {"olla", 2, 1, 1}, {"pico", 2, 1, 1}, {"motosierra", 0.6, 1, 1}, {"bengala", 1, 1, 2}}},
	"pharma_shelf": {2, 4, 0.1, []LootE{{"venda", 12, 1, 4}, {"desinfectante", 10, 1, 2}, {"analgesicos", 10, 1, 3}, {"antibioticos", 6, 1, 2}, {"vitaminas", 8, 1, 2},
		{"botiquin", 3, 1, 1}, {"antiviral", 0.35, 1, 1}, {"botella_agua", 3, 1, 2}}},
	"hunt_shelf": {1, 3, 0.1, []LootE{{"rifle_caza", 3, 1, 1}, {"mun_308", 9, 5, 15}, {"escopeta", 2.5, 1, 1}, {"cartuchos", 8, 6, 14}, {"cuchillo_caza", 6, 1, 1},
		{"cana_pescar", 6, 1, 1}, {"saco_dormir", 4, 1, 1}, {"mochila_grande", 4, 1, 1}, {"cuerda", 5, 1, 2}, {"linterna", 4, 1, 1}, {"encendedor", 4, 1, 1}, {"machete", 2, 1, 1},
		{"libro_punteria", 2.5, 1, 1}, {"libro_supervivencia", 2.5, 1, 1}, {"chaqueta_cuero", 3, 1, 1}, {"mun_9mm", 4, 8, 20}, {"ballesta", 2.5, 1, 1}, {"virotes", 5, 4, 10}, {"revolver", 1.5, 1, 1}, {"mun_357", 3, 5, 12}}},
	"police_locker": {1, 3, 0.15, []LootE{{"porra", 8, 1, 1}, {"chaleco_policia", 4, 1, 1}, {"mun_9mm", 9, 6, 20}, {"pistola", 3, 1, 1}, {"linterna", 6, 1, 1}, {"pilas", 5, 1, 2},
		{"botiquin", 2, 1, 1}, {"libro_punteria", 1.5, 1, 1}, {"galletas", 3, 1, 1}, {"revolver", 1, 1, 1}, {"mun_357", 2, 4, 10}, {"bengala", 2, 1, 2}}},
	"fire_locker": {1, 3, 0.1, []LootE{{"hacha", 8, 1, 1}, {"chaqueta_bombero", 6, 1, 1}, {"palanca", 5, 1, 1}, {"botiquin", 5, 1, 1}, {"linterna", 6, 1, 1}, {"cuerda", 6, 1, 2},
		{"pilas", 4, 1, 2}, {"mazo", 2, 1, 1}, {"botella_agua", 4, 1, 2}, {"hacha_bombero", 8, 1, 1}}},
	"school_locker": {0, 2, 0.3, []LootE{{"mochila_escolar", 9, 1, 1}, {"bate", 4, 1, 1}, {"papas_fritas", 6, 1, 1}, {"chocolate", 6, 1, 2}, {"refresco", 5, 1, 1},
		{"galletas", 5, 1, 1}, {"libro_lucha", 1.5, 1, 1}, {"libro_supervivencia", 1.5, 1, 1}, {"cinta", 4, 1, 1}, {"bate_aluminio", 2, 1, 1}, {"palo_hockey", 1.5, 1, 1}}},
	"rest_cupboard": {2, 4, 0.1, []LootE{{"lata_frijoles", 8, 1, 3}, {"lata_sopa", 8, 1, 3}, {"arroz", 8, 1, 3}, {"olla", 6, 1, 1}, {"sarten", 6, 1, 1}, {"cuchillo", 8, 1, 1},
		{"pan", 5, 1, 2}, {"whisky", 4, 1, 1}, {"cerveza", 6, 1, 4}, {"lata_atun", 6, 1, 3}, {"cuchillo_carnicero", 4, 1, 1}}},
	"bar_shelf": {1, 4, 0.1, []LootE{{"cerveza", 12, 1, 5}, {"whisky", 9, 1, 2}, {"papas_fritas", 6, 1, 3}, {"refresco", 6, 1, 3}, {"botella_vacia", 6, 1, 3}, {"encendedor", 3, 1, 1}, {"bate", 2, 1, 1}}},
	"warehouse_crate": {2, 4, 0.1, []LootE{{"tabla", 10, 2, 8}, {"clavos", 10, 10, 40}, {"chatarra", 8, 2, 5}, {"cuerda", 6, 1, 3}, {"lata_frijoles", 6, 2, 6}, {"lata_sopa", 5, 2, 6},
		{"botella_agua", 6, 2, 6}, {"trapo", 5, 2, 6}, {"cinta", 5, 1, 3}, {"pilas", 4, 2, 5}, {"bidon_gasolina", 2, 1, 1}, {"arroz", 4, 1, 4}, {"sabana", 4, 1, 3}, {"racion_militar", 1.5, 1, 2}, {"motosierra", 0.4, 1, 1}, {"escopeta_recortada", 0.3, 1, 1}, {"bengala", 1.5, 1, 2}}},
	"garage_toolbox": {2, 4, 0.05, []LootE{{"llave_inglesa", 9, 1, 1}, {"palanca", 6, 1, 1}, {"martillo", 6, 1, 1}, {"tubo", 7, 1, 1}, {"chatarra", 10, 1, 4}, {"cinta", 8, 1, 2},
		{"bidon_gasolina", 5, 1, 1}, {"bidon_vacio", 5, 1, 1}, {"pilas", 6, 1, 3}, {"clavos", 6, 5, 20}, {"linterna", 4, 1, 1}, {"sierra", 3, 1, 1}, {"pico", 1, 1, 1}, {"motosierra", 0.5, 1, 1}, {"escopeta_recortada", 0.4, 1, 1}}},
	"barn_crate": {2, 4, 0.1, []LootE{{"semillas_zanahoria", 7, 3, 6}, {"semillas_papa", 7, 3, 6}, {"semillas_tomate", 7, 3, 6}, {"semillas_repollo", 7, 3, 6}, {"pala", 6, 1, 1},
		{"hacha", 4, 1, 1}, {"cuerda", 6, 1, 3}, {"clavos", 7, 8, 25}, {"tabla", 7, 2, 6}, {"arroz", 4, 1, 3}, {"bidon_gasolina", 2, 1, 1}, {"sierra", 3, 1, 1}, {"martillo", 4, 1, 1}, {"pico", 2, 1, 1}, {"motosierra", 0.9, 1, 1}}},
	"cabin_crate": {2, 4, 0, []LootE{{"rifle_caza", 4, 1, 1}, {"mun_308", 9, 5, 12}, {"lata_frijoles", 8, 1, 4}, {"cuchillo_caza", 5, 1, 1}, {"cana_pescar", 5, 1, 1},
		{"saco_dormir", 4, 1, 1}, {"encendedor", 5, 1, 1}, {"hacha", 4, 1, 1}, {"cuerda", 5, 1, 2}, {"olla", 4, 1, 1}, {"whisky", 3, 1, 1}, {"libro_supervivencia", 2, 1, 1}, {"ballesta", 2, 1, 1}, {"virotes", 3, 4, 8}, {"escopeta_recortada", 1, 1, 1}}},
	"police_car": {1, 3, 0.1, []LootE{{"mun_9mm", 10, 8, 20}, {"escopeta", 2.5, 1, 1}, {"cartuchos", 6, 4, 10}, {"chaleco_policia", 3, 1, 1}, {"porra", 5, 1, 1}, {"botiquin", 3, 1, 1}, {"linterna", 4, 1, 1}, {"subfusil", 0.8, 1, 1}, {"bengala", 3, 1, 3}}},
	"ambulance":  {2, 4, 0.05, []LootE{{"botiquin", 8, 1, 2}, {"venda", 10, 2, 5}, {"desinfectante", 8, 1, 2}, {"antibioticos", 6, 1, 2}, {"analgesicos", 6, 1, 3}, {"antiviral", 1.2, 1, 1}}},
	"gas_shelf": {1, 4, 0.12, []LootE{{"papas_fritas", 9, 1, 3}, {"chocolate", 8, 1, 3}, {"refresco", 9, 1, 3}, {"bebida_energetica", 6, 1, 2}, {"botella_agua", 8, 1, 3}, {"encendedor", 5, 1, 1},
		{"bidon_vacio", 5, 1, 1}, {"cinta", 4, 1, 1}, {"pilas", 5, 1, 3}, {"galletas", 6, 1, 2}, {"cerveza", 5, 1, 3}, {"bengala", 1.5, 1, 2}}},
	// Botín al matar zombis
	"z_normal":  {1, 1, 0.86, []LootE{{"trapo", 10, 1, 2}, {"encendedor", 3, 1, 1}, {"chocolate", 3, 1, 1}, {"pilas", 3, 1, 1}, {"venda", 3, 1, 1}, {"analgesicos", 2, 1, 1}, {"cinta", 2, 1, 1}, {"papas_fritas", 2, 1, 1}}},
	"z_police":  {1, 2, 0.35, []LootE{{"mun_9mm", 12, 3, 10}, {"porra", 4, 1, 1}, {"pistola", 1.5, 1, 1}, {"chaleco_policia", 1, 1, 1}, {"linterna", 2, 1, 1}, {"mun_357", 2, 2, 6}}},
	"z_soldier": {1, 2, 0.3, []LootE{{"mun_556", 12, 5, 15}, {"mun_9mm", 6, 4, 10}, {"racion_militar", 5, 1, 1}, {"venda", 4, 1, 2}, {"machete", 1, 1, 1}, {"chaleco_militar", 0.6, 1, 1}, {"botiquin", 1.5, 1, 1}, {"granada", 0.5, 1, 1}}},
}

// ---------------------------------------------------------------------------
// Tipos de edificio
// ---------------------------------------------------------------------------

type BType struct {
	Key    string
	Name   string
	Floor  uint8
	Wall   uint8
	Roof   int // índice de color de techo
	Layout string
	Loot   map[int]string // sobreescribe tabla de botín por objeto
	ZDens  float64        // zombis por cada 100 casillas interiores
	ZType  int            // tipo especial de zombi (o 0)
	Lock   float64
	Alarm  float64
}

var btypes = map[string]*BType{
	"casa":        {Key: "casa", Name: "Casa", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 0, Layout: "house", ZDens: 1.6, Lock: 0.3, Alarm: 0.08},
	"super":       {Key: "super", Name: "Supermercado", Floor: G_TILE, Wall: O_WALL_WHITE, Roof: 1, Layout: "store", Loot: map[int]string{O_SHELF: "super_shelf", O_CARDBOX: "cardbox"}, ZDens: 3.2, Lock: 0, Alarm: 0.3},
	"hospital":    {Key: "hospital", Name: "Hospital", Floor: G_TILE, Wall: O_WALL_WHITE, Roof: 2, Layout: "hospital", ZDens: 4.2, Lock: 0, Alarm: 0},
	"comisaria":   {Key: "comisaria", Name: "Comisaría", Floor: G_TILE, Wall: O_WALL_BRICK, Roof: 3, Layout: "police", Loot: map[int]string{O_LOCKER: "police_locker"}, ZDens: 3.5, ZType: ZT_POLICE, Lock: 0, Alarm: 0},
	"bomberos":    {Key: "bomberos", Name: "Estación de bomberos", Floor: G_CONCRETE, Wall: O_WALL_BRICK, Roof: 4, Layout: "fire", Loot: map[int]string{O_LOCKER: "fire_locker"}, ZDens: 2, Lock: 0.2, Alarm: 0},
	"ferreteria":  {Key: "ferreteria", Name: "Ferretería", Floor: G_CONCRETE, Wall: O_WALL_BRICK, Roof: 5, Layout: "store", Loot: map[int]string{O_SHELF: "tool_shelf", O_CARDBOX: "crate"}, ZDens: 2.4, Lock: 0.4, Alarm: 0.35},
	"farmacia":    {Key: "farmacia", Name: "Farmacia", Floor: G_TILE, Wall: O_WALL_WHITE, Roof: 2, Layout: "store", Loot: map[int]string{O_SHELF: "pharma_shelf", O_CARDBOX: "medshelf"}, ZDens: 2.4, Lock: 0.4, Alarm: 0.35},
	"restaurante": {Key: "restaurante", Name: "Restaurante", Floor: G_WOOD, Wall: O_WALL_BRICK, Roof: 6, Layout: "restaurant", Loot: map[int]string{O_CUPBOARD: "rest_cupboard", O_SHELF: "bar_shelf"}, ZDens: 2.6, Lock: 0.2, Alarm: 0.1},
	"bar":         {Key: "bar", Name: "Bar", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 6, Layout: "restaurant", Loot: map[int]string{O_CUPBOARD: "bar_shelf", O_SHELF: "bar_shelf"}, ZDens: 2.6, Lock: 0.2, Alarm: 0.1},
	"caza":        {Key: "caza", Name: "Caza y Pesca", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 7, Layout: "store", Loot: map[int]string{O_SHELF: "hunt_shelf", O_CARDBOX: "crate"}, ZDens: 1.5, Lock: 0.8, Alarm: 0.6},
	"taller":      {Key: "taller", Name: "Taller mecánico", Floor: G_CONCRETE, Wall: O_WALL_METAL, Roof: 8, Layout: "garage", Loot: map[int]string{O_TOOLBOX: "garage_toolbox"}, ZDens: 2, Lock: 0.2, Alarm: 0},
	"escuela":     {Key: "escuela", Name: "Escuela", Floor: G_TILE, Wall: O_WALL_BRICK, Roof: 3, Layout: "school", Loot: map[int]string{O_LOCKER: "school_locker"}, ZDens: 3.4, Lock: 0, Alarm: 0},
	"almacen":     {Key: "almacen", Name: "Almacén", Floor: G_CONCRETE, Wall: O_WALL_METAL, Roof: 8, Layout: "warehouse", Loot: map[int]string{O_CRATE: "warehouse_crate"}, ZDens: 2.2, Lock: 0.5, Alarm: 0.2},
	"gasolinera":  {Key: "gasolinera", Name: "Gasolinera", Floor: G_TILE, Wall: O_WALL_WHITE, Roof: 4, Layout: "store", Loot: map[int]string{O_SHELF: "gas_shelf"}, ZDens: 2.5, Lock: 0.2, Alarm: 0.2},
	"granja":      {Key: "granja", Name: "Granja", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 6, Layout: "house", ZDens: 1.5, Lock: 0.1},
	"granero":     {Key: "granero", Name: "Granero", Floor: G_DIRT, Wall: O_WALL_WOOD, Roof: 4, Layout: "barn", Loot: map[int]string{O_CRATE: "barn_crate"}, ZDens: 1.2},
	"cabana":      {Key: "cabana", Name: "Cabaña de caza", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 7, Layout: "cabin", Loot: map[int]string{O_CRATE: "cabin_crate"}, ZDens: 0.8, Lock: 0.5},
	"pesca":       {Key: "pesca", Name: "Cabaña del lago", Floor: G_WOOD, Wall: O_WALL_WOOD, Roof: 7, Layout: "cabin", Loot: map[int]string{O_CRATE: "tent"}, ZDens: 0.8, Lock: 0.2},
	"cuartel":     {Key: "cuartel", Name: "Cuartel", Floor: G_CONCRETE, Wall: O_WALL_CONCRETE, Roof: 9, Layout: "barracks", Loot: map[int]string{O_LOCKER: "police_locker"}, ZDens: 5, ZType: ZT_SOLDIER},
	"armeria":     {Key: "armeria", Name: "Armería militar", Floor: G_CONCRETE, Wall: O_WALL_CONCRETE, Roof: 9, Layout: "armory", ZDens: 3, ZType: ZT_SOLDIER},
	"enfermeria":  {Key: "enfermeria", Name: "Enfermería militar", Floor: G_TILE, Wall: O_WALL_CONCRETE, Roof: 9, Layout: "infirmary", ZDens: 4, ZType: ZT_SOLDIER},
	"hangar":      {Key: "hangar", Name: "Hangar", Floor: G_CONCRETE, Wall: O_WALL_METAL, Roof: 8, Layout: "milhall", ZDens: 3, ZType: ZT_SOLDIER},
}

// Tipos de zombi.
const (
	ZT_NORMAL = iota
	ZT_RUNNER
	ZT_FAT
	ZT_POLICE
	ZT_SOLDIER
)

type ZDef struct {
	HP    float64
	Speed float64
	Dmg   float64
	Loot  string
}

var zdefs = []ZDef{
	ZT_NORMAL:  {HP: 50, Speed: 1.45, Dmg: 7, Loot: "z_normal"},
	ZT_RUNNER:  {HP: 36, Speed: 3.9, Dmg: 6, Loot: "z_normal"},
	ZT_FAT:     {HP: 170, Speed: 1.05, Dmg: 12, Loot: "z_normal"},
	ZT_POLICE:  {HP: 65, Speed: 1.5, Dmg: 8, Loot: "z_police"},
	ZT_SOLDIER: {HP: 90, Speed: 1.6, Dmg: 9, Loot: "z_soldier"},
}
