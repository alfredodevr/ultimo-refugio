package main

import (
	"encoding/binary"
	"fmt"
	"math"
	"math/rand"
	"sort"
	"strings"
	"sync"
	"time"
)

// ---------------------------------------------------------------------------
// Tipos principales
// ---------------------------------------------------------------------------

type Item struct {
	ID string  `json:"id"`
	N  int     `json:"n"`
	D  int     `json:"d,omitempty"` // durabilidad / batería
	L  int     `json:"l,omitempty"` // balas cargadas
	X  float64 `json:"x,omitempty"` // minuto de juego en que se pudre
}

type Container struct {
	Items []*Item `json:"it"`
	Table string  `json:"tb,omitempty"`
	Extra []*Item `json:"ex,omitempty"`
	Gen   bool    `json:"g,omitempty"`
	Name  string  `json:"nm,omitempty"`
}

type TileEnt struct {
	Crop   string  `json:"c,omitempty"`
	Growth float64 `json:"gr,omitempty"`
	Water  float64 `json:"w,omitempty"`
	Fuel   float64 `json:"f,omitempty"`
	Amount float64 `json:"a,omitempty"`
	HP     float64 `json:"hp,omitempty"`
	Uses   int     `json:"u,omitempty"`
	Regrow float64 `json:"rg,omitempty"`
	Prev   int     `json:"pv,omitempty"`
}

type Action struct {
	Kind  string
	T     float64
	Dur   float64
	Tile  int
	Still bool
	X, Y  float64
	N     int
}

type Player struct {
	ID      int                `json:"id"`
	Name    string             `json:"name"`
	Look    int                `json:"look"`
	X       float64            `json:"x"`
	Y       float64            `json:"y"`
	A       float64            `json:"a"`
	HP      float64            `json:"hp"`
	Hunger  float64            `json:"hu"`
	Thirst  float64            `json:"th"`
	Fatigue float64            `json:"fa"`
	Stamina float64            `json:"st"`
	Bleed   float64            `json:"bl"`
	Wound   float64            `json:"wo"`
	WClean  bool               `json:"wc"`
	WDirty  bool               `json:"wd"`
	Bitten  bool               `json:"bit"`
	Infect  float64            `json:"inf"`
	Virus   float64            `json:"vir"`
	Sick    float64            `json:"sick"`
	Inv     []*Item            `json:"inv"`
	Weapon  *Item              `json:"wp"`
	Armor   *Item              `json:"ar"`
	Bag     *Item              `json:"bag"`
	Skills  map[string]float64 `json:"sk"`
	Alive   bool               `json:"alive"`
	Kills   int                `json:"kills"`
	Born    float64            `json:"born"`
	DiedAt  float64            `json:"died"`
	Cause   string             `json:"cause"`
	Flash   bool               `json:"flash"`

	Sleeping bool `json:"-"`
	Move     int  `json:"-"`
	conn     *Client
	atkCD    float64
	openCont int
	action   *Action
	stepT    float64
	swing    float64
	invDirty bool
	hintTree float64
	god      bool
	flow     *Flow
}

type Ev struct {
	X, Y   float64
	Global bool
	D      []interface{}
}

type Fire struct {
	X, Y int
	T    float64
}
type Lure struct {
	X, Y float64
	T    float64
	R    float64
	Snd  string
	tick float64
}
type Bomb struct {
	X, Y, T, R, Dmg float64
	By              *Player
}

type Heli struct {
	X, Y   float64
	T      float64
	Target int
}

type Game struct {
	mu      sync.Mutex
	w       *World
	Seed    int64
	Time    float64 // minutos de juego desde el día 1 a las 00:00
	conts   map[int]*Container
	tes     map[int]*TileEnt
	zombies []*Zombie
	players map[string]*Player
	nextPID int
	nextZID int
	clients map[*Client]bool
	rng     *rand.Rand

	events      []Ev
	tileChanges [][2]int
	contDirty   map[int]bool

	Rain      bool
	RainUntil float64
	PowerOff  float64
	WaterOff  float64
	powerMsg  bool
	waterMsg  bool
	HordeAt   float64
	HeliAt    float64
	heli      *Heli
	fires     []*Fire
	bombs     []*Bomb
	lures     []*Lure
	InitialZ  int
	Kills     int
	Over      bool
	overInfo  map[string]interface{}

	lastHour    int
	tick        int
	secAcc      float64
	saveAcc     float64
	timeScale   float64
	dev         bool
	zgrid       map[int][]*Zombie
	lastSeen    time.Time // última vez con clientes conectados
	everConn    bool
	rosterDirty bool
	savePath    string
}

func newGame(seed int64, dev bool) *Game {
	g := &Game{dev: dev}
	g.clients = map[*Client]bool{}
	g.reset(seed)
	return g
}

// reset crea un mundo nuevo.
func (g *Game) reset(seed int64) {
	g.Seed = seed
	g.rng = rand.New(rand.NewSource(seed ^ 0x5EED))
	g.players = map[string]*Player{}
	g.nextPID = 1
	g.nextZID = 1
	g.events = nil
	g.tileChanges = nil
	g.contDirty = map[int]bool{}
	g.fires, g.lures, g.heli = nil, nil, nil
	g.Rain = false
	g.Over = false
	g.overInfo = nil
	g.Kills = 0
	g.Time = 8 * 60
	g.lastHour = int(g.Time / 60)
	g.generate(seed)
	g.InitialZ = len(g.zombies)
	g.PowerOff = float64(3+g.rng.Intn(4))*1440 + float64(g.rng.Intn(1440))
	g.WaterOff = float64(3+g.rng.Intn(4))*1440 + float64(g.rng.Intn(1440))
	g.powerMsg, g.waterMsg = false, false
	g.HordeAt = 0
	g.HeliAt = float64(1+g.rng.Intn(2))*1440 + float64(9+g.rng.Intn(8))*60
	g.timeScale = 1
}

func (g *Game) day() int      { return int(g.Time/1440) + 1 }
func (g *Game) hour() float64 { return math.Mod(g.Time, 1440) / 60 }
func (g *Game) isNight() bool { h := g.hour(); return h >= 21 || h < 5.5 }
func (g *Game) powerOn() bool { return g.Time < g.PowerOff }
func (g *Game) waterOn() bool { return g.Time < g.WaterOff }

func r2(v float64) float64 { return math.Round(v*100) / 100 }

func clamp(v, a, b float64) float64 {
	if v < a {
		return a
	}
	if v > b {
		return b
	}
	return v
}

// --- eventos y mensajes ----------------------------------------------------

func (g *Game) ev(x, y float64, d ...interface{}) {
	g.events = append(g.events, Ev{X: x, Y: y, D: d})
}
func (g *Game) evGlobal(d ...interface{}) {
	g.events = append(g.events, Ev{Global: true, D: d})
}

// msg envía un mensaje al registro de un jugador. kind: "", "good", "bad", "warn"
func (g *Game) msg(p *Player, kind, s string) {
	if p != nil && p.conn != nil {
		p.conn.sendJSON(map[string]interface{}{"t": "msg", "k": kind, "s": s})
	}
}
func (g *Game) broadcastMsg(kind, s string) {
	for c := range g.clients {
		c.sendJSON(map[string]interface{}{"t": "msg", "k": kind, "s": s})
	}
}
func (g *Game) broadcast(v interface{}) {
	for c := range g.clients {
		c.sendJSON(v)
	}
}

// --- mundo --------------------------------------------------------------------

func (g *Game) setObj(i, o int) {
	if int(g.w.Obj[i]) == o {
		return
	}
	g.w.Obj[i] = uint8(o)
	g.tileChanges = append(g.tileChanges, [2]int{i, o})
	if te := g.tes[i]; te != nil {
		te.HP = 0
	}
}

func (g *Game) te(i int) *TileEnt {
	t := g.tes[i]
	if t == nil {
		t = &TileEnt{}
		g.tes[i] = t
	}
	return t
}

func (g *Game) tileHP(i int) float64 {
	if te := g.tes[i]; te != nil && te.HP > 0 {
		return te.HP
	}
	return float64(objDefs[g.w.Obj[i]].HP)
}

func (g *Game) buildingAt(i int) *Building {
	b := int(g.w.Bld[i])
	if b == 0 || b > len(g.w.Buildings) {
		return nil
	}
	return g.w.Buildings[b-1]
}

// damageTile daña una estructura rompible. Devuelve true si se rompió.
func (g *Game) damageTile(i int, dmg float64, by *Player) bool {
	o := int(g.w.Obj[i])
	def := &objDefs[o]
	if def.HP <= 0 {
		return false
	}
	hp := g.tileHP(i) - dmg
	x, y := float64(i%g.w.W)+0.5, float64(i/g.w.W)+0.5
	if hp > 0 {
		g.te(i).HP = hp
		return false
	}
	switch o {
	case O_WINDOW, O_WINDOW_BARR:
		g.setObj(i, O_WINDOW_BROKEN)
		g.ev(x, y, "snd", "glass", r2(x), r2(y))
	case O_TREE, O_PINE:
		g.setObj(i, O_NONE)
		g.ev(x, y, "snd", "tree", r2(x), r2(y))
		drops := []*Item{{ID: "tronco", N: 2}, {ID: "palo", N: 2 + g.rng.Intn(2)}}
		if by != nil {
			for _, it := range drops {
				g.giveOrDrop(by, it)
			}
			g.addXP(by, "supervivencia", 6)
		}
	case O_CHEST:
		c := g.conts[i]
		g.setObj(i, O_NONE)
		delete(g.conts, i)
		if c != nil && len(c.Items) > 0 {
			g.conts[i] = &Container{Items: c.Items, Gen: true}
			g.setObj(i, O_PILE)
		}
		g.ev(x, y, "snd", "break", r2(x), r2(y))
	default:
		g.setObj(i, O_NONE)
		g.ev(x, y, "snd", "break", r2(x), r2(y))
	}
	if te := g.tes[i]; te != nil {
		te.HP = 0
		te.Prev = 0
	}
	if by != nil && (isDoor(o) || o == O_WINDOW) {
		if b := g.buildingAt(i); b != nil {
			g.triggerAlarm(b)
		}
	}
	return true
}

func (g *Game) triggerAlarm(b *Building) {
	if !b.Alarm || !g.powerOn() {
		return
	}
	b.Alarm = false
	x, y := float64(b.X)+float64(b.W)/2, float64(b.Y)+float64(b.H)/2
	g.lures = append(g.lures, &Lure{X: x, Y: y, T: 35, R: 48, Snd: "alarm"})
	for _, p := range g.players {
		if p.conn != nil && math.Hypot(p.X-x, p.Y-y) < 40 {
			g.msg(p, "bad", "¡Ha saltado la alarma del edificio! Atraerá a todos los zombis de la zona.")
		}
	}
}

// --- contenedores ----------------------------------------------------------

func (g *Game) newItem(id string, n int) *Item {
	def := items[id]
	it := &Item{ID: id, N: n}
	if def == nil {
		return it
	}
	if def.Dur > 0 {
		it.D = def.Dur
	}
	return it
}

func (g *Game) rollTable(name string, fridge bool) []*Item {
	t := lootTables[name]
	var out []*Item
	if t == nil || len(t.E) == 0 {
		return out
	}
	if g.rng.Float64() < t.Empty {
		return out
	}
	total := 0.0
	for _, e := range t.E {
		total += e.Wt
	}
	n := t.Min
	if t.Max > t.Min {
		n += g.rng.Intn(t.Max - t.Min + 1)
	}
	for k := 0; k < n; k++ {
		r := g.rng.Float64() * total
		for _, e := range t.E {
			r -= e.Wt
			if r <= 0 {
				cnt := e.Min
				if e.Max > e.Min {
					cnt += g.rng.Intn(e.Max - e.Min + 1)
				}
				def := items[e.Item]
				if def == nil {
					break
				}
				if def.Stack <= 1 {
					for c := 0; c < cnt; c++ {
						it := g.newItem(e.Item, 1)
						if def.Dur > 0 {
							it.D = int(float64(def.Dur) * (0.45 + g.rng.Float64()*0.55))
						}
						if def.Cat == "gun" {
							it.L = g.rng.Intn(def.Mag/2 + 1)
						}
						out = append(out, it)
					}
				} else {
					it := g.newItem(e.Item, cnt)
					if def.Perish > 0 {
						base := 0.0
						if fridge {
							base = math.Min(g.Time, g.PowerOff)
						}
						it.X = math.Floor((base+def.Perish*1440*(0.7+g.rng.Float64()*0.9))/1440)*1440 + 1
					}
					out = addStack(out, it)
				}
				break
			}
		}
	}
	return out
}

// addStack fusiona un ítem en una lista respetando los máximos por pila.
func addStack(list []*Item, it *Item) []*Item {
	def := items[it.ID]
	if def == nil {
		return append(list, it)
	}
	if def.Stack > 1 {
		for _, o := range list {
			if o.ID == it.ID && o.X == it.X && o.N < def.Stack {
				m := def.Stack - o.N
				if m > it.N {
					m = it.N
				}
				o.N += m
				it.N -= m
				if it.N <= 0 {
					return list
				}
			}
		}
		for it.N > def.Stack {
			list = append(list, &Item{ID: it.ID, N: def.Stack, X: it.X})
			it.N -= def.Stack
		}
	}
	return append(list, it)
}

// container devuelve el contenedor de una casilla generando su botín si hace falta.
func (g *Game) container(i int) *Container {
	o := int(g.w.Obj[i])
	def := &objDefs[o]
	if def.Cont == "" {
		return nil
	}
	c := g.conts[i]
	if c == nil {
		c = &Container{}
		g.conts[i] = c
	}
	if !c.Gen {
		c.Gen = true
		table := c.Table
		if table == "" {
			table = def.Cont
			if b := g.buildingAt(i); b != nil {
				if bt := btypes[b.Type]; bt != nil && bt.Loot != nil {
					if t, ok := bt.Loot[o]; ok {
						table = t
					}
				}
			}
		}
		c.Items = g.rollTable(table, o == O_FRIDGE || o == O_FREEZER)
		for _, e := range c.Extra {
			it := g.newItem(e.ID, e.N)
			if d := items[e.ID]; d != nil && d.Cat == "gun" {
				it.L = d.Mag
			}
			c.Items = addStack(c.Items, it)
		}
		c.Extra = nil
	}
	return c
}

func (g *Game) contName(i int) string {
	if c := g.conts[i]; c != nil && c.Name != "" {
		return c.Name
	}
	return objDefs[g.w.Obj[i]].Name
}

func contWeight(list []*Item) float64 {
	w := 0.0
	for _, it := range list {
		if d := items[it.ID]; d != nil {
			w += d.W * float64(it.N)
		}
	}
	return w
}

func (g *Game) sendCont(i int) {
	c := g.conts[i]
	for _, p := range g.players {
		if p.conn == nil || p.openCont != i {
			continue
		}
		if c == nil || objDefs[g.w.Obj[i]].Cont == "" {
			p.openCont = -1
			p.conn.sendJSON(map[string]interface{}{"t": "cont", "close": true})
			continue
		}
		its := c.Items
		if its == nil {
			its = []*Item{}
		}
		p.conn.sendJSON(map[string]interface{}{"t": "cont", "i": i, "name": g.contName(i), "items": its,
			"cap": objDefs[g.w.Obj[i]].Cap, "wt": r2(contWeight(c.Items))})
	}
}

// dropAt deja ítems en el suelo cerca de (x,y).
func (g *Game) dropAt(x, y float64, list []*Item, corpse string) {
	if len(list) == 0 {
		return
	}
	tx, ty := int(x), int(y)
	best := -1
	for r := 0; r <= 3 && best < 0; r++ {
		for dy := -r; dy <= r && best < 0; dy++ {
			for dx := -r; dx <= r && best < 0; dx++ {
				nx, ny := tx+dx, ty+dy
				if !g.w.in(nx, ny) || g.w.ground(nx, ny) == G_WATER {
					continue
				}
				i := g.w.idx(nx, ny)
				o := int(g.w.Obj[i])
				if o == O_NONE || (o == O_PILE && corpse == "") {
					best = i
				}
			}
		}
	}
	if best < 0 {
		return
	}
	c := g.conts[best]
	if c == nil || g.w.Obj[best] == O_NONE {
		c = &Container{Gen: true}
		g.conts[best] = c
	}
	for _, it := range list {
		c.Items = addStack(c.Items, it)
	}
	if corpse != "" {
		c.Name = corpse
		g.setObj(best, O_CORPSE)
	} else {
		g.setObj(best, O_PILE)
	}
	g.contDirty[best] = true
}

// cleanCont elimina pilas vacías.
func (g *Game) cleanCont(i int) {
	o := int(g.w.Obj[i])
	if o == O_PILE || o == O_CORPSE {
		if c := g.conts[i]; c == nil || len(c.Items) == 0 {
			delete(g.conts, i)
			g.setObj(i, O_NONE)
		}
	}
}

// --- bucle principal -----------------------------------------------------------

const TICK = 0.05

func (g *Game) loop() {
	tk := time.NewTicker(time.Duration(TICK*1000) * time.Millisecond)
	defer tk.Stop()
	for range tk.C {
		g.mu.Lock()
		g.step(TICK)
		g.mu.Unlock()
	}
}

func (g *Game) connectedAlive() (n, sleeping int) {
	for _, p := range g.players {
		if p.conn != nil && p.Alive {
			n++
			if p.Sleeping {
				sleeping++
			}
		}
	}
	return
}

func (g *Game) step(dt float64) {
	g.tick++
	if len(g.clients) == 0 {
		return // el mundo se pausa si no hay nadie conectado
	}
	g.lastSeen = time.Now()
	nJoined := 0
	for _, p := range g.players {
		if p.conn != nil {
			nJoined++
		}
	}
	if nJoined > 0 && !g.Over {
		n, sl := g.connectedAlive()
		g.timeScale = 1
		if n > 0 && sl == n {
			g.timeScale = 14
		} else if n == 0 {
			g.timeScale = 30
		}
		gm := dt * g.timeScale
		g.Time += gm
		for _, p := range g.players {
			if p.conn != nil {
				g.updatePlayer(p, dt, gm)
			}
		}
		g.updateZombies(dt)
		g.updateFires(dt)
		g.updateBombs(dt)
		g.secAcc += dt
		if g.secAcc >= 1 {
			g.secAcc -= 1
			g.everySecond(gm / dt)
		}
		h := int(g.Time / 60)
		for g.lastHour < h {
			g.lastHour++
			g.hourly(g.lastHour)
		}
		g.checkGameOver()
		g.saveAcc += dt
		if g.saveAcc > 90 {
			g.saveAcc = 0
			g.save()
		}
	}
	// red
	if len(g.tileChanges) > 0 {
		g.broadcast(map[string]interface{}{"t": "tiles", "c": g.tileChanges})
		g.tileChanges = nil
	}
	for i := range g.contDirty {
		g.cleanCont(i)
		g.sendCont(i)
	}
	if len(g.contDirty) > 0 {
		g.contDirty = map[int]bool{}
	}
	if g.rosterDirty {
		g.rosterDirty = false
		g.sendRoster()
	}
	for _, p := range g.players {
		if p.conn != nil && p.invDirty {
			p.invDirty = false
			g.sendInv(p)
		}
	}
	// instantáneas a 20 Hz: el cliente interpola entre ellas con un pequeño retardo fijo
	g.sendSnapshots()
	if g.tick%5 == 0 {
		for _, p := range g.players {
			if p.conn != nil {
				g.sendMe(p)
			}
		}
	}
}

func (g *Game) everySecond(scale float64) {
	// señuelos y alarmas
	keep := g.lures[:0]
	for _, l := range g.lures {
		l.T -= 1
		g.noise(l.X, l.Y, l.R, nil)
		g.ev(l.X, l.Y, "snd", l.Snd, r2(l.X), r2(l.Y))
		if l.T > 0 {
			keep = append(keep, l)
		}
	}
	g.lures = keep
	// helicóptero
	if g.heli != nil {
		h := g.heli
		h.T -= 1
		var tp *Player
		for _, p := range g.players {
			if p.ID == h.Target && p.Alive {
				tp = p
			}
		}
		if tp == nil || h.T <= 0 {
			g.heli = nil
		} else {
			g.noise(h.X, h.Y, 60, nil)
		}
	}
	// fogatas
	for i, te := range g.tes {
		if g.w.Obj[i] == O_FIRE_ON {
			te.Fuel -= scale / 60 * 1
			if te.Fuel <= 0 {
				te.Fuel = 0
				g.setObj(i, O_FIRE_OFF)
			}
		}
	}
	// linternas y ruido de pasos
	for _, p := range g.players {
		if p.conn == nil || !p.Alive {
			continue
		}
		if p.Flash {
			fl := findItem(p.Inv, "linterna", true)
			if fl == nil {
				p.Flash = false
				g.rosterDirty = true
			} else {
				if g.rng.Float64() < 0.085 {
					fl.D--
					p.invDirty = true
				}
				if fl.D <= 0 {
					fl.D = 0
					p.Flash = false
					g.rosterDirty = true
					g.msg(p, "warn", "La linterna se ha quedado sin pilas.")
				}
			}
		}
		// alejarse del contenedor lo cierra
		if p.openCont >= 0 {
			cx, cy := float64(p.openCont%g.w.W)+0.5, float64(p.openCont/g.w.W)+0.5
			if math.Hypot(p.X-cx, p.Y-cy) > 2.8 {
				p.openCont = -1
				p.conn.sendJSON(map[string]interface{}{"t": "cont", "close": true})
			}
		}
	}
	if g.Time >= g.HeliAt && g.heli == nil && g.HeliAt > 0 {
		g.startHeli()
	}
	if g.HordeAt > 0 && g.Time >= g.HordeAt {
		g.HordeAt = 0
		g.spawnHorde()
	}
	if !g.powerMsg && !g.powerOn() {
		g.powerMsg = true
		g.broadcastMsg("bad", "⚡ Se ha ido la luz en toda la ciudad. Neveras y estufas ya no funcionan.")
		g.evGlobal("snd", "powerdown", 0, 0)
	}
	if !g.waterMsg && !g.waterOn() {
		g.waterMsg = true
		g.broadcastMsg("bad", "🚰 Se ha cortado el agua corriente. Busca pozos, colectores de lluvia o el lago.")
	}
}

func (g *Game) hourly(h int) {
	hod := h % 24
	// cultivos, arbustos y colectores
	for i, te := range g.tes {
		o := int(g.w.Obj[i])
		switch o {
		case O_CROP1, O_CROP2:
			if g.Rain {
				te.Water = 1
			}
			if te.Water > 0 {
				te.Growth += 1.0 / 54
				te.Water -= 1.0 / 30
			}
			no := O_CROP1
			if te.Growth >= 1 {
				no = O_CROP3
			} else if te.Growth >= 0.4 {
				no = O_CROP2
			}
			if no != o {
				g.setObj(i, no)
			}
		case O_BUSH:
			if te.Regrow > 0 && g.Time >= te.Regrow {
				te.Regrow = 0
				g.setObj(i, O_BUSH_BERRY)
			}
		case O_COLLECTOR:
			if g.Rain {
				te.Amount = math.Min(20, te.Amount+2.5)
			}
		}
	}
	// clima
	if g.Rain && g.Time >= g.RainUntil {
		g.Rain = false
		g.broadcastMsg("", "Ha dejado de llover.")
	} else if !g.Rain && g.rng.Float64() < 0.05 {
		g.Rain = true
		g.RainUntil = g.Time + float64(2+g.rng.Intn(5))*60
		g.broadcastMsg("", "🌧 Empieza a llover.")
	}
	g.repopulate()
	switch hod {
	case 6:
		g.broadcastMsg("good", fmt.Sprintf("☀ Amanece. Día %d.", g.day()))
		g.respawnDead()
		g.save()
	case 20:
		g.broadcastMsg("warn", "🌙 Está anocheciendo. Busca refugio.")
		d := g.day()
		if d >= 2 && g.rng.Float64() < math.Min(0.3+0.06*float64(d), 0.9) {
			g.HordeAt = g.Time + float64(60+g.rng.Intn(300))
		}
	}
}

func (g *Game) randomAlive() *Player {
	var c []*Player
	for _, p := range g.players {
		if p.conn != nil && p.Alive {
			c = append(c, p)
		}
	}
	if len(c) == 0 {
		return nil
	}
	sort.Slice(c, func(a, b int) bool { return c[a].ID < c[b].ID })
	return c[g.rng.Intn(len(c))]
}

func (g *Game) startHeli() {
	g.HeliAt = g.Time + float64(4+g.rng.Intn(4))*1440
	p := g.randomAlive()
	if p == nil {
		return
	}
	a := g.rng.Float64() * math.Pi * 2
	g.heli = &Heli{X: p.X + math.Cos(a)*70, Y: p.Y + math.Sin(a)*70, T: 80, Target: p.ID}
	g.broadcastMsg("warn", "🚁 Se oye un helicóptero sobrevolando la zona... el ruido atraerá a los zombis.")
}

func (g *Game) spawnHorde() {
	p := g.randomAlive()
	if p == nil {
		return
	}
	n, _ := g.connectedAlive()
	count := 8 + 3*g.day()
	if count > 45 {
		count = 45
	}
	count += 5 * (n - 1)
	for try := 0; try < 40; try++ {
		a := g.rng.Float64() * math.Pi * 2
		d := 34 + g.rng.Float64()*10
		cx, cy := p.X+math.Cos(a)*d, p.Y+math.Sin(a)*d
		if !g.w.in(int(cx), int(cy)) || g.w.solid(int(cx), int(cy)) || g.w.Bld[g.w.idx(int(cx), int(cy))] != 0 {
			continue
		}
		made := 0
		for k := 0; k < count*4 && made < count; k++ {
			zx, zy := cx+(g.rng.Float64()-0.5)*14, cy+(g.rng.Float64()-0.5)*14
			if !g.w.in(int(zx), int(zy)) || g.w.solid(int(zx), int(zy)) || g.w.Bld[g.w.idx(int(zx), int(zy))] != 0 {
				continue
			}
			z := g.addZombie(zx, zy, g.randomZType())
			z.State = ZS_INVEST
			z.TX, z.TY = p.X+(g.rng.Float64()-0.5)*6, p.Y+(g.rng.Float64()-0.5)*6
			z.T = 120
			made++
		}
		g.broadcastMsg("bad", "🧟 Se escuchan gemidos a lo lejos... ¡una horda se acerca!")
		g.evGlobal("snd", "horde", 0, 0)
		return
	}
}

func (g *Game) randomZType() int {
	d := float64(g.day())
	p := g.rng.Float64()
	runner := math.Min(0.03+0.012*d, 0.25)
	fat := math.Min(0.03+0.005*d, 0.12)
	if p < runner {
		return ZT_RUNNER
	}
	if p < runner+fat {
		return ZT_FAT
	}
	return ZT_NORMAL
}

func (g *Game) repopulate() {
	d := float64(g.day())
	target := int(float64(g.InitialZ) * math.Min(0.8+0.1*d, 2.6))
	if target > 1000 {
		target = 1000
	}
	need := target - len(g.zombies)
	if need <= 0 {
		return
	}
	if need > 10+int(d) {
		need = 10 + int(d)
	}
	for k := 0; k < need; k++ {
		for try := 0; try < 20; try++ {
			var x, y int
			if g.rng.Float64() < 0.65 {
				x, y = 52+g.rng.Intn(148), 52+g.rng.Intn(148)
			} else {
				x, y = 3+g.rng.Intn(g.w.W-6), 3+g.rng.Intn(g.w.H-6)
			}
			if g.w.solid(x, y) || g.w.Bld[g.w.idx(x, y)] != 0 {
				continue
			}
			far := true
			for _, p := range g.players {
				if p.Alive && math.Hypot(p.X-float64(x), p.Y-float64(y)) < 45 {
					far = false
				}
			}
			if !far {
				continue
			}
			g.addZombie(float64(x)+0.5, float64(y)+0.5, g.randomZType())
			break
		}
	}
}

func (g *Game) updateBombs(dt float64) {
	if len(g.bombs) == 0 {
		return
	}
	keep := g.bombs[:0]
	var boom []*Bomb
	for _, b := range g.bombs {
		b.T -= dt
		if b.T <= 0 {
			boom = append(boom, b)
		} else {
			keep = append(keep, b)
		}
	}
	g.bombs = keep
	for _, b := range boom {
		g.explode(b.X, b.Y, b.R, b.Dmg, b.By)
	}
}

func (g *Game) updateFires(dt float64) {
	if len(g.fires) == 0 {
		return
	}
	keep := g.fires[:0]
	for _, f := range g.fires {
		f.T -= dt
		if f.T > 0 {
			keep = append(keep, f)
		}
		for _, p := range g.players {
			if p.Alive && p.conn != nil && int(p.X) == f.X && int(p.Y) == f.Y && !p.god {
				p.HP -= 14 * dt
				if p.HP <= 0 {
					g.killPlayer(p, "quemado")
				}
			}
		}
	}
	g.fires = keep
	for _, z := range g.zombies {
		for _, f := range g.fires {
			if int(z.X) == f.X && int(z.Y) == f.Y {
				z.HP -= 30 * dt
				z.burn = 2.5
			}
		}
	}
	// los zombis en llamas siguen ardiendo un poco
	alive := g.zombies[:0]
	for _, z := range g.zombies {
		if z.burn > 0 {
			z.burn -= dt
			z.HP -= 12 * dt
		}
		if z.HP <= 0 {
			g.zombieDied(z, nil)
			continue
		}
		alive = append(alive, z)
	}
	g.zombies = alive
}

// --- fin de partida ---------------------------------------------------------

// explode: daño en área a zombis, jugadores y aberturas cercanas.
func (g *Game) explode(x, y, r, dmg float64, by *Player) {
	g.evGlobal("boom", r2(x), r2(y), r2(r))
	g.noise(x, y, r*16, nil)
	for _, z := range g.zombies {
		if z.dead {
			continue
		}
		d := math.Hypot(z.X-x, z.Y-y)
		if d > r || !g.los(x, y, z.X, z.Y) {
			continue
		}
		k := 1 - d/r
		dx, dy := (z.X-x)/(d+0.01), (z.Y-y)/(d+0.01)
		if k > 0.45 {
			z.boom = true
		}
		g.hurtZombie(z, dmg*(0.25+0.75*k), by, 1.4*k+0.4, dx, dy, false)
	}
	for _, p := range g.players {
		if !p.Alive || p.conn == nil || p.god {
			continue
		}
		d := math.Hypot(p.X-x, p.Y-y)
		if d > r || !g.los(x, y, p.X, p.Y) {
			continue
		}
		p.HP -= dmg * 0.45 * (1 - d/r) * (1 - armorOf(p)*0.5)
		p.Bleed = math.Min(1, p.Bleed+0.25)
		g.ev(p.X, p.Y, "hurt", p.ID, r2(p.X), r2(p.Y), int(dmg*0.45*(1-d/r)))
		if p.HP <= 0 {
			g.killPlayer(p, "explosión")
		}
	}
	cx, cy, ri := int(x), int(y), int(r)
	for yy := cy - ri; yy <= cy+ri; yy++ {
		for xx := cx - ri; xx <= cx+ri; xx++ {
			if !g.w.in(xx, yy) || math.Hypot(float64(xx)+0.5-x, float64(yy)+0.5-y) > r {
				continue
			}
			i := g.w.idx(xx, yy)
			o := int(g.w.Obj[i])
			if objDefs[o].HP > 0 && o != O_TREE && o != O_PINE {
				g.damageTile(i, dmg*1.5, nil)
			}
		}
	}
}

func (g *Game) checkGameOver() {
	if g.Over || len(g.players) == 0 {
		return
	}
	for _, p := range g.players {
		if p.Alive {
			return
		}
	}
	g.Over = true
	var stats []map[string]interface{}
	for _, p := range g.players {
		stats = append(stats, map[string]interface{}{"name": p.Name, "kills": p.Kills, "cause": p.Cause,
			"days": r2((p.DiedAt - p.Born) / 1440)})
	}
	sort.Slice(stats, func(a, b int) bool { return stats[a]["name"].(string) < stats[b]["name"].(string) })
	g.overInfo = map[string]interface{}{"t": "over", "day": g.day(), "kills": g.Kills, "players": stats,
		"hours": r2((g.Time - 480) / 60)}
	g.broadcast(g.overInfo)
	g.deleteSave()
}

func (g *Game) respawnDead() {
	anyAlive := false
	for _, p := range g.players {
		if p.Alive {
			anyAlive = true
		}
	}
	if !anyAlive {
		return
	}
	for _, p := range g.players {
		if !p.Alive {
			g.freshCharacter(p)
			// aparece cerca de un compañero vivo
			var mate *Player
			for _, o := range g.players {
				if o != p && o.Alive && (mate == nil || o.conn != nil) {
					mate = o
				}
			}
			if mate != nil {
				p.X, p.Y = g.safeSpotNear(mate.X, mate.Y)
			}
			g.broadcastMsg("good", fmt.Sprintf("Un nuevo superviviente se une al grupo: %s.", p.Name))
			if p.conn != nil {
				p.conn.sendJSON(map[string]interface{}{"t": "tp", "x": p.X, "y": p.Y})
			}
			p.invDirty = true
			g.rosterDirty = true
		}
	}
}

func (g *Game) safeSpotNear(x, y float64) (float64, float64) {
	for try := 0; try < 200; try++ {
		a := g.rng.Float64() * math.Pi * 2
		d := 2 + g.rng.Float64()*5
		nx, ny := x+math.Cos(a)*d, y+math.Sin(a)*d
		if !g.w.in(int(nx), int(ny)) || g.w.solid(int(nx), int(ny)) || g.w.obj(int(nx), int(ny)) != 0 {
			continue
		}
		if !g.los(x, y, nx, ny) {
			continue
		}
		return math.Floor(nx) + 0.5, math.Floor(ny) + 0.5
	}
	return x, y
}

func (g *Game) freshCharacter(p *Player) {
	p.X, p.Y = g.w.SpawnX, g.w.SpawnY
	p.HP, p.Hunger, p.Thirst, p.Fatigue, p.Stamina = 100, 85, 85, 0, 100
	p.Bleed, p.Wound, p.Infect, p.Virus, p.Sick = 0, 0, 0, 0, 0
	p.WClean, p.WDirty, p.Bitten = false, false, false
	p.Inv = []*Item{g.newItem("botella_agua", 1), g.newItem("lata_frijoles", 1), g.newItem("venda", 1)}
	p.Weapon, p.Armor, p.Bag = nil, nil, nil
	p.Skills = map[string]float64{"lucha": 0, "punteria": 0, "carpinteria": 0, "supervivencia": 0}
	p.Alive = true
	p.Kills = 0
	p.Born = g.Time
	p.Cause = ""
	p.Flash = false
	p.Sleeping = false
	p.action = nil
	p.openCont = -1
}

// --- envíos ------------------------------------------------------------------

func (g *Game) sendRoster() {
	var list []map[string]interface{}
	for _, p := range g.players {
		wid, aid, bid := "", "", ""
		if p.Weapon != nil {
			wid = p.Weapon.ID
		}
		if p.Armor != nil {
			aid = p.Armor.ID
		}
		if p.Bag != nil {
			bid = p.Bag.ID
		}
		list = append(list, map[string]interface{}{"id": p.ID, "name": p.Name, "look": p.Look, "alive": p.Alive,
			"on": p.conn != nil, "w": wid, "a": aid, "b": bid, "k": p.Kills, "fl": p.Flash})
	}
	sort.Slice(list, func(a, b int) bool { return list[a]["id"].(int) < list[b]["id"].(int) })
	g.broadcast(map[string]interface{}{"t": "roster", "pl": list})
}

func (g *Game) sendInv(p *Player) {
	p.conn.sendJSON(map[string]interface{}{"t": "inv", "inv": p.Inv, "w": p.Weapon, "a": p.Armor, "b": p.Bag})
}

func (g *Game) virusStage(p *Player) int {
	switch {
	case p.Virus <= 0:
		return 0
	case p.Virus < 10:
		return 0 // todavía oculto
	case p.Virus < 24:
		return 1
	case p.Virus < 34:
		return 2
	}
	return 3
}

func (g *Game) sendMe(p *Player) {
	m := map[string]interface{}{"t": "me", "hp": r2(p.HP), "hu": r2(p.Hunger), "th": r2(p.Thirst), "fa": r2(p.Fatigue),
		"st": r2(p.Stamina), "bl": r2(p.Bleed), "wo": r2(p.Wound), "wc": p.WClean, "wd": p.WDirty, "bit": p.Bitten,
		"inf": r2(p.Infect), "fev": g.virusStage(p), "sick": r2(p.Sick), "cap": r2(g.capacity(p)), "wt": r2(contWeight(p.Inv)),
		"spd": r2(g.speedMul(p)), "sl": p.Sleeping, "al": p.Alive, "k": p.Kills, "sk": p.Skills, "fl": p.Flash}
	if p.action != nil {
		m["act"] = map[string]interface{}{"k": p.action.Kind, "p": r2(p.action.T / p.action.Dur)}
	}
	p.conn.sendJSON(m)
}

func (g *Game) sendSnapshots() {
	type pl = []interface{}
	var plist []pl
	for _, p := range g.players {
		if p.conn == nil {
			continue
		}
		fl := 0
		if p.Alive {
			fl |= 1
		}
		if p.Sleeping {
			fl |= 2
		}
		if p.Flash {
			fl |= 4
		}
		plist = append(plist, pl{p.ID, r2(p.X), r2(p.Y), r2(p.A), p.Move, int(p.HP), fl})
	}
	world := map[string]interface{}{"rain": g.Rain, "ts": g.timeScale, "pw": g.powerOn(), "wa": g.waterOn()}
	if g.heli != nil {
		world["heli"] = []float64{r2(g.heli.X), r2(g.heli.Y)}
	}
	var fl [][]interface{}
	for _, f := range g.fires {
		fl = append(fl, []interface{}{f.X, f.Y})
	}
	for c := range g.clients {
		p := c.p
		if p == nil {
			continue
		}
		// punto de interés: el jugador, o un compañero vivo si está muerto
		fx, fy := p.X, p.Y
		if !p.Alive {
			for _, o := range g.players {
				if o.Alive && o.conn != nil {
					fx, fy = o.X, o.Y
					break
				}
			}
		}
		var zl [][]interface{}
		for _, z := range g.zombies {
			if math.Abs(z.X-fx) < 27 && math.Abs(z.Y-fy) < 27 {
				st := z.State
				if z.win != 0 && st != ZS_DOWN && st != ZS_GETUP {
					st = ZS_CLIMBVIS
				} else if z.Stun > 0 && st != ZS_DOWN && st != ZS_GETUP {
					st = ZS_STUNVIS
				}
				zl = append(zl, []interface{}{z.ID, r2(z.X), r2(z.Y), r2(z.Dir), st, z.Type, z.Var})
			}
		}
		var el [][]interface{}
		for _, e := range g.events {
			if e.Global || (math.Abs(e.X-fx) < 45 && math.Abs(e.Y-fy) < 45) {
				el = append(el, e.D)
			}
		}
		m := map[string]interface{}{"t": "s", "tm": r2(g.Time), "ts": g.tick * 50, "p": plist, "z": zl, "w": world}
		if len(el) > 0 {
			m["e"] = el
		}
		if len(fl) > 0 {
			m["f"] = fl
		}
		c.sendJSON(m)
	}
	g.events = g.events[:0]
}

func (g *Game) initMsg(p *Player) map[string]interface{} {
	bb := make([]byte, len(g.w.Bld)*2)
	for i, v := range g.w.Bld {
		binary.LittleEndian.PutUint16(bb[i*2:], v)
	}
	names := map[string]string{}
	for k, v := range skillNames {
		names[k] = v
	}
	return map[string]interface{}{
		"t": "init", "id": p.ID, "seed": g.Seed, "time": g.Time, "dev": g.dev,
		"x": p.X, "y": p.Y,
		"defs": map[string]interface{}{"items": itemList, "objs": objDefs[:], "grounds": groundKeys, "recipes": recipes,
			"skillXP": skillXP, "skillNames": names},
		"map":  map[string]interface{}{"w": g.w.W, "h": g.w.H, "g": g.w.Ground, "o": g.w.Obj, "b": bb},
		"blds": g.w.Buildings,
	}
}

// join une (o reconecta) a un jugador por nombre.
func (g *Game) join(c *Client, name string, look int) {
	name = strings.TrimSpace(name)
	if len([]rune(name)) > 16 {
		name = string([]rune(name)[:16])
	}
	if name == "" {
		name = "Superviviente"
	}
	key := strings.ToLower(name)
	p := g.players[key]
	if p == nil {
		p = &Player{ID: g.nextPID, Name: name, Look: look, openCont: -1}
		g.nextPID++
		g.freshCharacter(p)
		// separa un poco a los jugadores en el punto de inicio
		p.X, p.Y = g.safeSpotNear(g.w.SpawnX, g.w.SpawnY)
		g.players[key] = p
		g.broadcastMsg("good", fmt.Sprintf("%s se ha unido a la partida.", name))
	} else {
		if p.conn != nil && p.conn != c {
			old := p.conn
			old.p = nil
			old.sendJSON(map[string]interface{}{"t": "kick", "s": "Tu personaje se ha conectado desde otro lugar."})
		}
		p.Look = look
		g.broadcastMsg("", fmt.Sprintf("%s ha vuelto.", name))
	}
	p.conn = c
	c.p = p
	p.openCont = -1
	p.Sleeping = false
	p.action = nil
	g.everConn = true
	c.sendJSON(g.initMsg(p))
	g.sendInv(p)
	g.sendMe(p)
	g.rosterDirty = true
	if g.Over && g.overInfo != nil {
		c.sendJSON(g.overInfo)
	}
	if p.Alive {
		g.msg(p, "", fmt.Sprintf("Día %d. Sobrevive todo lo que puedas. Pulsa F1 para ver los controles.", g.day()))
	} else {
		g.msg(p, "bad", "Tu personaje ha muerto. Si algún compañero sigue vivo, llegarás como nuevo superviviente al amanecer.")
	}
}

func (g *Game) leave(c *Client) {
	delete(g.clients, c)
	if c.p != nil && c.p.conn == c {
		p := c.p
		p.conn = nil
		p.Sleeping = false
		p.action = nil
		p.Move = 0
		g.broadcastMsg("", fmt.Sprintf("%s se ha desconectado.", p.Name))
		g.rosterDirty = true
		g.save()
	}
}
