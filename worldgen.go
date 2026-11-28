package main

import (
	"math"
	"math/rand"
	"sort"
)

const (
	MAPW = 240
	MAPH = 240
)

type Building struct {
	ID    int    `json:"id"`
	Type  string `json:"t"`
	Name  string `json:"n"`
	X     int    `json:"x"`
	Y     int    `json:"y"`
	W     int    `json:"w"`
	H     int    `json:"h"`
	Roof  int    `json:"r"`
	Alarm bool   `json:"al,omitempty"`
}

type World struct {
	W, H      int
	Ground    []uint8
	Obj       []uint8
	Bld       []uint16
	Buildings []*Building
	SpawnX    float64
	SpawnY    float64
}

func (w *World) idx(x, y int) int { return y*w.W + x }
func (w *World) in(x, y int) bool { return x >= 0 && y >= 0 && x < w.W && y < w.H }
func (w *World) obj(x, y int) int {
	if !w.in(x, y) {
		return O_WALL_CONCRETE
	}
	return int(w.Obj[y*w.W+x])
}
func (w *World) ground(x, y int) int {
	if !w.in(x, y) {
		return G_WATER
	}
	return int(w.Ground[y*w.W+x])
}

// solid: no se puede caminar por la casilla.
func (w *World) solid(x, y int) bool {
	if !w.in(x, y) {
		return true
	}
	i := y*w.W + x
	return objDefs[w.Obj[i]].Solid || w.Ground[i] == G_WATER
}
func (w *World) opaque(x, y int) bool {
	if !w.in(x, y) {
		return true
	}
	return objDefs[w.Obj[y*w.W+x]].Opaque
}

func isDoor(o int) bool {
	return o == O_DOOR || o == O_DOOR_OPEN || o == O_DOOR_LOCKED || o == O_DOOR_METAL || o == O_DOOR_BARR
}
func isWallLike(o int) bool { return objDefs[o].Wall }

// --- ruido determinista ----------------------------------------------------

func hash2(x, y int, seed int64) float64 {
	h := uint64(x)*0x9E3779B97F4A7C15 ^ uint64(y)*0xC2B2AE3D27D4EB4F ^ uint64(seed)*0x165667B19E3779F9
	h ^= h >> 31
	h *= 0xD6E8FEB86659FD93
	h ^= h >> 29
	h *= 0x94D049BB133111EB
	h ^= h >> 32
	return float64(h%100000) / 100000.0
}

func vnoise(x, y float64, seed int64) float64 {
	x0, y0 := math.Floor(x), math.Floor(y)
	fx, fy := x-x0, y-y0
	fx = fx * fx * (3 - 2*fx)
	fy = fy * fy * (3 - 2*fy)
	ix, iy := int(x0), int(y0)
	a := hash2(ix, iy, seed)
	b := hash2(ix+1, iy, seed)
	c := hash2(ix, iy+1, seed)
	d := hash2(ix+1, iy+1, seed)
	return a + (b-a)*fx + (c-a)*fy + (a-b-c+d)*fx*fy
}

// --- generador --------------------------------------------------------------

type gen struct {
	g        *Game
	w        *World
	r        *rand.Rand
	seed     int64
	reserved []bool
	houses   []*Building
}

type Room struct {
	x, y, w, h int
	kind       string
}

type FSpec struct {
	Obj    int
	Min    int
	Max    int
	Center bool
}

var roomFurn = map[string][]FSpec{
	"sala":       {{O_SOFA, 1, 2, false}, {O_TV, 1, 1, false}, {O_BOOKSHELF, 0, 1, false}, {O_DRESSER, 0, 1, false}, {O_TABLE, 0, 1, true}},
	"salacocina": {{O_SOFA, 1, 1, false}, {O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 1, false}, {O_COUNTER, 1, 1, false}, {O_SINK, 1, 1, false}, {O_STOVE, 1, 1, false}, {O_TV, 0, 1, false}},
	"cocina":     {{O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 2, false}, {O_COUNTER, 1, 2, false}, {O_STOVE, 1, 1, false}, {O_SINK, 1, 1, false}, {O_TABLE, 0, 1, true}},
	"dormitorio": {{O_BED, 1, 2, false}, {O_WARDROBE, 1, 1, false}, {O_DRESSER, 1, 1, false}, {O_BOOKSHELF, 0, 1, false}, {O_DESK, 0, 1, false}},
	"bano":       {{O_TOILET, 1, 1, false}, {O_MEDCAB, 1, 1, false}, {O_SINK, 1, 1, false}},
	"estudio":    {{O_BED, 1, 1, false}, {O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 1, false}, {O_COUNTER, 1, 1, false}, {O_SINK, 1, 1, false}, {O_SOFA, 1, 1, false}, {O_WARDROBE, 1, 1, false}, {O_STOVE, 1, 1, false}},
	// comisaría
	"p_recepcion":  {{O_DESK, 2, 2, false}, {O_FILECAB, 1, 2, false}, {O_VENDING, 1, 1, false}, {O_SOFA, 1, 1, false}},
	"p_oficina":    {{O_DESK, 2, 3, false}, {O_FILECAB, 1, 2, false}, {O_BOOKSHELF, 0, 1, false}},
	"p_casilleros": {{O_LOCKER, 4, 6, false}, {O_MEDCAB, 1, 1, false}},
	"p_armeria":    {{O_GUNLOCKER, 2, 3, false}, {O_LOCKER, 1, 2, false}},
	"p_celdas":     {{O_BED, 1, 2, false}, {O_TOILET, 1, 1, false}},
	// hospital
	"h_recepcion": {{O_DESK, 2, 2, false}, {O_VENDING, 1, 2, false}, {O_SOFA, 2, 3, false}, {O_FILECAB, 1, 1, false}},
	"h_sala":      {{O_HOSPBED, 2, 4, false}, {O_MEDCAB, 1, 2, false}, {O_DRESSER, 0, 1, false}},
	"h_consulta":  {{O_DESK, 1, 1, false}, {O_HOSPBED, 1, 1, false}, {O_MEDSHELF, 1, 1, false}, {O_SINK, 1, 1, false}},
	"h_farmacia":  {{O_MEDSHELF, 4, 6, false}, {O_FRIDGE, 0, 1, false}},
	"h_almacen":   {{O_MEDSHELF, 1, 2, false}, {O_CARDBOX, 2, 3, false}, {O_LOCKER, 1, 2, false}},
	// escuela
	"s_pasillo":    {{O_LOCKER, 4, 7, false}, {O_VENDING, 1, 1, false}, {O_TRASH, 1, 1, false}},
	"s_aula":       {{O_TABLE, 3, 6, true}, {O_DESK, 1, 1, false}, {O_BOOKSHELF, 1, 2, false}},
	"s_cafeteria":  {{O_VENDING, 1, 2, false}, {O_TABLE, 2, 4, true}, {O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 2, false}, {O_COUNTER, 1, 1, false}},
	"s_casilleros": {{O_LOCKER, 5, 8, false}, {O_MEDCAB, 1, 1, false}},
	// bomberos
	"f_garaje":     {{O_LOCKER, 3, 5, false}, {O_TOOLBOX, 1, 1, false}, {O_CRATE, 1, 2, false}},
	"f_dormitorio": {{O_BED, 2, 4, false}, {O_LOCKER, 1, 2, false}, {O_DRESSER, 1, 1, false}},
	"f_cocina":     {{O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 2, false}, {O_STOVE, 1, 1, false}, {O_SINK, 1, 1, false}, {O_TABLE, 1, 1, true}},
	"f_casilleros": {{O_LOCKER, 3, 5, false}, {O_MEDCAB, 1, 1, false}},
	// cuartel
	"b_comedor":    {{O_TABLE, 2, 4, true}, {O_FRIDGE, 1, 1, false}, {O_CUPBOARD, 1, 2, false}, {O_VENDING, 1, 1, false}, {O_SINK, 1, 1, false}},
	"b_dormitorio": {{O_BED, 3, 5, false}, {O_LOCKER, 3, 5, false}},
	"b_oficina":    {{O_DESK, 2, 2, false}, {O_FILECAB, 1, 2, false}, {O_MILCRATE, 0, 1, false}},
	// naves de una sola sala
	"armory":    {{O_MILCRATE, 5, 7, false}, {O_GUNLOCKER, 3, 4, false}, {O_MILCRATE, 1, 3, true}},
	"infirmary": {{O_HOSPBED, 3, 4, false}, {O_MEDSHELF, 4, 5, false}, {O_MEDCAB, 1, 2, false}, {O_SINK, 1, 1, false}},
	"milhall":   {{O_MILCRATE, 3, 5, false}, {O_BARREL, 2, 4, false}, {O_CRATE, 3, 5, true}, {O_TOOLBOX, 1, 2, false}, {O_MILCRATE, 1, 2, true}},
	"warehouse": {{O_CRATE, 6, 9, false}, {O_CRATE, 6, 10, true}, {O_BARREL, 2, 4, false}, {O_WORKBENCH, 1, 1, false}, {O_DESK, 1, 1, false}, {O_CARDBOX, 2, 4, true}},
	"garage":    {{O_TOOLBOX, 2, 3, false}, {O_WORKBENCH, 1, 2, false}, {O_BARREL, 1, 2, false}, {O_CRATE, 1, 3, false}, {O_DESK, 1, 1, false}},
	"barn":      {{O_HAY, 3, 5, false}, {O_CRATE, 3, 5, false}, {O_TOOLBOX, 1, 1, false}, {O_HAY, 1, 2, true}},
	"cabin":     {{O_BED, 1, 1, false}, {O_CRATE, 2, 2, false}, {O_STOVE, 1, 1, false}, {O_COUNTER, 1, 1, false}, {O_BOOKSHELF, 1, 1, false}, {O_TABLE, 0, 1, true}},
}

func (g *Game) generate(seed int64) {
	w := &World{W: MAPW, H: MAPH}
	n := MAPW * MAPH
	w.Ground = make([]uint8, n)
	w.Obj = make([]uint8, n)
	w.Bld = make([]uint16, n)
	g.w = w
	g.conts = map[int]*Container{}
	g.tes = map[int]*TileEnt{}
	g.zombies = nil
	ge := &gen{g: g, w: w, r: rand.New(rand.NewSource(seed)), seed: seed, reserved: make([]bool, n)}
	ge.run()
}

func (ge *gen) set(x, y, o int) {
	if ge.w.in(x, y) {
		ge.w.Obj[ge.w.idx(x, y)] = uint8(o)
	}
}
func (ge *gen) setG(x, y, gr int) {
	if ge.w.in(x, y) {
		ge.w.Ground[ge.w.idx(x, y)] = uint8(gr)
	}
}
func (ge *gen) reserve(x0, y0, x1, y1 int) {
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			if ge.w.in(x, y) {
				ge.reserved[ge.w.idx(x, y)] = true
			}
		}
	}
}
func (ge *gen) rint(a, b int) int { // inclusive
	if b <= a {
		return a
	}
	return a + ge.r.Intn(b-a+1)
}

var roadsXY = []int{56, 90, 124, 158, 192}

func (ge *gen) run() {
	w := ge.w
	// 1. Terreno base y bosque
	for y := 0; y < w.H; y++ {
		for x := 0; x < w.W; x++ {
			n := vnoise(float64(x)/13, float64(y)/13, ge.seed)
			// más bosque hacia los bordes del mapa
			edge := math.Max(math.Abs(float64(x)-120), math.Abs(float64(y)-120)) / 120
			if n+edge*0.25 > 0.62 {
				w.Ground[w.idx(x, y)] = G_FOREST
			} else if vnoise(float64(x)/5, float64(y)/5, ge.seed+7) > 0.8 {
				w.Ground[w.idx(x, y)] = G_DIRT
			}
		}
	}
	// zona del pueblo: pasto limpio
	for y := 50; y <= 201; y++ {
		for x := 50; x <= 201; x++ {
			w.Ground[w.idx(x, y)] = G_GRASS
		}
	}
	ge.reserve(50, 50, 201, 201)

	// 2. Lago
	lx, ly := 34.0+float64(ge.r.Intn(5)), 34.0+float64(ge.r.Intn(5))
	for y := 4; y < 70; y++ {
		for x := 4; x < 70; x++ {
			d := math.Hypot(float64(x)-lx, float64(y)-ly)/15 + (vnoise(float64(x)/6, float64(y)/6, ge.seed+3)-0.5)*0.55
			if d < 1 {
				ge.setG(x, y, G_WATER)
				ge.reserved[w.idx(x, y)] = true
			} else if d < 1.2 {
				ge.setG(x, y, G_SAND)
				ge.reserved[w.idx(x, y)] = true
			}
		}
	}

	// 3. Carreteras
	ge.roads()

	// 4. Manzanas del pueblo
	ge.town()

	// 5. Lugares especiales fuera del pueblo
	ge.farm()
	ge.lakeCabin(int(lx), int(ly))
	ge.militaryBase()
	ge.gasStation()
	ge.checkpoint()
	ge.huntCabin()
	ge.camp()

	// 6. Naturaleza
	for y := 1; y < w.H-1; y++ {
		for x := 1; x < w.W-1; x++ {
			i := w.idx(x, y)
			if ge.reserved[i] || w.Obj[i] != 0 || w.Bld[i] != 0 {
				continue
			}
			gr := int(w.Ground[i])
			if gr != G_GRASS && gr != G_FOREST && gr != G_DIRT {
				continue
			}
			// margen junto a carreteras
			near := false
			for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
				g2 := w.ground(x+d[0], y+d[1])
				if g2 == G_ROAD || g2 == G_ROADLV || g2 == G_ROADLH || g2 == G_SIDEWALK {
					near = true
				}
			}
			if near {
				continue
			}
			p := ge.r.Float64()
			if gr == G_FOREST {
				switch {
				case p < 0.085:
					ge.set(x, y, O_TREE)
				case p < 0.17:
					ge.set(x, y, O_PINE)
				case p < 0.19:
					ge.set(x, y, O_BUSH)
				case p < 0.205:
					ge.set(x, y, O_BUSH_BERRY)
				case p < 0.213:
					ge.set(x, y, O_ROCK)
				}
			} else {
				switch {
				case p < 0.012:
					ge.set(x, y, O_TREE)
				case p < 0.02:
					ge.set(x, y, O_BUSH)
				case p < 0.024:
					ge.set(x, y, O_BUSH_BERRY)
				case p < 0.027:
					ge.set(x, y, O_ROCK)
				}
			}
		}
	}

	// 7. Coches abandonados en las carreteras
	ge.roadCars()

	// 8. Punto de aparición
	ge.pickSpawn()

	// 9. Zombis en exteriores
	ge.outdoorZombies()
}

func (ge *gen) roads() {
	w := ge.w
	lo, hi := roadsXY[0], roadsXY[len(roadsXY)-1]+3
	type seg struct {
		vert       bool
		c, a, b    int
		noSidewalk bool
	}
	var segs []seg
	for i, r := range roadsXY {
		a, b := lo-1, hi+1
		if i == 2 {
			a, b = 0, w.H-1
		}
		segs = append(segs, seg{true, r, a, b, false})
		a, b = lo-1, hi+1
		if i == 2 {
			a, b = 0, w.W-1
		}
		segs = append(segs, seg{false, r, a, b, false})
	}
	// carretera a la base militar
	segs = append(segs, seg{true, 192, 24, lo - 1, true})
	segs = append(segs, seg{false, 26, 196, 203, true})
	// aceras
	for _, s := range segs {
		if s.noSidewalk {
			continue
		}
		for t := s.a; t <= s.b; t++ {
			inTown := t >= lo-1 && t <= hi+1
			if !inTown {
				continue
			}
			for _, c := range []int{s.c - 1, s.c + 4} {
				if s.vert {
					ge.setG(c, t, G_SIDEWALK)
				} else {
					ge.setG(t, c, G_SIDEWALK)
				}
			}
		}
	}
	// asfalto
	for _, s := range segs {
		for t := s.a; t <= s.b; t++ {
			for c := s.c; c <= s.c+3; c++ {
				x, y := c, t
				if !s.vert {
					x, y = t, c
				}
				if !w.in(x, y) {
					continue
				}
				i := w.idx(x, y)
				cur := int(w.Ground[i])
				gr := G_ROAD
				if c == s.c+1 && t%4 < 2 {
					if s.vert {
						gr = G_ROADLV
					} else {
						gr = G_ROADLH
					}
				}
				// los cruces quedan sin líneas
				if cur == G_ROAD || cur == G_ROADLV || cur == G_ROADLH {
					gr = G_ROAD
				}
				w.Ground[i] = uint8(gr)
				ge.reserved[i] = true
			}
		}
	}
}

// --- edificios ---------------------------------------------------------------

// Lados: 0=N 1=E 2=S 3=O
func (ge *gen) makeBuilding(typ string, x, y, bw, bh, side int) *Building {
	w := ge.w
	bt := btypes[typ]
	b := &Building{ID: len(w.Buildings) + 1, Type: typ, Name: bt.Name, X: x, Y: y, W: bw, H: bh, Roof: bt.Roof}
	w.Buildings = append(w.Buildings, b)
	ge.reserve(x-1, y-1, x+bw, y+bh)
	for yy := y; yy < y+bh; yy++ {
		for xx := x; xx < x+bw; xx++ {
			i := w.idx(xx, yy)
			w.Bld[i] = uint16(b.ID)
			w.Ground[i] = bt.Floor
			if xx == x || yy == y || xx == x+bw-1 || yy == y+bh-1 {
				w.Obj[i] = bt.Wall
			} else {
				w.Obj[i] = 0
			}
		}
	}
	// puerta principal
	doorObj := O_DOOR
	if ge.r.Float64() < bt.Lock {
		doorObj = O_DOOR_LOCKED
	}
	if bt.Layout == "armory" {
		doorObj = O_DOOR_METAL
	}
	var dx, dy int
	span := bw
	if side == 1 || side == 3 {
		span = bh
	}
	du := span/2 + ge.rint(-1, 1) // posición a lo largo de la fachada
	if du < 2 {
		du = 2
	}
	if du > span-3 {
		du = span - 3
	}
	doorAt := func(u int) (int, int) {
		switch side {
		case 0:
			return x + u, y
		case 2:
			return x + u, y + bh - 1
		case 1:
			return x + bw - 1, y + u
		default:
			return x, y + u
		}
	}
	dx, dy = doorAt(du)
	ge.set(dx, dy, doorObj)
	big := bt.Layout == "store" && bw*bh > 200 || bt.Layout == "warehouse" || bt.Layout == "milhall" || bt.Layout == "hospital" || bt.Layout == "school"
	if big {
		x2, y2 := doorAt(du + 1)
		ge.set(x2, y2, doorObj)
	}

	// transformación local (u a lo largo de la fachada, v hacia el fondo)
	ix, iy, iw, ih := x+1, y+1, bw-2, bh-2
	U, V := iw, ih
	if side == 1 || side == 3 {
		U, V = ih, iw
	}
	loc := func(u, v int) (int, int) {
		switch side {
		case 0:
			return ix + u, iy + v
		case 2:
			return ix + u, iy + ih - 1 - v
		case 3:
			return ix + v, iy + u
		default:
			return ix + iw - 1 - v, iy + u
		}
	}
	ldu := du - 1 // puerta en coordenadas locales interiores

	full := Room{ix, iy, iw, ih, bt.Layout}
	var rooms []Room
	switch bt.Layout {
	case "house":
		rooms = ge.bsp(ix, iy, iw, ih, 3, 5, int(bt.Wall))
		ge.assignHouse(rooms, dx, dy)
	case "police", "hospital", "school", "fire", "barracks":
		rooms = ge.bsp(ix, iy, iw, ih, 4, 8, int(bt.Wall))
		ge.assignPublic(bt.Layout, rooms, dx, dy)
	case "store":
		ge.layoutStore(typ, U, V, ldu, loc)
	case "restaurant":
		ge.layoutRestaurant(typ, U, V, ldu, loc)
	default:
		rooms = []Room{full}
	}

	// puerta trasera en casas
	if bt.Layout == "house" && ge.r.Float64() < 0.55 {
		bs := (side + 2) % 4
		for try := 0; try < 8; try++ {
			var bx, by, nx, ny int
			switch bs {
			case 0:
				bx, by = x+ge.rint(2, bw-3), y
				nx, ny = bx, by+1
			case 2:
				bx, by = x+ge.rint(2, bw-3), y+bh-1
				nx, ny = bx, by-1
			case 1:
				bx, by = x+bw-1, y+ge.rint(2, bh-3)
				nx, ny = bx-1, by
			default:
				bx, by = x, y+ge.rint(2, bh-3)
				nx, ny = bx+1, by
			}
			if w.obj(nx, ny) == 0 {
				o := O_DOOR
				if ge.r.Float64() < 0.4 {
					o = O_DOOR_LOCKED
				}
				ge.set(bx, by, o)
				break
			}
		}
	}

	// ventanas
	every := 3
	switch bt.Layout {
	case "warehouse", "milhall", "armory", "barn", "garage":
		every = 7
	case "store", "restaurant":
		every = 2
	}
	if bt.Layout != "armory" {
		per := func(px, py, nx, ny, k int) {
			if int(w.Obj[w.idx(px, py)]) != int(bt.Wall) {
				return
			}
			if isWallLike(w.obj(nx, ny)) {
				return
			}
			if k%every == 1 {
				ge.set(px, py, O_WINDOW)
			}
		}
		for k := 1; k < bw-1; k++ {
			per(x+k, y, x+k, y+1, k)
			per(x+k, y+bh-1, x+k, y+bh-2, k)
		}
		for k := 1; k < bh-1; k++ {
			per(x, y+k, x+1, y+k, k)
			per(x+bw-1, y+k, x+bw-2, y+k, k)
		}
	}

	// muebles
	for _, rm := range rooms {
		specs := roomFurn[rm.kind]
		for _, s := range specs {
			n := ge.rint(s.Min, s.Max)
			for k := 0; k < n; k++ {
				ge.placeFurn(rm, s.Obj, s.Center)
			}
		}
	}

	// garantías de botín en lugares especiales
	switch bt.Layout {
	case "hospital":
		ge.guarantee(b, O_MEDSHELF, "antiviral", 2)
	case "infirmary":
		ge.guarantee(b, O_MEDSHELF, "antiviral", 2)
		ge.guarantee(b, O_MEDSHELF, "botiquin", 2)
	case "armory":
		ge.guarantee(b, O_GUNLOCKER, "fusil", 1)
		ge.guarantee(b, O_MILCRATE, "mun_556", 60)
		ge.guarantee(b, O_MILCRATE, "chaleco_militar", 1)
	case "police":
		ge.guarantee(b, O_GUNLOCKER, "escopeta", 1)
		ge.guarantee(b, O_GUNLOCKER, "cartuchos", 12)
	case "fire":
		ge.guarantee(b, O_LOCKER, "hacha_bombero", 1)
	case "cabin":
		if typ == "cabana" {
			ge.guarantee(b, O_CRATE, "rifle_caza", 1)
			ge.guarantee(b, O_CRATE, "mun_308", 10)
		} else {
			ge.guarantee(b, O_CRATE, "cana_pescar", 1)
		}
	case "store":
		switch typ {
		case "farmacia":
			if ge.r.Float64() < 0.5 {
				ge.guarantee(b, O_SHELF, "antiviral", 1)
			}
		case "caza":
			ge.guarantee(b, O_GUNLOCKER, "rifle_caza", 1)
			ge.guarantee(b, O_GUNLOCKER, "mun_308", 10)
		case "ferreteria":
			ge.guarantee(b, O_SHELF, "hacha", 1)
			ge.guarantee(b, O_SHELF, "sierra", 1)
			ge.guarantee(b, O_SHELF, "martillo", 1)
		}
	}

	// alarma
	if ge.r.Float64() < bt.Alarm {
		b.Alarm = true
	}

	// zombis en el interior
	area := float64(iw * ih)
	nz := int(area*bt.ZDens*1.15/100 + ge.r.Float64())
	for k := 0; k < nz; k++ {
		for try := 0; try < 20; try++ {
			zx, zy := ge.rint(ix, ix+iw-1), ge.rint(iy, iy+ih-1)
			if !w.solid(zx, zy) && w.obj(zx, zy) == 0 {
				t := ZT_NORMAL
				if bt.ZType != 0 && ge.r.Float64() < 0.7 {
					t = bt.ZType
				} else if ge.r.Float64() < 0.04 {
					t = ZT_FAT
				}
				z := ge.g.addZombie(float64(zx)+0.5, float64(zy)+0.5, t)
				z.Var = z.Var%1000 + 1000*ge.g.outfitFor(typ)
				break
			}
		}
	}
	return b
}

func (ge *gen) guarantee(b *Building, obj int, item string, n int) {
	w := ge.w
	var c []int
	for y := b.Y; y < b.Y+b.H; y++ {
		for x := b.X; x < b.X+b.W; x++ {
			if int(w.Obj[w.idx(x, y)]) == obj {
				c = append(c, w.idx(x, y))
			}
		}
	}
	if len(c) == 0 {
		return
	}
	i := c[ge.r.Intn(len(c))]
	ct := ge.g.conts[i]
	if ct == nil {
		ct = &Container{}
		ge.g.conts[i] = ct
	}
	ct.Extra = append(ct.Extra, &Item{ID: item, N: n})
}

// bsp divide un rectángulo interior en habitaciones con paredes y puertas.
func (ge *gen) bsp(x, y, w, h, minS, maxS, wall int) []Room {
	var out []Room
	var split func(x, y, w, h, depth int)
	split = func(x, y, w, h, depth int) {
		if (w <= maxS && h <= maxS) || depth > 6 {
			out = append(out, Room{x, y, w, h, ""})
			return
		}
		vert := w >= h
		if w > maxS && h > maxS {
			vert = w > h || (w == h && ge.r.Intn(2) == 0)
		} else if w > maxS {
			vert = true
		} else {
			vert = false
		}
		if vert {
			var cands []int
			for sx := x + minS; sx <= x+w-minS-1; sx++ {
				if isDoor(ge.w.obj(sx, y-1)) || isDoor(ge.w.obj(sx, y+h)) {
					continue
				}
				cands = append(cands, sx)
			}
			if len(cands) == 0 {
				out = append(out, Room{x, y, w, h, ""})
				return
			}
			// preferir divisiones centradas
			sort.Slice(cands, func(a, b int) bool {
				return absI(cands[a]-(x+w/2)) < absI(cands[b]-(x+w/2))
			})
			sx := cands[ge.r.Intn(minI(len(cands), 3))]
			for yy := y; yy < y+h; yy++ {
				ge.set(sx, yy, wall)
			}
			dy := ge.rint(y, y+h-1)
			o := O_DOOR_OPEN
			if ge.r.Float64() < 0.45 {
				o = O_DOOR
			}
			ge.set(sx, dy, o)
			split(x, y, sx-x, h, depth+1)
			split(sx+1, y, x+w-1-sx, h, depth+1)
		} else {
			var cands []int
			for sy := y + minS; sy <= y+h-minS-1; sy++ {
				if isDoor(ge.w.obj(x-1, sy)) || isDoor(ge.w.obj(x+w, sy)) {
					continue
				}
				cands = append(cands, sy)
			}
			if len(cands) == 0 {
				out = append(out, Room{x, y, w, h, ""})
				return
			}
			sort.Slice(cands, func(a, b int) bool {
				return absI(cands[a]-(y+h/2)) < absI(cands[b]-(y+h/2))
			})
			sy := cands[ge.r.Intn(minI(len(cands), 3))]
			for xx := x; xx < x+w; xx++ {
				ge.set(xx, sy, wall)
			}
			dx := ge.rint(x, x+w-1)
			o := O_DOOR_OPEN
			if ge.r.Float64() < 0.45 {
				o = O_DOOR
			}
			ge.set(dx, sy, o)
			split(x, y, w, sy-y, depth+1)
			split(x, sy+1, w, y+h-1-sy, depth+1)
		}
	}
	split(x, y, w, h, 0)
	return out
}

func absI(a int) int {
	if a < 0 {
		return -a
	}
	return a
}
func minI(a, b int) int {
	if a < b {
		return a
	}
	return b
}
func maxI(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// roomDoors devuelve las casillas de puerta en el perímetro de una habitación.
func (ge *gen) roomDoors(r Room) []int {
	var d []int
	w := ge.w
	for x := r.x; x < r.x+r.w; x++ {
		if isDoor(w.obj(x, r.y-1)) {
			d = append(d, w.idx(x, r.y-1))
		}
		if isDoor(w.obj(x, r.y+r.h)) {
			d = append(d, w.idx(x, r.y+r.h))
		}
	}
	for y := r.y; y < r.y+r.h; y++ {
		if isDoor(w.obj(r.x-1, y)) {
			d = append(d, w.idx(r.x-1, y))
		}
		if isDoor(w.obj(r.x+r.w, y)) {
			d = append(d, w.idx(r.x+r.w, y))
		}
	}
	return d
}

func (ge *gen) entryRoom(rooms []Room, dx, dy int) int {
	for i, r := range rooms {
		if dx >= r.x-1 && dx <= r.x+r.w && dy >= r.y-1 && dy <= r.y+r.h {
			// la puerta debe tocar el borde de la habitación
			if (dx >= r.x && dx < r.x+r.w) || (dy >= r.y && dy < r.y+r.h) {
				return i
			}
		}
	}
	return 0
}

func (ge *gen) assignHouse(rooms []Room, dx, dy int) {
	n := len(rooms)
	e := ge.entryRoom(rooms, dx, dy)
	if n == 1 {
		rooms[0].kind = "estudio"
		return
	}
	var others []int
	for i := range rooms {
		if i != e {
			others = append(others, i)
		}
	}
	sort.Slice(others, func(a, b int) bool {
		return rooms[others[a]].w*rooms[others[a]].h < rooms[others[b]].w*rooms[others[b]].h
	})
	if n == 2 {
		rooms[e].kind = "salacocina"
		rooms[others[0]].kind = "dormitorio"
		return
	}
	rooms[e].kind = "sala"
	if n == 3 {
		rooms[others[0]].kind = "cocina"
		rooms[others[1]].kind = "dormitorio"
		return
	}
	rooms[others[0]].kind = "bano"
	rooms[others[1]].kind = "cocina"
	for k := 2; k < len(others); k++ {
		rooms[others[k]].kind = "dormitorio"
	}
}

func (ge *gen) assignPublic(layout string, rooms []Room, dx, dy int) {
	e := ge.entryRoom(rooms, dx, dy)
	var entry, secure string
	var cycle []string
	secureDoor := O_DOOR_LOCKED
	switch layout {
	case "police":
		entry, secure, cycle = "p_recepcion", "p_armeria", []string{"p_casilleros", "p_oficina", "p_celdas", "p_oficina"}
		secureDoor = O_DOOR_METAL
	case "hospital":
		entry, secure, cycle = "h_recepcion", "h_farmacia", []string{"h_sala", "h_consulta", "h_almacen", "h_sala", "h_consulta"}
	case "school":
		entry, cycle = "s_pasillo", []string{"s_aula", "s_cafeteria", "s_aula", "s_casilleros", "s_aula"}
	case "fire":
		entry, cycle = "f_garaje", []string{"f_dormitorio", "f_cocina", "f_casilleros"}
	case "barracks":
		entry, cycle = "b_comedor", []string{"b_dormitorio", "b_oficina", "b_dormitorio"}
	}
	rooms[e].kind = entry
	sec := -1
	if secure != "" {
		best := 99
		for i, r := range rooms {
			if i == e {
				continue
			}
			nd := len(ge.roomDoors(r))
			if nd > 0 && nd < best {
				best = nd
				sec = i
			}
		}
		if sec >= 0 {
			rooms[sec].kind = secure
			for _, di := range ge.roomDoors(rooms[sec]) {
				ge.w.Obj[di] = uint8(secureDoor)
			}
		}
	}
	k := 0
	for i := range rooms {
		if i == e || i == sec {
			continue
		}
		rooms[i].kind = cycle[k%len(cycle)]
		k++
	}
}

// placeFurn coloca un mueble pegado a una pared (o en el centro) sin tapar
// puertas ni aislar partes de la habitación.
func (ge *gen) placeFurn(rm Room, obj int, center bool) bool {
	w := ge.w
	var cands []int
	for y := rm.y; y < rm.y+rm.h; y++ {
		for x := rm.x; x < rm.x+rm.w; x++ {
			if w.obj(x, y) != 0 {
				continue
			}
			nearWall, nearDoor := false, false
			for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
				o := w.obj(x+d[0], y+d[1])
				if isDoor(o) {
					nearDoor = true
				} else if isWallLike(o) {
					nearWall = true
				}
			}
			if nearDoor {
				continue
			}
			if center {
				// separado de paredes y de otros muebles
				if nearWall {
					continue
				}
				clear := true
				for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
					if w.obj(x+d[0], y+d[1]) != 0 {
						clear = false
					}
				}
				if !clear {
					continue
				}
			} else if !nearWall {
				continue
			}
			cands = append(cands, w.idx(x, y))
		}
	}
	ge.r.Shuffle(len(cands), func(a, b int) { cands[a], cands[b] = cands[b], cands[a] })
	for _, i := range cands {
		w.Obj[i] = uint8(obj)
		if ge.roomConnected(rm) {
			return true
		}
		w.Obj[i] = 0
	}
	return false
}

func (ge *gen) roomConnected(rm Room) bool {
	w := ge.w
	total := 0
	start := -1
	for y := rm.y; y < rm.y+rm.h; y++ {
		for x := rm.x; x < rm.x+rm.w; x++ {
			if w.obj(x, y) == 0 {
				total++
				if start < 0 {
					start = w.idx(x, y)
				}
			}
		}
	}
	if total == 0 {
		return false
	}
	seen := map[int]bool{start: true}
	q := []int{start}
	for len(q) > 0 {
		c := q[0]
		q = q[1:]
		cx, cy := c%w.W, c/w.W
		for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
			nx, ny := cx+d[0], cy+d[1]
			if nx < rm.x || ny < rm.y || nx >= rm.x+rm.w || ny >= rm.y+rm.h {
				continue
			}
			ni := w.idx(nx, ny)
			if seen[ni] || w.Obj[ni] != 0 {
				continue
			}
			seen[ni] = true
			q = append(q, ni)
		}
	}
	return len(seen) == total
}

func (ge *gen) layoutStore(typ string, U, V, du int, loc func(u, v int) (int, int)) {
	put := func(u, v, o int) {
		if u < 0 || v < 0 || u >= U || v >= V {
			return
		}
		x, y := loc(u, v)
		if ge.w.obj(x, y) == 0 {
			ge.set(x, y, o)
		}
	}
	wall := int(btypes[typ].Wall)
	hallV := V
	if V >= 8 {
		// trastienda
		wv := V - 4
		for u := 0; u < U; u++ {
			x, y := loc(u, wv)
			ge.set(x, y, wall)
		}
		bd := ge.rint(1, U-2)
		x, y := loc(bd, wv)
		if typ == "caza" {
			ge.set(x, y, O_DOOR_LOCKED)
		} else {
			ge.set(x, y, O_DOOR)
		}
		for u := 0; u < U; u++ {
			if u == bd {
				continue
			}
			if ge.r.Float64() < 0.55 {
				put(u, V-1, O_CARDBOX)
			}
		}
		if typ == "caza" {
			for _, u := range []int{0, U - 1} {
				x, y := loc(u, V-2)
				if ge.w.obj(x, y) == 0 {
					ge.set(x, y, O_GUNLOCKER)
				}
			}
		} else {
			put(0, V-2, O_DESK)
		}
		hallV = wv
	}
	// mostrador
	ru := du + 2
	if ru > U-2 {
		ru = du - 2
	}
	put(ru, 1, O_REGISTER)
	if typ == "super" {
		put(0, 0, O_VENDING)
		put(U-1, 0, O_VENDING)
		put(ru+1, 1, O_REGISTER)
	}
	// estantes
	rows := 0
	for v := 3; v <= hallV-2; v += 3 {
		rows++
		obj := O_SHELF
		if typ == "super" && v+3 > hallV-2 {
			obj = O_FREEZER
		}
		for u := 1; u <= U-2; u++ {
			if u == U/2 || (U%2 == 0 && u == U/2-1) {
				continue
			}
			if U > 16 && (u == U/4 || u == 3*U/4) {
				continue
			}
			put(u, v, obj)
		}
	}
	if rows == 0 {
		// tienda muy pequeña: estantes contra las paredes laterales
		for v := 1; v < hallV-1; v++ {
			put(0, v, O_SHELF)
			put(U-1, v, O_SHELF)
		}
	}
}

func (ge *gen) layoutRestaurant(typ string, U, V, du int, loc func(u, v int) (int, int)) {
	put := func(u, v, o int) {
		if u < 0 || v < 0 || u >= U || v >= V {
			return
		}
		x, y := loc(u, v)
		if ge.w.obj(x, y) == 0 {
			ge.set(x, y, o)
		}
	}
	wall := int(btypes[typ].Wall)
	hallV := V
	if V >= 7 {
		wv := V - 3
		for u := 0; u < U; u++ {
			x, y := loc(u, wv)
			ge.set(x, y, wall)
		}
		bd := ge.rint(1, U-2)
		x, y := loc(bd, wv)
		ge.set(x, y, O_DOOR_OPEN)
		kit := []int{O_FRIDGE, O_STOVE, O_CUPBOARD, O_COUNTER, O_SINK, O_CUPBOARD, O_FREEZER, O_STOVE, O_COUNTER, O_CUPBOARD, O_FRIDGE}
		for u := 0; u < U && u < len(kit); u++ {
			put(u, V-1, kit[u])
		}
		hallV = wv
	}
	// barra
	for v := 1; v <= minI(4, hallV-2); v++ {
		put(U-1, v, O_SHELF)
	}
	put(U-3, 1, O_REGISTER)
	for v := 1; v <= hallV-2; v += 2 {
		for u := 1; u <= U-5; u += 3 {
			if absI(u-du) <= 1 && v <= 1 {
				continue
			}
			put(u, v, O_TABLE)
		}
	}
}

// path traza un camino de acera desde la puerta hasta la calle.
func (ge *gen) path(x, y, side, n int) {
	d := [][2]int{{0, -1}, {1, 0}, {0, 1}, {-1, 0}}[side]
	for k := 1; k <= n; k++ {
		px, py := x+d[0]*k, y+d[1]*k
		if !ge.w.in(px, py) {
			return
		}
		gr := ge.w.ground(px, py)
		if gr == G_SIDEWALK || gr == G_ROAD {
			return
		}
		if ge.w.obj(px, py) != 0 {
			ge.set(px, py, 0)
		}
		ge.setG(px, py, G_SIDEWALK)
	}
}

func (ge *gen) mainDoor(b *Building, side int) (int, int) {
	w := ge.w
	switch side {
	case 0:
		for x := b.X; x < b.X+b.W; x++ {
			if isDoor(w.obj(x, b.Y)) {
				return x, b.Y
			}
		}
	case 2:
		for x := b.X; x < b.X+b.W; x++ {
			if isDoor(w.obj(x, b.Y+b.H-1)) {
				return x, b.Y + b.H - 1
			}
		}
	case 1:
		for y := b.Y; y < b.Y+b.H; y++ {
			if isDoor(w.obj(b.X+b.W-1, y)) {
				return b.X + b.W - 1, y
			}
		}
	default:
		for y := b.Y; y < b.Y+b.H; y++ {
			if isDoor(w.obj(b.X, y)) {
				return b.X, y
			}
		}
	}
	return b.X, b.Y
}

func (ge *gen) placeCar(x, y int, vert bool, table string) bool {
	w := ge.w
	x2, y2 := x+1, y
	anchor := O_CAR_A
	if vert {
		x2, y2 = x, y+1
		anchor = O_CAR_B
	}
	if !w.in(x, y) || !w.in(x2, y2) {
		return false
	}
	if w.Obj[w.idx(x, y)] != 0 || w.Obj[w.idx(x2, y2)] != 0 || w.Bld[w.idx(x, y)] != 0 || w.Bld[w.idx(x2, y2)] != 0 {
		return false
	}
	if w.ground(x, y) == G_WATER || w.ground(x2, y2) == G_WATER {
		return false
	}
	ge.set(x, y, anchor)
	ge.set(x2, y2, O_CAR_PART)
	if table != "" {
		ge.g.conts[w.idx(x, y)] = &Container{Table: table}
	}
	return true
}

func (ge *gen) town() {
	type blk struct{ i, j int }
	central := []blk{{1, 1}, {1, 2}, {2, 1}, {2, 2}}
	var outer []blk
	for i := 0; i < 4; i++ {
		for j := 0; j < 4; j++ {
			if (i == 1 || i == 2) && (j == 1 || j == 2) {
				continue
			}
			outer = append(outer, blk{i, j})
		}
	}
	ge.r.Shuffle(len(central), func(a, b int) { central[a], central[b] = central[b], central[a] })
	ge.r.Shuffle(len(outer), func(a, b int) { outer[a], outer[b] = outer[b], outer[a] })
	kinds := map[blk]string{}
	ck := []string{"big:super", "big:hospital", "duo:comisaria+bomberos", "duo:ferreteria+farmacia"}
	for k, b := range central {
		kinds[b] = ck[k]
	}
	ok := []string{"big:escuela", "big:almacen", "duo:restaurante+caza", "duo:taller+bar"}
	for k, b := range outer {
		if k < len(ok) {
			kinds[b] = ok[k]
		} else {
			kinds[b] = "res"
		}
	}
	// orden determinista
	for i := 0; i < 4; i++ {
		for j := 0; j < 4; j++ {
			bx, by := roadsXY[i]+5, roadsXY[j]+5
			kind := kinds[blk{i, j}]
			switch {
			case kind == "res":
				ge.resBlock(bx, by)
			case kind[:3] == "big":
				ge.bigBlock(kind[4:], bx, by)
			default:
				ab := kind[4:]
				for k := 0; k < len(ab); k++ {
					if ab[k] == '+' {
						ge.duoBlock(ab[:k], ab[k+1:], bx, by)
					}
				}
			}
		}
	}
}

func (ge *gen) resBlock(bx, by int) {
	// 4 parcelas de 14x14
	for q := 0; q < 4; q++ {
		lx, ly := bx+(q%2)*14, by+(q/2)*14
		bw, bh := ge.rint(8, 11), ge.rint(7, 10)
		// lado que da a la calle
		var side int
		if ge.r.Intn(2) == 0 {
			if q/2 == 0 {
				side = 0
			} else {
				side = 2
			}
		} else {
			if q%2 == 0 {
				side = 3
			} else {
				side = 1
			}
		}
		x := lx + ge.rint(1, 14-bw-1)
		y := ly + ge.rint(1, 14-bh-1)
		switch side {
		case 0:
			y = ly + 2
		case 2:
			y = ly + 14 - bh - 2
		case 3:
			x = lx + 2
		case 1:
			x = lx + 14 - bw - 2
		}
		b := ge.makeBuilding("casa", x, y, bw, bh, side)
		ge.houses = append(ge.houses, b)
		dx, dy := ge.mainDoor(b, side)
		ge.path(dx, dy, side, 4)
		// jardín
		for k := 0; k < ge.rint(1, 4); k++ {
			tx, ty := ge.rint(lx, lx+13), ge.rint(ly, ly+13)
			i := ge.w.idx(tx, ty)
			if ge.w.Bld[i] == 0 && ge.w.Obj[i] == 0 && ge.w.Ground[i] == G_GRASS {
				// no pegado al edificio para no tapar puertas
				free := true
				for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
					if ge.w.Bld[ge.w.idx(tx+d[0], ty+d[1])] != 0 {
						free = false
					}
				}
				if free {
					o := []int{O_TREE, O_TREE, O_BUSH, O_BUSH_BERRY, O_PINE}[ge.r.Intn(5)]
					ge.set(tx, ty, o)
				}
			}
		}
		// basurero junto a la puerta
		d := [][2]int{{0, -1}, {1, 0}, {0, 1}, {-1, 0}}[side]
		tx, ty := dx+d[0]+d[1], dy+d[1]+d[0]
		if ge.w.in(tx, ty) && ge.w.Obj[ge.w.idx(tx, ty)] == 0 && ge.w.Bld[ge.w.idx(tx, ty)] == 0 && ge.r.Float64() < 0.6 {
			ge.set(tx, ty, O_TRASH)
		}
	}
}

func (ge *gen) bigBlock(typ string, bx, by int) {
	bw, bh := 24, 16
	x := bx + 2
	flip := ge.r.Intn(2) == 0
	var y, side, py0, py1 int
	if flip {
		y, side = by+28-bh-1, 0
		py0, py1 = by, y-2
	} else {
		y, side = by+1, 2
		py0, py1 = y+bh+1, by+27
	}
	b := ge.makeBuilding(typ, x, y, bw, bh, side)
	dx, dy := ge.mainDoor(b, side)
	// estacionamiento
	for yy := py0; yy <= py1; yy++ {
		for xx := bx; xx <= bx+27; xx++ {
			ge.setG(xx, yy, G_PARKING)
		}
	}
	ge.path(dx, dy, side, 1)
	ge.path(dx+1, dy, side, 1)
	n := ge.rint(3, 6)
	for k := 0; k < n; k++ {
		cx, cy := ge.rint(bx+1, bx+25), ge.rint(py0+2, py1-2)
		if absI(cx-dx) < 3 {
			continue
		}
		tb := ""
		if typ == "hospital" && k < 2 {
			tb = "ambulance"
		}
		ge.placeCar(cx, cy, true, tb)
	}
	// basureros
	ge.set(bx+27, py0+1, O_TRASH)
	ge.set(bx, py1-1, O_TRASH)
}

func (ge *gen) duoBlock(ta, tb string, bx, by int) {
	for k, typ := range []string{ta, tb} {
		bw, bh := ge.rint(15, 19), ge.rint(9, 10)
		x := bx + ge.rint(1, 3)
		var y, side int
		if k == 0 {
			y, side = by+2, 0
		} else {
			y, side = by+28-bh-2, 2
		}
		b := ge.makeBuilding(typ, x, y, bw, bh, side)
		dx, dy := ge.mainDoor(b, side)
		ge.path(dx, dy, side, 3)
		// estacionamiento lateral
		for yy := y; yy < y+bh; yy++ {
			for xx := x + bw + 1; xx <= bx+27; xx++ {
				ge.setG(xx, yy, G_PARKING)
			}
		}
		table := ""
		if typ == "comisaria" {
			table = "police_car"
		}
		for c := 0; c < ge.rint(1, 2); c++ {
			ge.placeCar(ge.rint(x+bw+2, bx+26), y+1+c*4, true, table)
		}
		if ge.r.Float64() < 0.7 {
			ge.set(x+bw+1, y+bh-1, O_TRASH)
		}
	}
}

func (ge *gen) farm() {
	w := ge.w
	ge.reserve(18, 160, 55, 202)
	for y := 162; y <= 200; y++ {
		for x := 20; x <= 54; x++ {
			if w.Ground[w.idx(x, y)] != G_WATER {
				ge.setG(x, y, G_GRASS)
			}
		}
	}
	b := ge.makeBuilding("granja", 23, 166, 11, 9, 2)
	dx, dy := ge.mainDoor(b, 2)
	ge.path(dx, dy, 2, 2)
	ge.makeBuilding("granero", 40, 165, 11, 9, 2)
	ge.set(36, 178, O_WELL)
	ge.set(38, 176, O_HAY)
	ge.set(39, 176, O_HAY)
	// camino de tierra hasta el pueblo
	for x := 30; x <= 54; x++ {
		ge.setG(x, 179, G_DIRT)
		ge.setG(x, 180, G_DIRT)
	}
	vegs := []string{"zanahoria", "papa", "tomate", "repollo"}
	for f := 0; f < 2; f++ {
		fx := 23 + f*16
		for y := 184; y <= 197; y++ {
			for x := fx; x <= fx+12; x++ {
				ge.setG(x, y, G_FIELD)
				if (x-fx)%2 == 0 && y%2 == 0 {
					p := ge.r.Float64()
					veg := vegs[(x-fx)/2%4]
					i := w.idx(x, y)
					switch {
					case p < 0.35:
						w.Obj[i] = O_CROP3
						ge.g.tes[i] = &TileEnt{Crop: veg, Growth: 1, Water: 0.5}
					case p < 0.5:
						w.Obj[i] = O_CROP2
						ge.g.tes[i] = &TileEnt{Crop: veg, Growth: 0.6, Water: 0.5}
					}
				}
			}
		}
	}
	// vallas decorativas
	for x := 22; x <= 52; x++ {
		if x%5 != 0 {
			ge.set(x, 199, O_FENCE_WOOD)
		}
	}
}

func (ge *gen) lakeCabin(lx, ly int) {
	w := ge.w
	// busca la orilla este del lago
	x := lx
	for x < 80 && (w.ground(x, ly) == G_WATER || w.ground(x, ly) == G_SAND) {
		x++
	}
	b := ge.makeBuilding("pesca", x+3, ly-3, 8, 7, 3)
	_, dy := ge.mainDoor(b, 3)
	// muelle
	for xx := x + 2; xx >= x-7; xx-- {
		ge.setG(xx, dy, G_WOOD)
		ge.set(xx, dy, 0)
	}
	ge.reserve(x-8, ly-6, x+14, ly+6)
}

func (ge *gen) militaryBase() {
	w := ge.w
	x0, y0, x1, y1 := 204, 9, 236, 45
	ge.reserve(x0-2, y0-2, x1+2, y1+2)
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			i := w.idx(x, y)
			w.Ground[i] = G_CONCRETE
			w.Obj[i] = 0
			if x == x0 || x == x1 || y == y0 || y == y1 {
				w.Obj[i] = O_FENCE_METAL
			}
		}
	}
	// portón
	for y := 26; y <= 29; y++ {
		ge.set(x0, y, 0)
		ge.setG(x0, y, G_ROAD)
	}
	ge.makeBuilding("cuartel", 208, 12, 15, 10, 2)
	ge.makeBuilding("armeria", 226, 12, 9, 8, 2)
	ge.makeBuilding("enfermeria", 208, 34, 11, 9, 0)
	ge.makeBuilding("hangar", 221, 34, 14, 10, 0)
	// patio
	ge.placeCar(212, 27, false, "milcrate")
	ge.placeCar(220, 25, false, "milcrate")
	ge.placeCar(228, 29, true, "")
	for _, p := range [][2]int{{216, 30}, {217, 30}, {231, 24}, {224, 28}} {
		ge.set(p[0], p[1], O_MILCRATE)
	}
	ge.set(232, 31, O_BARREL)
	ge.set(233, 31, O_BARREL)
	for k := 0; k < 22; k++ {
		zx, zy := ge.rint(x0+1, x1-1), ge.rint(y0+1, y1-1)
		if !w.solid(zx, zy) && w.Bld[w.idx(zx, zy)] == 0 {
			ge.g.addZombie(float64(zx)+0.5, float64(zy)+0.5, ZT_SOLDIER)
		}
	}
}

func (ge *gen) gasStation() {
	ge.reserve(210, 107, 230, 123)
	for y := 108; y <= 123; y++ {
		for x := 211; x <= 229; x++ {
			ge.setG(x, y, G_PARKING)
			ge.set(x, y, 0)
		}
	}
	b := ge.makeBuilding("gasolinera", 215, 109, 10, 7, 2)
	dx, dy := ge.mainDoor(b, 2)
	ge.path(dx, dy, 2, 1)
	ge.set(217, 120, O_GASPUMP)
	ge.set(222, 120, O_GASPUMP)
	ge.placeCar(213, 118, true, "")
	ge.placeCar(226, 117, true, "")
	ge.set(226, 110, O_TRASH)
	for k := 0; k < 5; k++ {
		ge.g.addZombie(float64(ge.rint(212, 228))+0.5, float64(ge.rint(117, 122))+0.5, ZT_NORMAL)
	}
}

func (ge *gen) checkpoint() {
	// control militar en la carretera sur
	for _, x := range []int{121, 122, 123, 128, 129, 130} {
		ge.set(x, 218, O_FENCE_METAL)
	}
	ge.set(124, 218, O_FENCE_METAL)
	ge.set(122, 216, O_MILCRATE)
	ge.set(129, 216, O_MILCRATE)
	ge.set(129, 220, O_MILCRATE)
	ge.set(121, 220, O_BARREL)
	ge.placeCar(126, 213, true, "milcrate")
	ge.placeCar(125, 221, true, "police_car")
	ge.reserve(118, 210, 133, 225)
	for k := 0; k < 8; k++ {
		zx, zy := ge.rint(120, 131), ge.rint(211, 224)
		if !ge.w.solid(zx, zy) {
			ge.g.addZombie(float64(zx)+0.5, float64(zy)+0.5, ZT_SOLDIER)
		}
	}
}

func (ge *gen) huntCabin() {
	w := ge.w
	cx, cy := 200, 207
	for y := cy - 14; y <= cy+14; y++ {
		for x := cx - 14; x <= cx+14; x++ {
			if w.in(x, y) && math.Hypot(float64(x-cx), float64(y-cy)) < 14 && y > 202 {
				ge.setG(x, y, G_FOREST)
			}
		}
	}
	b := ge.makeBuilding("cabana", cx-4, cy-3, 8, 7, 0)
	dx, dy := ge.mainDoor(b, 0)
	ge.path(dx, dy, 0, 1)
	ge.set(cx+5, cy-2, O_FIRE_OFF)
	ge.g.tes[w.idx(cx+5, cy-2)] = &TileEnt{Fuel: 120}
}

func (ge *gen) camp() {
	w := ge.w
	cx, cy := 40, 108
	ge.reserve(cx-6, cy-6, cx+6, cy+6)
	for y := cy - 5; y <= cy+5; y++ {
		for x := cx - 5; x <= cx+5; x++ {
			if math.Hypot(float64(x-cx), float64(y-cy)) < 5.2 && w.ground(x, y) != G_WATER {
				ge.setG(x, y, G_DIRT)
				ge.set(x, y, 0)
			}
		}
	}
	ge.set(cx-3, cy-2, O_TENT)
	ge.set(cx+3, cy-2, O_TENT)
	ge.set(cx, cy+3, O_TENT)
	ge.set(cx, cy, O_FIRE_OFF)
	ge.g.tes[w.idx(cx, cy)] = &TileEnt{Fuel: 90}
	ge.set(cx-1, cy-4, O_ROCK)
	for k := 0; k < 4; k++ {
		ge.g.addZombie(float64(cx+ge.rint(-4, 4))+0.5, float64(cy+ge.rint(-4, 4))+0.5, ZT_NORMAL)
	}
}

func (ge *gen) roadCars() {
	w := ge.w
	placed := 0
	for try := 0; try < 600 && placed < 55; try++ {
		x, y := ge.rint(4, w.W-5), ge.rint(4, w.H-5)
		gr := w.ground(x, y)
		if gr != G_ROAD && gr != G_ROADLV && gr != G_ROADLH {
			continue
		}
		// orientación según la vía: mira el asfalto vecino
		vert := w.ground(x, y-2) != G_GRASS && w.ground(x, y+2) != G_GRASS && isRoad(w.ground(x, y-2)) && isRoad(w.ground(x, y+2))
		horiz := isRoad(w.ground(x-2, y)) && isRoad(w.ground(x+2, y))
		if vert && horiz {
			continue // cruce
		}
		if !isRoad(w.ground(x+1, y)) && !isRoad(w.ground(x, y+1)) {
			continue
		}
		// no bloquear: deja siempre libres los vecinos laterales
		if ge.placeCar(x, y, vert, "") {
			placed++
		}
	}
}

func isRoad(g int) bool { return g == G_ROAD || g == G_ROADLV || g == G_ROADLH }

func (ge *gen) pickSpawn() {
	w := ge.w
	if len(ge.houses) == 0 {
		w.SpawnX, w.SpawnY = 120, 120
		return
	}
	// casa de inicio: una del borde del pueblo
	best := ge.houses[0]
	bestD := -1.0
	for _, b := range ge.houses {
		d := math.Hypot(float64(b.X)-124, float64(b.Y)-124) + ge.r.Float64()*30
		if d > bestD {
			bestD = d
			best = b
		}
	}
	b := best
	b.Alarm = false
	b.Name = "Casa (refugio inicial)"
	// desbloquear puertas
	for y := b.Y; y < b.Y+b.H; y++ {
		for x := b.X; x < b.X+b.W; x++ {
			if w.obj(x, y) == O_DOOR_LOCKED {
				ge.set(x, y, O_DOOR)
			}
		}
	}
	for try := 0; try < 400; try++ {
		x, y := ge.rint(b.X+1, b.X+b.W-2), ge.rint(b.Y+1, b.Y+b.H-2)
		if w.obj(x, y) == 0 {
			w.SpawnX, w.SpawnY = float64(x)+0.5, float64(y)+0.5
			break
		}
	}
	// limpia de zombis los alrededores
	var keep []*Zombie
	for _, z := range ge.g.zombies {
		if math.Hypot(z.X-w.SpawnX, z.Y-w.SpawnY) > 17 {
			keep = append(keep, z)
		}
	}
	ge.g.zombies = keep
}

func (ge *gen) outdoorZombies() {
	w := ge.w
	add := func(n, x0, y0, x1, y1 int) {
		for k := 0; k < n; k++ {
			for try := 0; try < 30; try++ {
				x, y := ge.rint(x0, x1), ge.rint(y0, y1)
				if w.solid(x, y) || w.Bld[w.idx(x, y)] != 0 {
					continue
				}
				if math.Hypot(float64(x)-w.SpawnX, float64(y)-w.SpawnY) < 20 {
					continue
				}
				t := ZT_NORMAL
				p := ge.r.Float64()
				if p < 0.03 {
					t = ZT_RUNNER
				} else if p < 0.06 {
					t = ZT_FAT
				}
				ge.g.addZombie(float64(x)+0.5, float64(y)+0.5, t)
				break
			}
		}
	}
	add(180, 52, 52, 199, 199)
	add(60, 4, 4, w.W-5, w.H-5)
	add(6, 22, 164, 54, 198)
}
