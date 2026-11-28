package main

import (
	"math"
)

const (
	ZS_IDLE = iota
	ZS_WANDER
	ZS_INVEST
	ZS_CHASE
	ZS_WINDUP
	ZS_STUNVIS  // sólo para el cliente (aturdido)
	ZS_DOWN     // derribado en el suelo
	ZS_GETUP    // levantándose
	ZS_CLIMBVIS // sólo para el cliente (arrastrándose por una ventana)
)

type Zombie struct {
	ID    int     `json:"i"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Dir   float64 `json:"d"`
	HP    float64 `json:"hp"`
	Type  int     `json:"t"`
	Var   int     `json:"v"`
	State int     `json:"s"`
	TX    float64 `json:"tx"`
	TY    float64 `json:"ty"`
	T     float64 `json:"tt"`

	Target  int     `json:"-"`
	Lost    float64 `json:"-"`
	Stun    float64 `json:"-"`
	Rec     float64 `json:"-"`
	SlowT   float64 `json:"-"`
	Sense   float64 `json:"-"`
	hitCD   float64
	stuck   float64
	burn    float64
	spikeCD float64
	lastDmg float64
	boom    bool
	sees    bool
	dead    bool
	speed   float64
	win     int     // casilla de ventana rota que está cruzando (+1), 0 = ninguna
	winFX   float64 // posición desde la que entró en la ventana
	winFY   float64
	lastX   float64
	lastY   float64
	upT     float64 // duración de la próxima vez que se levante
}

func (g *Game) addZombie(x, y float64, t int) *Zombie {
	if t < 0 || t >= len(zdefs) {
		t = ZT_NORMAL
	}
	z := &Zombie{ID: g.nextZID, X: x, Y: y, Type: t, HP: zdefs[t].HP, Var: g.rng.Intn(1000) + 1000*g.streetOutfit(),
		Dir: g.rng.Float64() * math.Pi * 2, T: g.rng.Float64() * 5, Sense: g.rng.Float64() * 0.5}
	z.lastX, z.lastY = x, y
	z.speed = zdefs[t].Speed * (0.85 + g.rng.Float64()*0.3)
	g.nextZID++
	g.zombies = append(g.zombies, z)
	return z
}

// ropa de los zombis (el cliente la dibuja según Var/1000):
// 0 civil, 1 hospital, 2 policía, 3 militar, 4 bombero, 5 obrero, 6 dependiente,
// 7 cocina/camarero, 8 estudiante, 9 granjero, 10 cazador
func (g *Game) streetOutfit() int {
	p := g.rng.Float64()
	switch {
	case p < 0.66:
		return 0
	case p < 0.76:
		return 8
	case p < 0.82:
		return 5
	case p < 0.87:
		return 6
	case p < 0.91:
		return 9
	case p < 0.94:
		return 7
	case p < 0.96:
		return 1
	case p < 0.98:
		return 10
	}
	return 4
}

// outfitFor: ropa típica de quien estaba en un edificio de ese tipo
func (g *Game) outfitFor(btype string) int {
	r := g.rng.Float64()
	pick := func(a, b int, pa float64) int {
		if r < pa {
			return a
		}
		return b
	}
	switch btype {
	case "hospital", "enfermeria":
		return pick(1, g.streetOutfit(), 0.8)
	case "farmacia":
		return pick(1, 6, 0.45)
	case "comisaria":
		return pick(2, 0, 0.75)
	case "bomberos":
		return pick(4, 0, 0.8)
	case "cuartel", "armeria", "hangar":
		return pick(3, 5, 0.8)
	case "super", "gasolinera":
		return pick(6, g.streetOutfit(), 0.45)
	case "ferreteria", "almacen", "taller":
		return pick(5, 6, 0.6)
	case "restaurante", "bar":
		return pick(7, g.streetOutfit(), 0.5)
	case "escuela":
		return pick(8, 0, 0.75)
	case "granja", "granero":
		return pick(9, 0, 0.7)
	case "caza", "cabana", "pesca":
		return pick(10, 9, 0.6)
	}
	return g.streetOutfit()
}

func (g *Game) playerByID(id int) *Player {
	for _, p := range g.players {
		if p.ID == id {
			return p
		}
	}
	return nil
}

// los: línea de visión entre dos puntos (bloquean paredes y puertas cerradas).
func (g *Game) los(x0, y0, x1, y1 float64) bool {
	dx, dy := x1-x0, y1-y0
	d := math.Hypot(dx, dy)
	n := int(d/0.35) + 1
	for k := 1; k < n; k++ {
		t := float64(k) / float64(n)
		if g.w.opaque(int(x0+dx*t), int(y0+dy*t)) {
			return false
		}
	}
	return true
}

// noise atrae a los zombis que lo oyen.
func (g *Game) noise(x, y, r float64, src *Player) {
	if g.Rain {
		r *= 0.8
	}
	for _, z := range g.zombies {
		if z.dead || z.State == ZS_WINDUP || z.State == ZS_DOWN || z.State == ZS_GETUP || (z.State == ZS_CHASE && z.sees) {
			continue
		}
		dx, dy := z.X-x, z.Y-y
		if math.Abs(dx) > r || math.Abs(dy) > r {
			continue
		}
		d := math.Hypot(dx, dy)
		if d > r {
			continue
		}
		if d > r*0.6 && g.rng.Float64() > 0.5 {
			continue
		}
		jit := 1 + d*0.08
		z.State = ZS_INVEST
		z.TX = x + (g.rng.Float64()-0.5)*jit
		z.TY = y + (g.rng.Float64()-0.5)*jit
		z.T = 10 + d*0.8
		z.stuck = 0
	}
}

func zBreakable(o int) bool {
	switch o {
	case O_DOOR, O_DOOR_LOCKED, O_DOOR_METAL, O_DOOR_BARR, O_WINDOW, O_WINDOW_BARR, O_WALL_LOG, O_CHEST, O_COLLECTOR:
		return true
	}
	return false
}

// zcost: coste de entrar en una casilla para el campo de flujo (-1 = imposible).
func (g *Game) zcost(x, y int) int {
	if !g.w.in(x, y) {
		return -1
	}
	i := y*g.w.W + x
	if g.w.Ground[i] == G_WATER {
		return -1
	}
	o := int(g.w.Obj[i])
	d := &objDefs[o]
	if !d.Solid {
		if d.Slow {
			return 22
		}
		return 10
	}
	switch o {
	case O_DOOR:
		return 70
	case O_DOOR_LOCKED:
		return 80
	case O_DOOR_METAL:
		return 320
	case O_WINDOW:
		return 55
	case O_DOOR_BARR, O_WINDOW_BARR:
		return 180
	case O_WALL_LOG:
		return 190
	case O_CHEST, O_COLLECTOR:
		return 130
	}
	return -1
}

// --- campo de flujo hacia cada jugador -----------------------------------------

const FR = 26
const FS = 2*FR + 1
const FINF = 65535

type Flow struct {
	ox, oy int
	d      []uint16
	heap   []uint32
}

func (f *Flow) at(x, y int) int {
	lx, ly := x-f.ox, y-f.oy
	if lx < 0 || ly < 0 || lx >= FS || ly >= FS {
		return FINF
	}
	return int(f.d[ly*FS+lx])
}

func (f *Flow) push(v uint32) {
	f.heap = append(f.heap, v)
	i := len(f.heap) - 1
	for i > 0 {
		p := (i - 1) / 2
		if f.heap[p] <= f.heap[i] {
			break
		}
		f.heap[p], f.heap[i] = f.heap[i], f.heap[p]
		i = p
	}
}
func (f *Flow) pop() uint32 {
	v := f.heap[0]
	n := len(f.heap) - 1
	f.heap[0] = f.heap[n]
	f.heap = f.heap[:n]
	i := 0
	for {
		l, r, m := 2*i+1, 2*i+2, i
		if l < n && f.heap[l] < f.heap[m] {
			m = l
		}
		if r < n && f.heap[r] < f.heap[m] {
			m = r
		}
		if m == i {
			break
		}
		f.heap[m], f.heap[i] = f.heap[i], f.heap[m]
		i = m
	}
	return v
}

var dirs8 = [8][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}}

func (g *Game) buildFlow(p *Player) {
	if p.flow == nil {
		p.flow = &Flow{d: make([]uint16, FS*FS)}
	}
	f := p.flow
	f.ox, f.oy = int(p.X)-FR, int(p.Y)-FR
	for i := range f.d {
		f.d[i] = FINF
	}
	f.heap = f.heap[:0]
	start := FR*FS + FR
	f.d[start] = 0
	f.push(uint32(start))
	for len(f.heap) > 0 {
		v := f.pop()
		dist := int(v >> 16)
		idx := int(v & 0xFFFF)
		if dist > int(f.d[idx]) {
			continue
		}
		lx, ly := idx%FS, idx/FS
		wx, wy := lx+f.ox, ly+f.oy
		for k, dd := range dirs8 {
			nx, ny := lx+dd[0], ly+dd[1]
			if nx < 0 || ny < 0 || nx >= FS || ny >= FS {
				continue
			}
			c := g.zcost(wx+dd[0], wy+dd[1])
			if c < 0 {
				continue
			}
			if k >= 4 {
				// sin atajar esquinas
				if g.w.solid(wx+dd[0], wy) || g.w.solid(wx, wy+dd[1]) {
					continue
				}
				c += 4
			}
			nd := dist + c
			if nd >= 60000 {
				continue
			}
			ni := ny*FS + nx
			if nd < int(f.d[ni]) {
				f.d[ni] = uint16(nd)
				f.push(uint32(nd)<<16 | uint32(ni))
			}
		}
	}
}

// --- movimiento ------------------------------------------------------------------

func (g *Game) zblocked(x, y float64) bool {
	const r = 0.27
	return g.w.solid(int(math.Floor(x-r)), int(math.Floor(y-r))) || g.w.solid(int(math.Floor(x+r)), int(math.Floor(y-r))) ||
		g.w.solid(int(math.Floor(x-r)), int(math.Floor(y+r))) || g.w.solid(int(math.Floor(x+r)), int(math.Floor(y+r)))
}

func (g *Game) zmove(z *Zombie, dx, dy, dist float64) bool {
	moved := false
	nx := z.X + dx*dist
	if !g.zblocked(nx, z.Y) {
		z.X = nx
		moved = math.Abs(dx) > 0.2 || moved
	}
	ny := z.Y + dy*dist
	if !g.zblocked(z.X, ny) {
		z.Y = ny
		moved = math.Abs(dy) > 0.2 || moved
	}
	return moved
}

func (g *Game) zstep(z *Zombie, tx, ty, speed, dt float64, bash bool) {
	dx, dy := tx-z.X, ty-z.Y
	d := math.Hypot(dx, dy)
	if d < 0.05 {
		return
	}
	dx /= d
	dy /= d
	z.Dir = math.Atan2(dy, dx)
	sp := speed
	if o := g.w.obj(int(z.X), int(z.Y)); o == O_WINDOW_BROKEN {
		sp *= 0.3 // arrastrándose por encima del alféizar
	} else if objDefs[o].Slow {
		sp *= 0.4
	}
	if z.SlowT > 0 {
		sp *= 0.45
	}
	step := math.Min(sp*dt, d)
	if !g.zmove(z, dx, dy, step) {
		z.stuck += dt
		if bash {
			// ¿hay algo rompible delante?
			var cands [][2]int
			if math.Abs(dx) >= math.Abs(dy) {
				cands = append(cands, [2]int{int(math.Floor(z.X + math.Copysign(0.75, dx))), int(math.Floor(z.Y))})
				cands = append(cands, [2]int{int(math.Floor(z.X)), int(math.Floor(z.Y + math.Copysign(0.75, dy)))})
			} else {
				cands = append(cands, [2]int{int(math.Floor(z.X)), int(math.Floor(z.Y + math.Copysign(0.75, dy)))})
				cands = append(cands, [2]int{int(math.Floor(z.X + math.Copysign(0.75, dx))), int(math.Floor(z.Y))})
			}
			for _, c := range cands {
				if g.w.in(c[0], c[1]) && zBreakable(g.w.obj(c[0], c[1])) {
					g.zbash(z, g.w.idx(c[0], c[1]), dt)
					break
				}
			}
		}
	} else if z.stuck > 0 {
		z.stuck -= dt * 0.5
	}
}

func (g *Game) zbash(z *Zombie, i int, dt float64) {
	z.hitCD -= dt
	if z.hitCD > 0 {
		return
	}
	z.hitCD = 1.1
	dmg := 7.0
	if z.Type == ZT_FAT {
		dmg = 20
	}
	x, y := float64(i%g.w.W)+0.5, float64(i/g.w.W)+0.5
	z.Dir = math.Atan2(y-z.Y, x-z.X)
	g.ev(x, y, "snd", "thump", r2(x), r2(y))
	g.ev(z.X, z.Y, "zatk", z.ID)
	g.damageTile(i, dmg, nil)
	g.noise(x, y, 8, nil)
}

func (g *Game) hurtZombie(z *Zombie, dmg float64, p *Player, knock, dx, dy float64, crit bool) {
	if z.dead {
		return
	}
	if z.State == ZS_DOWN {
		dmg *= 1.6
	}
	z.HP -= dmg
	z.lastDmg = dmg
	c := 0
	if crit {
		c = 1
	}
	g.ev(z.X, z.Y, "hit", r2(z.X), r2(z.Y), int(dmg), c, r2(math.Atan2(dy, dx)))
	down := z.State == ZS_DOWN || z.State == ZS_GETUP
	if knock > 0 && !down {
		k := knock * 0.55
		if z.Type == ZT_FAT {
			k *= 0.4
		}
		nx, ny := z.X+dx*k, z.Y+dy*k
		if !g.zblocked(nx, ny) {
			z.X, z.Y = nx, ny
		}
		st := 0.2 + knock*0.5
		if z.Type == ZT_FAT {
			st *= 0.5
		}
		if st > z.Stun {
			z.Stun = st
		}
		pk := clamp((knock-0.3)*0.45, 0, 0.55)
		if crit {
			pk += 0.15
		}
		if z.Type == ZT_FAT {
			pk *= 0.35
		}
		if z.HP > 0 && z.win == 0 && g.rng.Float64() < pk {
			g.knockDown(z, dx, dy)
			down = true
		}
	}
	if p != nil {
		z.Target = p.ID
		z.Lost = 0
		z.TX, z.TY = p.X, p.Y
		if z.State != ZS_CHASE && !down {
			z.State = ZS_CHASE
		}
	}
	if z.HP <= 0 {
		g.killZombie(z, p)
	}
}

// knockDown tumba al zombi unos segundos; en el suelo recibe más daño.
func (g *Game) knockDown(z *Zombie, dx, dy float64) {
	z.State = ZS_DOWN
	z.T = 1.6 + g.rng.Float64()*1.4
	z.upT = 1.4
	z.Stun = 0
	z.Rec = 0
	f := 0
	if math.Cos(z.Dir)*dx+math.Sin(z.Dir)*dy > 0 {
		f = 1
	}
	g.ev(z.X, z.Y, "zfall", z.ID, f, r2(z.X), r2(z.Y), 0)
}

// zWindow: al cruzar una ventana rota el zombi se arrastra por encima del alféizar;
// si sale por el otro lado cae de bruces y tarda en levantarse.
func (g *Game) zWindow(z *Zombie) {
	ti := g.w.idx(int(z.X), int(z.Y))
	if g.w.Obj[ti] == O_WINDOW_BROKEN {
		if z.win != ti+1 {
			z.win = ti + 1
			z.winFX, z.winFY = z.lastX, z.lastY
		}
		return
	}
	if z.win != 0 {
		wi := z.win - 1
		z.win = 0
		cx, cy := float64(wi%g.w.W)+0.5, float64(wi/g.w.W)+0.5
		if (z.X-cx)*(z.winFX-cx)+(z.Y-cy)*(z.winFY-cy) < 0 && z.State != ZS_DOWN && z.State != ZS_GETUP {
			z.State = ZS_DOWN
			z.T = 0.9 + g.rng.Float64()*0.7
			z.upT = 2.0
			z.Stun = 0
			z.Rec = 0
			g.ev(z.X, z.Y, "zfall", z.ID, 1, r2(z.X), r2(z.Y), 1)
		}
	}
	z.lastX, z.lastY = z.X, z.Y
}

func (g *Game) killZombie(z *Zombie, p *Player) {
	if z.dead {
		return
	}
	z.dead = true
	g.zombieDied(z, p)
}

func (g *Game) zombieDied(z *Zombie, p *Player) {
	gore := 0
	if z.lastDmg >= 70 || z.boom {
		gore = 1
	}
	g.ev(z.X, z.Y, "zdie", r2(z.X), r2(z.Y), z.Type, z.Var, r2(z.Dir), gore)
	g.Kills++
	if p != nil {
		p.Kills++
		g.rosterDirty = true
		if p.Weapon != nil && items[p.Weapon.ID] != nil && items[p.Weapon.ID].Cat == "gun" {
			g.addXP(p, "punteria", 8)
		} else {
			g.addXP(p, "lucha", 10)
		}
	}
	loot := g.rollTable(zdefs[z.Type].Loot, false)
	if len(loot) > 0 {
		g.dropAt(z.X, z.Y, loot, "")
	}
}

// --- IA ------------------------------------------------------------------------

func (g *Game) zombieSense(z *Zombie, act []*Player) {
	night := g.isNight()
	var best *Player
	bd := 1e9
	for _, p := range act {
		dx, dy := p.X-z.X, p.Y-z.Y
		if math.Abs(dx) > 16 || math.Abs(dy) > 16 {
			continue
		}
		d := math.Hypot(dx, dy)
		rg := 11.0
		if night {
			rg = 6.5
		}
		switch p.Move {
		case 3:
			rg *= 0.55
		case 2:
			rg *= 1.2
		}
		if p.Flash && night && rg < 9 {
			rg = 9
		}
		if g.Rain {
			rg *= 0.85
		}
		if p.Sleeping {
			rg *= 0.5
		}
		if z.State == ZS_CHASE && z.Target == p.ID {
			rg *= 1.4
		}
		if d > rg {
			continue
		}
		if d > 1.5 && !g.los(z.X, z.Y, p.X, p.Y) {
			continue
		}
		if d < bd {
			best, bd = p, d
		}
	}
	if best != nil {
		z.Target = best.ID
		z.TX, z.TY = best.X, best.Y
		z.Lost = 0
		z.sees = true
		if z.State == ZS_DOWN || z.State == ZS_GETUP {
			return
		}
		if z.State != ZS_WINDUP && z.State != ZS_CHASE {
			z.State = ZS_CHASE
			if g.rng.Float64() < 0.5 {
				g.ev(z.X, z.Y, "snd", "groan", r2(z.X), r2(z.Y))
			}
		}
		return
	}
	z.sees = false
	if z.State == ZS_CHASE {
		z.Lost += 0.5
		if z.Lost > 6 {
			z.State = ZS_INVEST
			z.T = 12
			z.stuck = 0
		}
	}
}

func (g *Game) updateZombies(dt float64) {
	var act []*Player
	for _, p := range g.players {
		if p.conn != nil && p.Alive {
			act = append(act, p)
		}
	}
	if g.tick%8 == 0 {
		for _, p := range act {
			g.buildFlow(p)
		}
	}
	grid := map[int][]*Zombie{}
	var active []*Zombie
	for _, z := range g.zombies {
		if z.dead {
			continue
		}
		on := z.State >= ZS_INVEST
		if !on {
			for _, p := range act {
				if math.Abs(p.X-z.X) < 50 && math.Abs(p.Y-z.Y) < 50 {
					on = true
					break
				}
			}
		}
		if !on {
			continue
		}
		active = append(active, z)
		if z.Stun > 0 {
			z.Stun -= dt
		}
		if z.SlowT > 0 {
			z.SlowT -= dt
		}
		if z.spikeCD > 0 {
			z.spikeCD -= dt
		}
		z.Sense -= dt
		if z.Sense <= 0 {
			z.Sense = 0.4 + g.rng.Float64()*0.2
			g.zombieSense(z, act)
		}
		if z.Stun <= 0 {
			if z.Rec > 0 {
				z.Rec -= dt
			} else {
				g.zombieThink(z, dt)
			}
		}
		if z.dead {
			continue
		}
		g.zWindow(z)
		// trampas de púas
		ti := g.w.idx(int(z.X), int(z.Y))
		if g.w.Obj[ti] == O_SPIKES && z.spikeCD <= 0 {
			z.spikeCD = 1.5
			z.SlowT = 2.5
			z.HP -= 24
			g.ev(z.X, z.Y, "hit", r2(z.X), r2(z.Y), 24, 0, 0)
			te := g.te(ti)
			te.Uses--
			if te.Uses <= 0 {
				g.setObj(ti, O_NONE)
				delete(g.tes, ti)
			}
			if z.HP <= 0 {
				g.killZombie(z, nil)
				continue
			}
		}
		k := int(z.Y)*g.w.W + int(z.X)
		grid[k] = append(grid[k], z)
	}
	// separación entre zombis
	for _, z := range active {
		if z.dead {
			continue
		}
		cx, cy := int(z.X), int(z.Y)
		for dy := -1; dy <= 1; dy++ {
			for dx := -1; dx <= 1; dx++ {
				for _, o := range grid[(cy+dy)*g.w.W+cx+dx] {
					if o.ID <= z.ID || o.dead {
						continue
					}
					vx, vy := o.X-z.X, o.Y-z.Y
					d := math.Hypot(vx, vy)
					if d >= 0.55 {
						continue
					}
					if d < 0.01 {
						vx, vy, d = 1, 0, 1
					}
					push := (0.55 - d) / 2
					ux, uy := vx/d*push, vy/d*push
					if !g.zblocked(z.X-ux, z.Y-uy) {
						z.X -= ux
						z.Y -= uy
					}
					if !g.zblocked(o.X+ux, o.Y+uy) {
						o.X += ux
						o.Y += uy
					}
				}
			}
		}
	}
	// compactar muertos
	n := 0
	for _, z := range g.zombies {
		if !z.dead {
			g.zombies[n] = z
			n++
		}
	}
	for k := n; k < len(g.zombies); k++ {
		g.zombies[k] = nil
	}
	g.zombies = g.zombies[:n]
}

func (g *Game) zombieThink(z *Zombie, dt float64) {
	if z.speed == 0 {
		z.speed = zdefs[z.Type].Speed
	}
	sp := z.speed
	if g.isNight() {
		sp *= 1.12
	}
	switch z.State {
	case ZS_IDLE:
		z.T -= dt
		if z.T <= 0 {
			if g.rng.Float64() < 0.35 {
				z.State = ZS_WANDER
				a := g.rng.Float64() * math.Pi * 2
				d := 1.5 + g.rng.Float64()*4
				z.TX, z.TY = z.X+math.Cos(a)*d, z.Y+math.Sin(a)*d
				z.T = 6
			} else {
				z.T = 2 + g.rng.Float64()*6
			}
		}
	case ZS_WANDER:
		z.T -= dt
		g.zstep(z, z.TX, z.TY, sp*0.4, dt, false)
		if z.T <= 0 || z.stuck > 0.6 || math.Hypot(z.TX-z.X, z.TY-z.Y) < 0.4 {
			z.State = ZS_IDLE
			z.T = 2 + g.rng.Float64()*6
			z.stuck = 0
		}
	case ZS_INVEST:
		z.T -= dt
		g.zstep(z, z.TX, z.TY, sp*0.85, dt, true)
		if z.T <= 0 || math.Hypot(z.TX-z.X, z.TY-z.Y) < 1.0 || z.stuck > 14 {
			z.State = ZS_IDLE
			z.T = 1 + g.rng.Float64()*3
			z.stuck = 0
		}
	case ZS_CHASE:
		p := g.playerByID(z.Target)
		if p == nil || !p.Alive || p.conn == nil {
			z.State = ZS_IDLE
			z.T = 1
			return
		}
		d := math.Hypot(p.X-z.X, p.Y-z.Y)
		if d < 0.85 && z.sees && z.win == 0 {
			z.State = ZS_WINDUP
			z.T = 0.45
			z.Dir = math.Atan2(p.Y-z.Y, p.X-z.X)
			g.ev(z.X, z.Y, "zatk", z.ID)
			return
		}
		if z.sees && d < 7 && g.clearPath(z.X, z.Y, p.X, p.Y) {
			g.zstep(z, p.X, p.Y, sp, dt, true)
			return
		}
		f := p.flow
		tx, ty := int(z.X), int(z.Y)
		if f != nil {
			cur := f.at(tx, ty)
			if cur < FINF {
				best, bx, by := cur, tx, ty
				for k, dd := range dirs8 {
					nx, ny := tx+dd[0], ty+dd[1]
					if k >= 4 && (g.w.solid(tx+dd[0], ty) || g.w.solid(tx, ty+dd[1])) {
						continue
					}
					c := f.at(nx, ny)
					if c < best {
						best, bx, by = c, nx, ny
					}
				}
				if bx != tx || by != ty {
					if g.w.solid(bx, by) {
						// obstáculo rompible en el camino
						if zBreakable(g.w.obj(bx, by)) {
							cx, cy := float64(bx)+0.5, float64(by)+0.5
							if math.Hypot(cx-z.X, cy-z.Y) > 1.05 {
								g.zstep(z, cx, cy, sp, dt, false)
							}
							g.zbash(z, g.w.idx(bx, by), dt)
						}
						return
					}
					g.zstep(z, float64(bx)+0.5, float64(by)+0.5, sp, dt, true)
					return
				}
			}
		}
		g.zstep(z, p.X, p.Y, sp, dt, true)
	case ZS_DOWN:
		z.T -= dt
		if z.T <= 0 {
			z.State = ZS_GETUP
			z.T = z.upT
			if z.T <= 0 {
				z.T = 1.4
			}
			z.upT = 0
		}
	case ZS_GETUP:
		z.T -= dt
		if z.T <= 0 {
			if p := g.playerByID(z.Target); p != nil && p.Alive && p.conn != nil {
				z.State = ZS_CHASE
			} else {
				z.State = ZS_IDLE
				z.T = 1
			}
		}
	case ZS_WINDUP:
		z.T -= dt
		if z.T <= 0 {
			p := g.playerByID(z.Target)
			if p != nil && p.Alive && math.Hypot(p.X-z.X, p.Y-z.Y) < 1.2 {
				g.hurtPlayer(p, z)
			}
			z.State = ZS_CHASE
			z.Rec = 0.55
		}
	}
}

// clearPath: comprueba que no hay casillas sólidas entre dos puntos.
func (g *Game) clearPath(x0, y0, x1, y1 float64) bool {
	dx, dy := x1-x0, y1-y0
	d := math.Hypot(dx, dy)
	n := int(d/0.3) + 1
	for k := 1; k < n; k++ {
		t := float64(k) / float64(n)
		if g.zblocked(x0+dx*t, y0+dy*t) {
			return false
		}
	}
	return true
}
