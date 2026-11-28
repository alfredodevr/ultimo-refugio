package main

import (
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
)

type inMsg struct {
	T    string  `json:"t"`
	Name string  `json:"name"`
	Look int     `json:"look"`
	X    float64 `json:"x"`
	Y    float64 `json:"y"`
	A    float64 `json:"a"`
	M    int     `json:"m"`
	I    int     `json:"i"`
	N    int     `json:"n"`
	ID   string  `json:"id"`
	R    string  `json:"r"`
	S    string  `json:"s"`
	D    float64 `json:"d"`
	TX   int     `json:"tx"`
	TY   int     `json:"ty"`
	Act  int     `json:"act"`
}

// --- utilidades de inventario ------------------------------------------------

func findItem(list []*Item, id string, charged bool) *Item {
	for _, it := range list {
		if it.ID == id && (!charged || it.D > 0) {
			return it
		}
	}
	return nil
}

func (g *Game) capacity(p *Player) float64 {
	c := 14.0
	if p.Bag != nil {
		if d := items[p.Bag.ID]; d != nil {
			c += d.Cap
		}
	}
	return c
}

func (g *Game) speedMul(p *Player) float64 {
	s := 1.0
	wt, cp := contWeight(p.Inv), g.capacity(p)
	if wt > cp {
		s *= math.Max(0.45, 1-(wt-cp)/cp*1.5)
	}
	if p.Fatigue > 85 {
		s *= 0.85
	}
	if p.HP < 30 {
		s *= 0.88
	}
	if g.virusStage(p) >= 2 {
		s *= 0.85
	}
	if p.Bleed > 0.3 {
		s *= 0.93
	}
	return s
}

// countIng cuenta cuántas unidades tiene el jugador de un ingrediente.
func countIng(p *Player, ing Ing) int {
	n := 0
	for _, it := range p.Inv {
		d := items[it.ID]
		if (ing.Item != "" && it.ID == ing.Item) || (ing.Tag != "" && d != nil && d.Tag == ing.Tag) {
			n += it.N
		}
	}
	return n
}

func hasTool(p *Player, t string) bool {
	chk := func(it *Item) bool {
		if it == nil {
			return false
		}
		d := items[it.ID]
		return it.ID == t || (d != nil && d.Tag == t)
	}
	if chk(p.Weapon) {
		return true
	}
	for _, it := range p.Inv {
		if chk(it) {
			return true
		}
	}
	return false
}

func (p *Player) removeIng(ing Ing) {
	need := ing.N
	for i := 0; i < len(p.Inv) && need > 0; i++ {
		it := p.Inv[i]
		d := items[it.ID]
		if (ing.Item != "" && it.ID == ing.Item) || (ing.Tag != "" && d != nil && d.Tag == ing.Tag) {
			m := it.N
			if m > need {
				m = need
			}
			it.N -= m
			need -= m
			if it.N <= 0 {
				p.Inv = append(p.Inv[:i], p.Inv[i+1:]...)
				i--
			}
		}
	}
	p.invDirty = true
}

func (p *Player) removeAt(i, n int) {
	it := p.Inv[i]
	it.N -= n
	if it.N <= 0 {
		p.Inv = append(p.Inv[:i], p.Inv[i+1:]...)
	}
	p.invDirty = true
}

func (g *Game) giveOrDrop(p *Player, it *Item) {
	def := items[it.ID]
	if def != nil && contWeight(p.Inv)+def.W*float64(it.N) > g.capacity(p)+6 {
		g.dropAt(p.X, p.Y, []*Item{it}, "")
		g.msg(p, "warn", "No puedes cargar más: "+def.Name+" queda en el suelo.")
		return
	}
	p.Inv = addStack(p.Inv, it)
	p.invDirty = true
}

func (g *Game) addXP(p *Player, skill string, amt float64) {
	before := skillLevel(p.Skills[skill])
	p.Skills[skill] += amt
	after := skillLevel(p.Skills[skill])
	if after > before {
		g.msg(p, "good", fmt.Sprintf("⬆ ¡%s sube a nivel %d!", skillNames[skill], after))
		g.ev(p.X, p.Y, "snd", "levelup", r2(p.X), r2(p.Y))
	}
}

// --- simulación del jugador ----------------------------------------------------

func (g *Game) updatePlayer(p *Player, dt, gm float64) {
	if !p.Alive {
		return
	}
	if p.atkCD > 0 {
		p.atkCD -= dt
	}
	if p.swing > 0 {
		p.swing -= dt
	}
	hrs := gm / 60
	surv := float64(skillLevel(p.Skills["supervivencia"]))
	drain := 1 - 0.04*surv
	if p.Sick > 0 {
		drain *= 1.8
	}
	if p.Sleeping {
		drain *= 0.5
	}
	if p.Move == 2 {
		drain *= 1.6
	}
	p.Hunger = math.Max(0, p.Hunger-3.0*hrs*drain)
	p.Thirst = math.Max(0, p.Thirst-4.4*hrs*drain)
	vs := g.virusStage(p)
	if p.Sleeping {
		p.Fatigue = math.Max(0, p.Fatigue-14*hrs)
		if p.Fatigue <= 0 {
			p.Sleeping = false
			g.msg(p, "good", "Te despiertas descansado.")
		}
	} else {
		f := 5.2
		if vs >= 2 {
			f *= 2
		}
		p.Fatigue = math.Min(100, p.Fatigue+f*hrs)
	}
	// resistencia
	if p.Move == 2 {
		p.Stamina -= 8 * dt
	} else {
		rg := 10.0
		if p.Move == 0 {
			rg = 16
		}
		if contWeight(p.Inv) > g.capacity(p) {
			rg *= 0.5
		}
		if p.Fatigue > 85 {
			rg *= 0.6
		}
		p.Stamina += rg * dt
	}
	p.Stamina = clamp(p.Stamina, 0, 100)
	// ruido de pasos
	if p.Move == 1 || p.Move == 2 {
		p.stepT -= dt
		if p.stepT <= 0 {
			p.stepT = 0.6
			if p.Move == 2 {
				g.noise(p.X, p.Y, 7, p)
			} else {
				g.noise(p.X, p.Y, 3, p)
			}
		}
	}
	// daño continuo
	dmg := 0.0
	cause := ""
	if p.Hunger <= 0 {
		dmg += 6 * hrs
		cause = "hambre"
	}
	if p.Thirst <= 0 {
		dmg += 10 * hrs
		cause = "sed"
	}
	if p.Bleed > 0 {
		dmg += p.Bleed * dt
		cause = "desangrado"
		p.Bleed -= 0.06 * hrs
		if p.Bleed < 0 {
			p.Bleed = 0
		}
	}
	if p.Wound > 0 {
		p.Wound -= hrs
		if !p.WClean && p.Infect <= 0 {
			rate := 0.035
			if p.WDirty {
				rate = 0.09
			}
			if g.rng.Float64() < rate*hrs {
				p.Infect = 0.01
				g.msg(p, "bad", "Tu herida se ha infectado. Necesitas desinfectante o antibióticos.")
			}
		}
		if p.Wound <= 0 {
			p.Wound, p.WClean, p.WDirty = 0, false, false
			if p.Virus <= 0 {
				p.Bitten = false
			}
		}
	}
	if p.Infect > 0 {
		p.Infect += hrs
		dmg += math.Min(1+p.Infect*0.3, 8) * hrs
		cause = "infección"
	}
	if p.Virus > 0 {
		before := g.virusStage(p)
		p.Virus += hrs
		st := g.virusStage(p)
		if st != before {
			switch st {
			case 1:
				g.msg(p, "bad", "Tienes fiebre... la mordida te ha infectado. Solo un antiviral puede salvarte.")
			case 2:
				g.msg(p, "bad", "La fiebre empeora. Te cuesta moverte.")
			case 3:
				g.msg(p, "bad", "El virus te está consumiendo. Te queda muy poco tiempo.")
			}
		}
		if st >= 3 {
			dmg += 17 * hrs
			cause = "virus zombi"
		}
	}
	if p.Sick > 0 {
		p.Sick -= hrs
		dmg += 3 * hrs
		if cause == "" {
			cause = "intoxicación"
		}
		if p.Sick < 0 {
			p.Sick = 0
		}
	}
	if dmg == 0 && p.Hunger > 30 && p.Thirst > 30 && p.HP < 100 {
		r := 6.0
		if p.Sleeping {
			r *= 2
		}
		if p.Hunger > 80 {
			r *= 1.4
		}
		p.HP = math.Min(100, p.HP+r*hrs)
	}
	if dmg > 0 && !p.god {
		p.HP -= dmg
	}
	if p.HP <= 0 {
		if cause == "" {
			cause = "heridas"
		}
		g.killPlayer(p, cause)
		return
	}
	// acción en curso
	if a := p.action; a != nil {
		if a.Still && math.Hypot(p.X-a.X, p.Y-a.Y) > 0.45 {
			p.action = nil
		} else {
			a.T += dt
			if a.T >= a.Dur {
				p.action = nil
				g.finishAction(p, a)
			}
		}
	}
	// despertar si hay peligro
	if p.Sleeping && g.tick%10 == 0 {
		for _, z := range g.zombies {
			if !z.dead && z.State == ZS_CHASE && math.Abs(z.X-p.X) < 6 && math.Abs(z.Y-p.Y) < 6 {
				p.Sleeping = false
				g.msg(p, "bad", "¡Algo te ha despertado!")
				break
			}
		}
	}
}

func armorOf(p *Player) float64 {
	if p.Armor != nil {
		if d := items[p.Armor.ID]; d != nil {
			return d.Armor
		}
	}
	return 0
}

func (g *Game) hurtPlayer(p *Player, z *Zombie) {
	if !p.Alive || p.god {
		return
	}
	armor := armorOf(p)
	dmg := zdefs[z.Type].Dmg * (0.75 + g.rng.Float64()*0.5) * (1 - armor*0.6)
	p.HP -= dmg
	p.Sleeping = false
	if p.action != nil && p.action.Kind != "reload" {
		p.action = nil
	}
	r := g.rng.Float64()
	biteP := 0.11 * (1 - armor)
	lacP := 0.27 * (1 - armor*0.5)
	switch {
	case r < biteP:
		p.Bleed += 0.4
		p.Wound, p.WClean, p.WDirty = 24, false, false
		p.Bitten = true
		if p.Virus <= 0 && g.rng.Float64() < 0.75 {
			p.Virus = 0.01
		}
		g.msg(p, "bad", "¡Te han MORDIDO! Véndate ya... y reza para que no sea nada.")
	case r < biteP+lacP:
		p.Bleed += 0.28
		p.Wound, p.WClean, p.WDirty = 24, false, false
		if p.Virus <= 0 && g.rng.Float64() < 0.07 {
			p.Virus = 0.01
		}
		g.msg(p, "bad", "Laceración profunda: estás sangrando. Usa una venda.")
	default:
		p.Bleed += 0.08
	}
	if p.Bleed > 1 {
		p.Bleed = 1
	}
	g.ev(p.X, p.Y, "hurt", p.ID, r2(p.X), r2(p.Y), int(dmg))
	if p.HP <= 0 {
		g.killPlayer(p, "devorado por zombis")
	}
}

func (g *Game) killPlayer(p *Player, cause string) {
	if !p.Alive {
		return
	}
	p.Alive = false
	p.HP = 0
	p.Sleeping = false
	p.action = nil
	p.Flash = false
	p.DiedAt = g.Time
	p.Cause = cause
	p.openCont = -1
	if p.conn != nil {
		p.conn.sendJSON(map[string]interface{}{"t": "cont", "close": true})
	}
	var all []*Item
	all = append(all, p.Inv...)
	for _, e := range []*Item{p.Weapon, p.Armor, p.Bag} {
		if e != nil {
			all = append(all, e)
		}
	}
	p.Inv, p.Weapon, p.Armor, p.Bag = nil, nil, nil, nil
	g.dropAt(p.X, p.Y, all, "Cadáver de "+p.Name)
	if p.Virus > 0 || strings.Contains(cause, "zombi") {
		z := g.addZombie(p.X, p.Y, ZT_NORMAL)
		z.Stun = 4
	}
	g.broadcastMsg("bad", fmt.Sprintf("☠ %s ha muerto (%s) tras sobrevivir %.1f días.", p.Name, cause, (p.DiedAt-p.Born)/1440))
	g.ev(p.X, p.Y, "pdie", p.ID, r2(p.X), r2(p.Y))
	p.invDirty = true
	g.rosterDirty = true
}

// --- acciones con duración ---------------------------------------------------

func (g *Game) startAction(p *Player, kind string, dur float64, tile int, still bool) {
	p.action = &Action{Kind: kind, Dur: dur, Tile: tile, Still: still, X: p.X, Y: p.Y}
}

func (g *Game) finishAction(p *Player, a *Action) {
	i := a.Tile
	var tx, ty float64
	if i >= 0 {
		tx, ty = float64(i%g.w.W)+0.5, float64(i/g.w.W)+0.5
	}
	switch a.Kind {
	case "reload":
		if p.Weapon == nil {
			return
		}
		def := items[p.Weapon.ID]
		if def == nil || def.Cat != "gun" {
			return
		}
		need := def.Mag - p.Weapon.L
		for idx := 0; idx < len(p.Inv) && need > 0; idx++ {
			it := p.Inv[idx]
			if it.ID == def.Ammo {
				m := it.N
				if m > need {
					m = need
				}
				p.Weapon.L += m
				need -= m
				it.N -= m
				if it.N <= 0 {
					p.Inv = append(p.Inv[:idx], p.Inv[idx+1:]...)
					idx--
				}
			}
		}
		p.invDirty = true
		g.ev(p.X, p.Y, "snd", "reload", r2(p.X), r2(p.Y))
	case "pry":
		o := int(g.w.Obj[i])
		if o == O_DOOR_LOCKED || o == O_DOOR_METAL {
			g.setObj(i, O_DOOR_OPEN)
			g.ev(tx, ty, "snd", "door", r2(tx), r2(ty))
			g.noise(tx, ty, 5, nil)
			g.msg(p, "good", "Has forzado la cerradura.")
		}
	case "search":
		o := int(g.w.Obj[i])
		surv := skillLevel(p.Skills["supervivencia"])
		switch o {
		case O_BUSH_BERRY:
			g.giveOrDrop(p, &Item{ID: "bayas", N: 3 + g.rng.Intn(3) + surv, X: math.Floor((g.Time+3*1440)/1440)*1440 + 1})
			g.setObj(i, O_BUSH)
			g.te(i).Regrow = g.Time + 2*1440
			g.addXP(p, "supervivencia", 6)
			g.msg(p, "good", "Recoges bayas silvestres.")
		case O_BUSH:
			if g.rng.Float64() < 0.55 {
				g.giveOrDrop(p, &Item{ID: "palo", N: 1 + g.rng.Intn(2)})
				g.msg(p, "", "Encuentras unos palos.")
			} else {
				g.msg(p, "", "No encuentras nada útil.")
			}
			g.addXP(p, "supervivencia", 2)
		case O_ROCK:
			g.giveOrDrop(p, &Item{ID: "piedra", N: 1})
			g.msg(p, "", "Recoges una piedra.")
		}
	case "fish":
		surv := float64(skillLevel(p.Skills["supervivencia"]))
		if g.rng.Float64() < 0.5+0.08*surv {
			g.giveOrDrop(p, &Item{ID: "pescado_crudo", N: 1, X: math.Floor((g.Time+2*1440)/1440)*1440 + 1})
			g.addXP(p, "supervivencia", 15)
			g.msg(p, "good", "¡Has pescado un pez!")
		} else {
			g.msg(p, "", "No ha picado nada.")
			g.addXP(p, "supervivencia", 3)
		}
	case "dismantle":
		o := int(g.w.Obj[i])
		back, ok := dismantle[o]
		if !ok {
			return
		}
		switch o {
		case O_DOOR_BARR, O_WINDOW_BARR:
			prev := O_DOOR
			if o == O_WINDOW_BARR {
				prev = O_WINDOW
			}
			if te := g.tes[i]; te != nil && te.Prev != 0 {
				prev = te.Prev
			}
			g.setObj(i, prev)
		case O_CHEST:
			if c := g.conts[i]; c != nil && len(c.Items) > 0 {
				g.msg(p, "warn", "Vacía el cofre antes de desmontarlo.")
				return
			}
			delete(g.conts, i)
			g.setObj(i, O_NONE)
		default:
			g.setObj(i, O_NONE)
		}
		for _, b := range back {
			g.giveOrDrop(p, g.newItem(b.Item, b.N))
		}
		g.ev(tx, ty, "snd", "build", r2(tx), r2(ty))
	}
}

// --- combate -----------------------------------------------------------------

func weaponDef(p *Player) *ItemDef {
	if p.Weapon != nil {
		if d := items[p.Weapon.ID]; d != nil {
			return d
		}
	}
	return &fistDef
}

func angDiff(a, b float64) float64 {
	d := math.Mod(a-b+math.Pi*3, math.Pi*2) - math.Pi
	return math.Abs(d)
}

func (g *Game) attack(p *Player, ang, dist float64) {
	if !p.Alive || p.Sleeping || p.atkCD > 0 {
		return
	}
	if p.action != nil {
		if p.action.Kind == "reload" {
			return
		}
		p.action = nil
	}
	def := weaponDef(p)
	p.A = ang
	switch def.Cat {
	case "gun":
		if p.Weapon.L <= 0 {
			p.atkCD = 0.3
			g.ev(p.X, p.Y, "snd", "click", r2(p.X), r2(p.Y))
			g.msg(p, "warn", "Sin balas en el cargador. Pulsa R para recargar.")
			return
		}
		p.Weapon.L--
		p.invDirty = true
		p.atkCD = def.CD
		lvl := float64(skillLevel(p.Skills["punteria"]))
		spread := def.Spread * (1 - 0.12*lvl)
		switch p.Move {
		case 2:
			spread *= 2.2
		case 1:
			spread *= 1.4
		case 3:
			spread *= 0.8
		}
		snd := gunSound[def.ID]
		if snd == "" {
			snd = "pistol"
		}
		var ends []float64
		for k := 0; k < def.Pel; k++ {
			a := ang + (g.rng.Float64()-0.5)*2*spread
			ex, ey := g.shoot(p, def, a)
			ends = append(ends, r2(ex), r2(ey))
			if def.Ammo == "virotes" && g.rng.Float64() < 0.7 {
				bx, by := ex-math.Cos(a)*0.3, ey-math.Sin(a)*0.3
				g.dropAt(bx, by, []*Item{{ID: "virotes", N: 1}}, "")
			}
		}
		g.ev(p.X, p.Y, "shot", p.ID, r2(p.X), r2(p.Y), snd, ends)
		g.noise(p.X, p.Y, def.Noise, nil)
	case "throw":
		p.atkCD = 0.8
		d := clamp(dist, 1.5, 9)
		dx, dy := math.Cos(ang), math.Sin(ang)
		t := 0.4
		for ; t < d; t += 0.25 {
			x, y := int(p.X+dx*t), int(p.Y+dy*t)
			if !g.w.in(x, y) || g.w.opaque(x, y) || (g.w.obj(x, y) == O_WINDOW) {
				t -= 0.5
				break
			}
		}
		if t < 0.3 {
			t = 0.3
		}
		tx, ty := p.X+dx*t, p.Y+dy*t
		kind := def.Use
		g.ev(p.X, p.Y, "throw", p.ID, r2(p.X), r2(p.Y), r2(tx), r2(ty), kind)
		if kind == "molotov" {
			cx, cy := int(tx), int(ty)
			for yy := cy - 1; yy <= cy+1; yy++ {
				for xx := cx - 1; xx <= cx+1; xx++ {
					if !g.w.in(xx, yy) || g.w.opaque(xx, yy) || g.w.ground(xx, yy) == G_WATER {
						continue
					}
					if (xx != cx || yy != cy) && g.rng.Float64() < 0.2 {
						continue
					}
					g.fires = append(g.fires, &Fire{X: xx, Y: yy, T: 7 + g.rng.Float64()*3})
				}
			}
			g.noise(tx, ty, 14, nil)
			g.ev(tx, ty, "snd", "molotov", r2(tx), r2(ty))
		} else if kind == "grenade" || kind == "pipebomb" {
			r, dmg := 3.2, 170.0
			if kind == "pipebomb" {
				r, dmg = 2.4, 120
			}
			g.bombs = append(g.bombs, &Bomb{X: tx, Y: ty, T: 1.3, R: r, Dmg: dmg, By: p})
			g.ev(tx, ty, "snd", "pick", r2(tx), r2(ty))
		} else if kind == "flare" {
			g.lures = append(g.lures, &Lure{X: tx, Y: ty, T: 30, R: 34, Snd: "flare"})
			g.evGlobal("flare", r2(tx), r2(ty), 30)
		} else {
			g.lures = append(g.lures, &Lure{X: tx, Y: ty, T: 25, R: 30, Snd: "clock"})
		}
		p.Weapon.N--
		if p.Weapon.N <= 0 {
			p.Weapon = nil
			g.rosterDirty = true
		}
		p.invDirty = true
	default:
		g.melee(p, def, ang)
	}
}

// ownDefense: estructuras que el jugador no rompe por accidente al pelear.
func ownDefense(o int) bool {
	switch o {
	case O_DOOR_BARR, O_WINDOW_BARR, O_WALL_LOG, O_CHEST, O_COLLECTOR:
		return true
	}
	return false
}

// meleePath: no hay casillas sólidas entre el jugador y el objetivo.
func (g *Game) meleePath(x0, y0, x1, y1 float64) bool {
	tx, ty := int(x1), int(y1)
	sx, sy := int(x0), int(y0)
	dx, dy := x1-x0, y1-y0
	n := int(math.Hypot(dx, dy)/0.2) + 1
	for k := 1; k < n; k++ {
		t := float64(k) / float64(n)
		x, y := int(x0+dx*t), int(y0+dy*t)
		if (x == tx && y == ty) || (x == sx && y == sy) {
			continue
		}
		if g.w.solid(x, y) && g.w.ground(x, y) != G_WATER {
			return false
		}
	}
	return true
}

func (g *Game) shoot(p *Player, def *ItemDef, ang float64) (float64, float64) {
	dx, dy := math.Cos(ang), math.Sin(ang)
	maxT := def.Range
	for t := 0.3; t < def.Range; t += 0.2 {
		x, y := int(p.X+dx*t), int(p.Y+dy*t)
		if !g.w.in(x, y) {
			maxT = t
			break
		}
		o := g.w.obj(x, y)
		if o == O_WINDOW {
			g.damageTile(g.w.idx(x, y), 999, nil)
			continue
		}
		if objDefs[o].Opaque || o == O_TREE || o == O_PINE {
			maxT = t
			break
		}
	}
	var best *Zombie
	bt := maxT
	for _, z := range g.zombies {
		if z.dead {
			continue
		}
		vx, vy := z.X-p.X, z.Y-p.Y
		t := vx*dx + vy*dy
		if t < 0.2 || t > bt {
			continue
		}
		if math.Abs(vx*dy-vy*dx) < 0.42 {
			best = z
			bt = t
		}
	}
	if best != nil {
		lvl := float64(skillLevel(p.Skills["punteria"]))
		dmg := def.Dmg * (0.9 + g.rng.Float64()*0.2)
		crit := g.rng.Float64() < 0.12+0.07*lvl
		if crit {
			dmg *= 2.5
		}
		g.addXP(p, "punteria", 4)
		g.hurtZombie(best, dmg, p, 0.3, dx, dy, crit)
	}
	return p.X + dx*bt, p.Y + dy*bt
}

func (g *Game) melee(p *Player, def *ItemDef, ang float64) {
	if def.ID == "motosierra" && p.Weapon != nil && p.Weapon.D <= 0 {
		p.atkCD = 0.6
		if p.hintTree <= 0 || g.Time-p.hintTree > 20 {
			p.hintTree = g.Time
			g.msg(p, "warn", "La motosierra no tiene gasolina. Repóstala con un bidón de gasolina (tecla B → Armas).")
		}
		return
	}
	lvl := float64(skillLevel(p.Skills["lucha"]))
	weak := 1.0
	if p.Stamina < def.Stam {
		weak = 0.5
	}
	p.Stamina = math.Max(0, p.Stamina-def.Stam*(1-0.05*lvl))
	if p.Fatigue > 85 {
		weak *= 0.75
	}
	cd := def.CD
	if p.Fatigue > 85 {
		cd *= 1.25
	}
	p.atkCD = cd
	dx, dy := math.Cos(ang), math.Sin(ang)
	if p.Weapon == nil {
		// pisotón: remata a un zombi derribado delante
		var best *Zombie
		bd := 1.25
		for _, z := range g.zombies {
			if z.dead || z.State != ZS_DOWN {
				continue
			}
			d := math.Hypot(z.X-p.X, z.Y-p.Y)
			if d < bd && (d < 0.4 || angDiff(math.Atan2(z.Y-p.Y, z.X-p.X), ang) < 1.2) {
				best, bd = z, d
			}
		}
		if best != nil {
			p.atkCD = 0.55
			dmg := 22 * (1 + 0.1*lvl) * weak
			crit := g.rng.Float64() < 0.25+0.04*lvl
			if crit {
				dmg *= 2
			}
			g.hurtZombie(best, dmg, p, 0, dx, dy, crit)
			g.addXP(p, "lucha", 3)
			g.noise(p.X, p.Y, 4, nil)
			g.ev(p.X, p.Y, "swing", p.ID, r2(ang), 1, "stomp")
			return
		}
	}
	type cand struct {
		z *Zombie
		d float64
	}
	var cs []cand
	for _, z := range g.zombies {
		if z.dead {
			continue
		}
		vx, vy := z.X-p.X, z.Y-p.Y
		if math.Abs(vx) > 3 || math.Abs(vy) > 3 {
			continue
		}
		d := math.Hypot(vx, vy)
		if d > def.Range+0.35 {
			continue
		}
		if d > 0.35 && angDiff(math.Atan2(vy, vx), ang) > 1.0 {
			continue
		}
		if !g.meleePath(p.X, p.Y, z.X, z.Y) {
			continue
		}
		cs = append(cs, cand{z, d})
	}
	sort.Slice(cs, func(a, b int) bool { return cs[a].d < cs[b].d })
	hit := false
	for k := 0; k < len(cs) && k < def.Multi; k++ {
		dmg := def.Dmg * (1 + 0.08*lvl) * (0.85 + g.rng.Float64()*0.3) * weak
		crit := g.rng.Float64() < 0.08+0.03*lvl
		if crit {
			dmg *= 2
		}
		g.hurtZombie(cs[k].z, dmg, p, def.Knock*weak, dx, dy, crit)
		g.addXP(p, "lucha", 3)
		hit = true
	}
	if !hit {
		for _, r := range []float64{0.7, 1.25} {
			x, y := int(p.X+dx*r), int(p.Y+dy*r)
			if !g.w.in(x, y) {
				break
			}
			i := g.w.idx(x, y)
			o := int(g.w.Obj[i])
			if objDefs[o].HP > 0 && !ownDefense(o) {
				tree := o == O_TREE || o == O_PINE
				if tree && !def.Chop {
					if p.hintTree <= 0 || g.Time-p.hintTree > 30 {
						p.hintTree = g.Time
						g.msg(p, "warn", "Necesitas un hacha para talar árboles.")
					}
					break
				}
				sm := def.Smash
				if sm == 0 || tree {
					sm = 1
				}
				fx, fy := float64(x)+0.5, float64(y)+0.5
				g.ev(fx, fy, "snd", "thump", r2(fx), r2(fy))
				g.damageTile(i, def.Dmg*sm*weak, p)
				g.noise(p.X, p.Y, 11, nil)
				hit = true
				break
			}
			if objDefs[o].Solid {
				break
			}
		}
	}
	nz := def.Noise
	if hit {
		nz *= 1.5
	}
	g.noise(p.X, p.Y, nz, nil)
	h := 0
	if hit {
		h = 1
	}
	if def.ID != "motosierra" || g.tick%4 == 0 {
		g.ev(p.X, p.Y, "swing", p.ID, r2(ang), h)
	}
	if hit && p.Weapon != nil && def.Dur > 0 {
		p.Weapon.D--
		p.invDirty = true
		if def.ID == "motosierra" && p.Weapon.D <= 0 {
			p.Weapon.D = 0
			g.msg(p, "warn", "La motosierra se ha quedado sin gasolina.")
		} else if p.Weapon.D <= 0 {
			g.msg(p, "bad", "¡Tu "+def.Name+" se ha roto!")
			g.ev(p.X, p.Y, "snd", "break", r2(p.X), r2(p.Y))
			p.Weapon = nil
			g.rosterDirty = true
		}
	}
}

// shove: empujón con clic derecho; no hace daño pero aparta, aturde y puede derribar.
func (g *Game) shove(p *Player, ang float64) {
	if !p.Alive || p.Sleeping || p.atkCD > 0 {
		return
	}
	if p.action != nil && p.action.Kind != "reload" {
		p.action = nil
	}
	p.atkCD = 0.55
	p.A = ang
	p.Stamina = math.Max(0, p.Stamina-7)
	weak := 1.0
	if p.Stamina <= 1 {
		weak = 0.5
	}
	dx, dy := math.Cos(ang), math.Sin(ang)
	hit := 0
	for _, z := range g.zombies {
		if z.dead || z.State == ZS_DOWN {
			continue
		}
		d := math.Hypot(z.X-p.X, z.Y-p.Y)
		if d > 1.25 || (d > 0.35 && angDiff(math.Atan2(z.Y-p.Y, z.X-p.X), ang) > 1.1) || !g.meleePath(p.X, p.Y, z.X, z.Y) {
			continue
		}
		hit = 1
		k := 0.9 * weak
		if z.Type == ZT_FAT {
			k *= 0.4
		}
		nx, ny := z.X+dx*k*0.6, z.Y+dy*k*0.6
		if !g.zblocked(nx, ny) {
			z.X, z.Y = nx, ny
		}
		pk := 0.28
		if z.Stun > 0 {
			pk = 0.6
		}
		if z.Type == ZT_FAT {
			pk *= 0.3
		}
		if g.rng.Float64() < pk*weak {
			g.knockDown(z, dx, dy)
		} else if z.Stun < 0.7*weak {
			z.Stun = 0.7 * weak
		}
		if z.State == ZS_WINDUP {
			z.State = ZS_CHASE
			z.Rec = 0.3
		}
	}
	g.noise(p.X, p.Y, 3, nil)
	g.ev(p.X, p.Y, "swing", p.ID, r2(ang), hit, "shove")
}

var gunSound = map[string]string{"pistola": "pistol", "revolver": "pistol", "subfusil": "pistol", "escopeta": "shotgun",
	"escopeta_recortada": "shotgun", "rifle_caza": "rifle", "fusil": "rifle", "ballesta": "crossbow"}

// --- gestión de mensajes del cliente ------------------------------------------

func (g *Game) handle(c *Client, m *inMsg) {
	switch m.T {
	case "join":
		g.join(c, m.Name, m.Look)
		return
	case "newworld":
		if c.host || g.Over {
			g.newWorld()
		}
		return
	case "quit":
		if c.host {
			g.save()
			g.broadcast(map[string]interface{}{"t": "bye"})
			go func() {
				time.Sleep(400 * time.Millisecond)
				quitCh <- true
			}()
		}
		return
	}
	p := c.p
	if p == nil {
		return
	}
	if m.T == "chat" {
		s := strings.TrimSpace(m.S)
		if len([]rune(s)) > 200 {
			s = string([]rune(s)[:200])
		}
		if s == "" {
			return
		}
		if g.dev && strings.HasPrefix(s, "/") {
			g.cheat(p, s)
			return
		}
		g.broadcast(map[string]interface{}{"t": "chat", "n": p.Name, "s": s})
		return
	}
	if !p.Alive || g.Over {
		return
	}
	switch m.T {
	case "p":
		if p.Sleeping {
			return
		}
		d := math.Hypot(m.X-p.X, m.Y-p.Y)
		if d > 2.2 || math.IsNaN(m.X) || math.IsNaN(m.Y) || g.w.solid(int(m.X), int(m.Y)) {
			c.sendJSON(map[string]interface{}{"t": "tp", "x": p.X, "y": p.Y})
			return
		}
		p.X, p.Y, p.A = m.X, m.Y, m.A
		if m.M < 0 || m.M > 3 {
			m.M = 0
		}
		p.Move = m.M
	case "wake":
		if p.Sleeping {
			p.Sleeping = false
			g.msg(p, "", "Te levantas.")
		}
	case "atk":
		g.attack(p, m.A, m.D)
	case "shove":
		g.shove(p, m.A)
	case "rl":
		g.reload(p)
	case "fl":
		if p.Flash {
			p.Flash = false
		} else if findItem(p.Inv, "linterna", true) != nil {
			p.Flash = true
		} else if findItem(p.Inv, "linterna", false) != nil {
			g.msg(p, "warn", "La linterna no tiene pilas.")
		} else {
			g.msg(p, "warn", "No tienes linterna.")
		}
		g.rosterDirty = true
	case "use":
		g.useItem(p, m.I, m.ID)
	case "uneq":
		g.unequip(p, m.S)
	case "drop":
		g.dropItem(p, m.I, m.N, m.ID)
	case "act":
		g.interact(p, m.TX, m.TY, m.Act)
	case "take", "put", "takeall", "close":
		g.contOp(p, m)
	case "craft":
		g.craft(p, m.R)
	case "build":
		g.build(p, m.R, m.TX, m.TY)
	}
}

func (g *Game) newWorld() {
	g.deleteSave()
	for c := range g.clients {
		c.p = nil
	}
	g.reset(time.Now().UnixNano())
	g.broadcast(map[string]interface{}{"t": "reset"})
}

func (g *Game) reload(p *Player) {
	if p.Weapon == nil || p.action != nil {
		return
	}
	def := items[p.Weapon.ID]
	if def == nil || def.Cat != "gun" {
		return
	}
	if p.Weapon.L >= def.Mag {
		return
	}
	if findItem(p.Inv, def.Ammo, false) == nil {
		g.msg(p, "warn", "No tienes "+items[def.Ammo].Name+".")
		return
	}
	lvl := float64(skillLevel(p.Skills["punteria"]))
	dur := 1.9 - 0.15*lvl
	g.startAction(p, "reload", dur, -1, false)
	g.ev(p.X, p.Y, "rl", p.ID, r2(dur))
}

func (g *Game) isRotten(it *Item) bool { return it.X > 0 && g.Time > it.X }

func (g *Game) useItem(p *Player, idx int, id string) {
	if idx < 0 || idx >= len(p.Inv) || p.Inv[idx].ID != id {
		p.invDirty = true
		return
	}
	it := p.Inv[idx]
	def := items[it.ID]
	if def == nil {
		return
	}
	if p.Sleeping {
		return
	}
	switch def.Cat {
	case "food", "drink":
		rot := g.isRotten(it)
		mul := 1.0
		if rot {
			mul = 0.5
		}
		p.Hunger = clamp(p.Hunger+def.Hunger*mul, 0, 100)
		p.Thirst = clamp(p.Thirst+def.Thirst, 0, 100)
		p.Fatigue = clamp(p.Fatigue-def.Energy, 0, 100)
		if def.Heal > 0 {
			p.HP = math.Min(100, p.HP+def.Heal)
		}
		sick := def.Sick
		if rot {
			sick = math.Max(sick, 0.8)
		}
		if sick > 0 && g.rng.Float64() < sick {
			p.Sick = math.Max(p.Sick, 4+g.rng.Float64()*4)
			g.msg(p, "bad", "Algo te ha sentado mal... te sientes enfermo.")
		}
		snd := "eat"
		if def.Cat == "drink" {
			snd = "drink"
		}
		g.ev(p.X, p.Y, "snd", snd, r2(p.X), r2(p.Y))
		p.removeAt(idx, 1)
		if def.Becomes != "" {
			p.Inv = addStack(p.Inv, &Item{ID: def.Becomes, N: 1})
		}
	case "med":
		used := true
		switch def.Use {
		case "bandage":
			if p.Bleed > 0 {
				p.Bleed = 0
				g.msg(p, "good", "Te vendas la herida. El sangrado se detiene.")
			} else {
				used = false
				g.msg(p, "", "No estás sangrando.")
			}
		case "rag":
			if p.Bleed > 0 {
				p.Bleed = 0
				if p.Wound > 0 && !p.WClean {
					p.WDirty = true
				}
				g.msg(p, "warn", "Te vendas con un trapo sucio. Detiene la sangre, pero puede infectarse.")
			} else {
				used = false
				g.msg(p, "", "No estás sangrando.")
			}
		case "disinfect":
			if (p.Wound > 0 && !p.WClean) || (p.Infect > 0 && p.Infect < 12) {
				p.WClean, p.WDirty = true, false
				if p.Infect > 0 && p.Infect < 12 {
					p.Infect = 0
				}
				g.msg(p, "good", "Desinfectas la herida.")
			} else if p.Infect >= 12 {
				used = false
				g.msg(p, "warn", "La infección está muy avanzada: necesitas antibióticos.")
			} else {
				used = false
				g.msg(p, "", "No tienes heridas que desinfectar.")
			}
		case "antibiotic":
			if p.Infect > 0 || p.Sick > 0 {
				p.Infect, p.Sick = 0, 0
				p.WClean = true
				g.msg(p, "good", "Los antibióticos hacen efecto.")
			} else {
				used = false
				g.msg(p, "", "No los necesitas ahora.")
			}
		case "painkiller":
			if p.HP < 100 {
				p.HP = math.Min(100, p.HP+def.Heal)
				g.msg(p, "good", "Te sientes algo mejor.")
			} else {
				used = false
			}
		case "firstaid":
			p.HP = math.Min(100, p.HP+def.Heal)
			p.Bleed = 0
			if p.Wound > 0 {
				p.WClean, p.WDirty = true, false
			}
			if p.Infect > 0 && p.Infect < 12 {
				p.Infect = 0
			}
			g.msg(p, "good", "Usas el botiquín.")
		case "antiviral":
			p.Virus = 0
			if p.Wound <= 0 {
				p.Bitten = false
			}
			g.msg(p, "good", "Te inyectas el antiviral. Si había infección zombi, ha desaparecido.")
		case "vitamin":
			p.Fatigue = clamp(p.Fatigue-def.Energy, 0, 100)
		}
		if used {
			g.ev(p.X, p.Y, "snd", "heal", r2(p.X), r2(p.Y))
			p.removeAt(idx, 1)
		}
	case "weapon", "gun", "throw":
		p.Inv = append(p.Inv[:idx], p.Inv[idx+1:]...)
		if p.Weapon != nil {
			p.Inv = addStack(p.Inv, p.Weapon)
		}
		p.Weapon = it
		if p.action != nil && p.action.Kind == "reload" {
			p.action = nil
		}
		g.rosterDirty = true
		g.ev(p.X, p.Y, "snd", "equip", r2(p.X), r2(p.Y))
	case "wear":
		p.Inv = append(p.Inv[:idx], p.Inv[idx+1:]...)
		if p.Armor != nil {
			p.Inv = addStack(p.Inv, p.Armor)
		}
		p.Armor = it
		g.rosterDirty = true
		g.ev(p.X, p.Y, "snd", "equip", r2(p.X), r2(p.Y))
	case "bag":
		p.Inv = append(p.Inv[:idx], p.Inv[idx+1:]...)
		if p.Bag != nil {
			p.Inv = addStack(p.Inv, p.Bag)
		}
		p.Bag = it
		g.rosterDirty = true
		g.ev(p.X, p.Y, "snd", "equip", r2(p.X), r2(p.Y))
	case "book":
		lv := skillLevel(p.Skills[def.Skill])
		if lv >= len(skillXP)-1 {
			g.msg(p, "", "Ya no puedes aprender nada de este libro.")
			return
		}
		p.removeAt(idx, 1)
		g.msg(p, "good", "Lees «"+def.Name+"».")
		g.addXP(p, def.Skill, 120)
	case "tool":
		if def.Use == "battery" {
			fl := findItem(p.Inv, "linterna", false)
			if fl == nil {
				g.msg(p, "", "No tienes linterna.")
				return
			}
			if fl.D >= 100 {
				g.msg(p, "", "La linterna ya está cargada.")
				return
			}
			fl.D = 100
			p.removeAt(idx, 1)
			g.msg(p, "good", "Cambias las pilas de la linterna.")
		} else if it.ID == "linterna" {
			g.msg(p, "", "Pulsa F para encender o apagar la linterna.")
		} else {
			g.msg(p, "", def.Name+": "+def.Desc)
		}
	case "seed":
		g.msg(p, "", "Siembra las semillas en una parcela de cultivo (tecla E sobre tierra arada).")
	case "place":
		g.msg(p, "", "Colócalo desde el menú de fabricación (C) → Construcción.")
	default:
		if def.Desc != "" {
			g.msg(p, "", def.Name+": "+def.Desc)
		}
	}
	p.invDirty = true
}

func (g *Game) unequip(p *Player, slot string) {
	var it **Item
	switch slot {
	case "w":
		it = &p.Weapon
	case "a":
		it = &p.Armor
	case "b":
		it = &p.Bag
	default:
		return
	}
	if *it == nil {
		return
	}
	p.Inv = addStack(p.Inv, *it)
	*it = nil
	if p.action != nil && p.action.Kind == "reload" {
		p.action = nil
	}
	p.invDirty = true
	g.rosterDirty = true
}

func (g *Game) dropItem(p *Player, idx, n int, id string) {
	if idx < 0 || idx >= len(p.Inv) || p.Inv[idx].ID != id {
		p.invDirty = true
		return
	}
	it := p.Inv[idx]
	if n <= 0 || n > it.N {
		n = it.N
	}
	d := &Item{ID: it.ID, N: n, D: it.D, L: it.L, X: it.X}
	p.removeAt(idx, n)
	g.dropAt(p.X, p.Y, []*Item{d}, "")
	g.ev(p.X, p.Y, "snd", "pick", r2(p.X), r2(p.Y))
}

func (g *Game) contOp(p *Player, m *inMsg) {
	if m.T == "close" {
		p.openCont = -1
		return
	}
	i := p.openCont
	if i < 0 {
		return
	}
	c := g.conts[i]
	if c == nil || objDefs[g.w.Obj[i]].Cont == "" {
		p.openCont = -1
		p.conn.sendJSON(map[string]interface{}{"t": "cont", "close": true})
		return
	}
	takeOne := func(idx, n int) bool {
		it := c.Items[idx]
		def := items[it.ID]
		if n <= 0 || n > it.N {
			n = it.N
		}
		if def != nil && def.W > 0 {
			room := g.capacity(p) + 6 - contWeight(p.Inv)
			mx := int(math.Floor(room/def.W + 1e-6))
			if mx <= 0 {
				return false
			}
			if n > mx {
				n = mx
			}
		}
		mv := &Item{ID: it.ID, N: n, D: it.D, L: it.L, X: it.X}
		it.N -= n
		if it.N <= 0 {
			c.Items = append(c.Items[:idx], c.Items[idx+1:]...)
		}
		p.Inv = addStack(p.Inv, mv)
		return true
	}
	switch m.T {
	case "take":
		if m.I < 0 || m.I >= len(c.Items) || c.Items[m.I].ID != m.ID {
			g.contDirty[i] = true
			return
		}
		if !takeOne(m.I, m.N) {
			g.msg(p, "warn", "No puedes cargar más peso.")
		} else {
			g.ev(p.X, p.Y, "snd", "pick", r2(p.X), r2(p.Y))
		}
	case "takeall":
		full := false
		for k := 0; k < len(c.Items); {
			before := c.Items[k].N
			if !takeOne(k, 0) {
				full = true
				k++
				continue
			}
			if k < len(c.Items) && c.Items[k].N < before && c.Items[k].N > 0 {
				full = true
				k++
			}
		}
		if full {
			g.msg(p, "warn", "No puedes cargar más peso.")
		}
		g.ev(p.X, p.Y, "snd", "pick", r2(p.X), r2(p.Y))
	case "put":
		if m.I < 0 || m.I >= len(p.Inv) || p.Inv[m.I].ID != m.ID {
			p.invDirty = true
			return
		}
		it := p.Inv[m.I]
		n := m.N
		if n <= 0 || n > it.N {
			n = it.N
		}
		def := items[it.ID]
		cp := objDefs[g.w.Obj[i]].Cap
		if cp > 0 && def != nil && def.W > 0 {
			room := cp - contWeight(c.Items)
			mx := int(math.Floor(room/def.W + 1e-6))
			if mx <= 0 {
				g.msg(p, "warn", "El contenedor está lleno.")
				return
			}
			if n > mx {
				n = mx
			}
		}
		mv := &Item{ID: it.ID, N: n, D: it.D, L: it.L, X: it.X}
		p.removeAt(m.I, n)
		c.Items = addStack(c.Items, mv)
		g.ev(p.X, p.Y, "snd", "pick", r2(p.X), r2(p.Y))
	}
	p.invDirty = true
	g.contDirty[i] = true
}

// --- interacción con el mundo ---------------------------------------------------

func (g *Game) fillBottles(p *Player, clean bool, max int) int {
	n := 0
	out := "botella_agua"
	if !clean {
		out = "botella_sucia"
	}
	for i := 0; i < len(p.Inv) && n < max; i++ {
		if p.Inv[i].ID == "botella_vacia" {
			m := p.Inv[i].N
			if m > max-n {
				m = max - n
			}
			n += m
			p.Inv[i].N -= m
			if p.Inv[i].N <= 0 {
				p.Inv = append(p.Inv[:i], p.Inv[i+1:]...)
				i--
			}
		}
	}
	if n > 0 {
		p.Inv = addStack(p.Inv, &Item{ID: out, N: n})
		p.invDirty = true
		g.ev(p.X, p.Y, "snd", "drink", r2(p.X), r2(p.Y))
	}
	return n
}

func (g *Game) drink(p *Player, clean bool) {
	if p.Thirst >= 99 {
		g.msg(p, "", "No tienes sed.")
		return
	}
	p.Thirst = math.Min(100, p.Thirst+38)
	g.ev(p.X, p.Y, "snd", "drink", r2(p.X), r2(p.Y))
	if !clean && g.rng.Float64() < 0.4 {
		p.Sick = math.Max(p.Sick, 3+g.rng.Float64()*4)
		g.msg(p, "bad", "El agua estaba contaminada... te sientes enfermo.")
	} else {
		g.msg(p, "good", "Bebes agua.")
	}
}

func (g *Game) interact(p *Player, tx, ty, act int) {
	if !g.w.in(tx, ty) || p.Sleeping {
		return
	}
	cx, cy := float64(tx)+0.5, float64(ty)+0.5
	if math.Hypot(p.X-cx, p.Y-cy) > 2.6 {
		return
	}
	i := g.w.idx(tx, ty)
	o := int(g.w.Obj[i])
	def := &objDefs[o]
	// agua (lago)
	if o == O_NONE && g.w.Ground[i] == G_WATER {
		if act == 0 {
			if !hasTool(p, "cana_pescar") {
				g.msg(p, "warn", "Necesitas una caña de pescar.")
				return
			}
			g.startAction(p, "fish", 5, i, true)
		} else {
			if g.fillBottles(p, false, 99) == 0 {
				g.msg(p, "", "No tienes botellas vacías.")
			} else {
				g.msg(p, "", "Llenas las botellas con agua sucia del lago. Hiérvela antes de beber.")
			}
		}
		return
	}
	// contenedores
	if def.Cont != "" && act == 0 {
		c := g.container(i)
		if c == nil {
			return
		}
		p.openCont = i
		g.contDirty[i] = true
		g.ev(cx, cy, "snd", "open", r2(cx), r2(cy))
		return
	}
	needHammer := func() bool {
		if !hasTool(p, "martillo") && !hasTool(p, "palanca") {
			g.msg(p, "warn", "Necesitas un martillo o una palanca.")
			return false
		}
		return true
	}
	switch o {
	case O_DOOR:
		if act == 0 {
			g.setObj(i, O_DOOR_OPEN)
			g.ev(cx, cy, "snd", "door", r2(cx), r2(cy))
		}
	case O_DOOR_OPEN:
		if act == 0 {
			if g.tileOccupied(tx, ty) {
				g.msg(p, "", "Hay algo en medio.")
				return
			}
			g.setObj(i, O_DOOR)
			g.ev(cx, cy, "snd", "door", r2(cx), r2(cy))
		}
	case O_DOOR_LOCKED, O_DOOR_METAL:
		if act != 0 {
			return
		}
		// desde dentro del edificio se abre sin más (solo puertas exteriores)
		b := g.buildingAt(i)
		if o == O_DOOR_LOCKED && b != nil && (tx == b.X || ty == b.Y || tx == b.X+b.W-1 || ty == b.Y+b.H-1) {
			pi := g.w.idx(int(p.X), int(p.Y))
			if int(g.w.Bld[pi]) == b.ID {
				g.setObj(i, O_DOOR_OPEN)
				g.ev(cx, cy, "snd", "door", r2(cx), r2(cy))
				return
			}
		}
		if !hasTool(p, "palanca") {
			g.msg(p, "warn", "Está cerrada con llave. Fuérzala con una palanca, rómpela a golpes o entra por una ventana.")
			return
		}
		dur := 3.0
		if o == O_DOOR_METAL {
			dur = 7
		}
		g.startAction(p, "pry", dur, i, true)
	case O_DOOR_BARR, O_WINDOW_BARR:
		if act == 1 && needHammer() {
			g.startAction(p, "dismantle", 2.5, i, true)
		}
	case O_WINDOW:
		if act == 0 {
			g.damageTile(i, 999, p)
			g.noise(cx, cy, 13, nil)
		}
	case O_BED, O_SOFA, O_HOSPBED, O_SLEEPBAG:
		if o == O_SLEEPBAG && act == 1 {
			g.setObj(i, O_NONE)
			g.giveOrDrop(p, g.newItem("saco_dormir", 1))
			return
		}
		if act != 0 {
			return
		}
		if p.Fatigue < 20 {
			g.msg(p, "", "No tienes sueño todavía.")
			return
		}
		for _, z := range g.zombies {
			if !z.dead && z.State == ZS_CHASE && math.Abs(z.X-p.X) < 9 && math.Abs(z.Y-p.Y) < 9 {
				g.msg(p, "bad", "¡No puedes dormir con zombis persiguiéndote!")
				return
			}
		}
		p.Sleeping = true
		p.action = nil
		p.Move = 0
		g.msg(p, "", "Te acuestas a dormir... (pulsa cualquier tecla de movimiento para levantarte)")
	case O_SINK:
		if !g.waterOn() {
			g.msg(p, "warn", "No sale agua: el suministro está cortado.")
			return
		}
		if act == 0 {
			g.drink(p, true)
		} else if g.fillBottles(p, true, 99) == 0 {
			g.msg(p, "", "No tienes botellas vacías.")
		} else {
			g.msg(p, "good", "Llenas tus botellas de agua.")
		}
	case O_TOILET:
		if !g.waterOn() {
			g.msg(p, "warn", "Está seco.")
			return
		}
		if act == 0 {
			g.drink(p, false)
		} else if g.fillBottles(p, false, 99) == 0 {
			g.msg(p, "", "No tienes botellas vacías.")
		}
	case O_WELL:
		if act == 0 {
			g.drink(p, true)
		} else if g.fillBottles(p, true, 99) == 0 {
			g.msg(p, "", "No tienes botellas vacías.")
		} else {
			g.msg(p, "good", "Llenas tus botellas en el pozo.")
		}
	case O_COLLECTOR:
		te := g.te(i)
		if act == 1 && hasTool(p, "martillo") && te.Amount < 1 {
			g.startAction(p, "dismantle", 2.5, i, true)
			return
		}
		if te.Amount < 1 {
			g.msg(p, "", "El colector está vacío. Se llena cuando llueve.")
			return
		}
		if act == 0 {
			if p.Thirst >= 99 {
				g.msg(p, "", "No tienes sed.")
				return
			}
			te.Amount--
			g.drink(p, true)
		} else {
			n := g.fillBottles(p, true, int(te.Amount))
			if n == 0 {
				g.msg(p, "", "No tienes botellas vacías.")
			} else {
				te.Amount -= float64(n)
				g.msg(p, "good", fmt.Sprintf("Llenas %d botella(s). Quedan %d raciones de agua.", n, int(te.Amount)))
			}
		}
	case O_BUSH, O_BUSH_BERRY, O_ROCK:
		if act == 0 {
			g.startAction(p, "search", 1.4, i, true)
		}
	case O_GASPUMP:
		if act == 0 {
			idx := -1
			for k, it := range p.Inv {
				if it.ID == "bidon_vacio" {
					idx = k
				}
			}
			if idx < 0 {
				g.msg(p, "warn", "Necesitas un bidón vacío.")
				return
			}
			p.removeAt(idx, 1)
			g.giveOrDrop(p, g.newItem("bidon_gasolina", 1))
			g.msg(p, "good", "Llenas el bidón de gasolina.")
		}
	case O_FIRE_OFF, O_FIRE_ON:
		te := g.te(i)
		if act == 1 {
			for _, f := range []struct {
				id  string
				min float64
			}{{"palo", 45}, {"tabla", 70}, {"tronco", 200}} {
				for k, it := range p.Inv {
					if it.ID == f.id {
						p.removeAt(k, 1)
						te.Fuel = math.Min(720, te.Fuel+f.min)
						g.msg(p, "", fmt.Sprintf("Añades leña. Combustible para %d min.", int(te.Fuel)))
						return
					}
				}
			}
			g.msg(p, "warn", "No tienes palos, tablas ni troncos.")
			return
		}
		if o == O_FIRE_ON {
			g.setObj(i, O_FIRE_OFF)
			return
		}
		if te.Fuel <= 0 {
			g.msg(p, "warn", "La fogata no tiene leña. Añádele palos o troncos (Q).")
			return
		}
		if !hasTool(p, "fuego") {
			g.msg(p, "warn", "Necesitas un encendedor.")
			return
		}
		g.setObj(i, O_FIRE_ON)
		g.msg(p, "good", "Enciendes la fogata.")
	case O_SOIL:
		if act == 1 {
			g.setObj(i, O_NONE)
			delete(g.tes, i)
			return
		}
		for k, it := range p.Inv {
			if d := items[it.ID]; d != nil && d.Cat == "seed" {
				te := g.te(i)
				te.Crop, te.Growth, te.Water = d.Crop, 0, 0.6
				p.removeAt(k, 1)
				g.setObj(i, O_CROP1)
				g.msg(p, "good", "Siembras "+items[d.Crop].Name+". Riégala o espera a la lluvia.")
				g.addXP(p, "supervivencia", 5)
				return
			}
		}
		g.msg(p, "warn", "No tienes semillas.")
	case O_CROP1, O_CROP2:
		te := g.te(i)
		if te.Water > 0.7 {
			g.msg(p, "", fmt.Sprintf("%s: crecimiento %d%%. Tiene agua suficiente.", items[te.Crop].Name, int(te.Growth*100)))
			return
		}
		for k, it := range p.Inv {
			if it.ID == "botella_agua" || it.ID == "botella_sucia" {
				p.removeAt(k, 1)
				p.Inv = addStack(p.Inv, &Item{ID: "botella_vacia", N: 1})
				te.Water = 1
				g.msg(p, "good", fmt.Sprintf("Riegas la planta (%s, %d%%).", items[te.Crop].Name, int(te.Growth*100)))
				return
			}
		}
		g.msg(p, "warn", fmt.Sprintf("%s: crecimiento %d%%. Necesita agua y no tienes botellas llenas.", items[te.Crop].Name, int(te.Growth*100)))
	case O_CROP3:
		te := g.te(i)
		crop := te.Crop
		if items[crop] == nil {
			crop = "zanahoria"
		}
		surv := skillLevel(p.Skills["supervivencia"])
		n := 3 + g.rng.Intn(3) + surv/2
		d := items[crop]
		g.giveOrDrop(p, &Item{ID: crop, N: n, X: math.Floor((g.Time+d.Perish*1440)/1440)*1440 + 1})
		if g.rng.Float64() < 0.6 {
			g.giveOrDrop(p, &Item{ID: "semillas_" + crop, N: 1 + g.rng.Intn(2)})
		}
		te.Crop, te.Growth, te.Water = "", 0, 0
		if g.w.Ground[i] == G_FIELD {
			g.setObj(i, O_NONE)
		} else {
			g.setObj(i, O_SOIL)
		}
		g.addXP(p, "supervivencia", 20)
		g.msg(p, "good", fmt.Sprintf("Cosechas %d × %s.", n, d.Name))
	case O_SPIKES:
		if act == 1 {
			g.setObj(i, O_NONE)
			delete(g.tes, i)
			for _, b := range dismantle[O_SPIKES] {
				g.giveOrDrop(p, g.newItem(b.Item, b.N))
			}
		}
	case O_WALL_LOG, O_CHEST:
		if act == 1 && needHammer() {
			g.startAction(p, "dismantle", 2.5, i, true)
		}
	}
}

func (g *Game) tileOccupied(tx, ty int) bool {
	for _, p := range g.players {
		if p.Alive && int(p.X) == tx && int(p.Y) == ty {
			return true
		}
	}
	for _, z := range g.zombies {
		if !z.dead && int(z.X) == tx && int(z.Y) == ty {
			return true
		}
	}
	return false
}

// --- fabricación y construcción ---------------------------------------------

func (g *Game) checkRecipe(p *Player, r *Recipe) string {
	if r.Skill != "" && skillLevel(p.Skills[r.Skill]) < r.Lvl {
		return fmt.Sprintf("Requiere %s nivel %d.", skillNames[r.Skill], r.Lvl)
	}
	for _, t := range r.Tools {
		if !hasTool(p, t) {
			name := t
			if d := items[t]; d != nil {
				name = d.Name
			} else {
				switch t {
				case "fuego":
					name = "un encendedor"
				case "hacha":
					name = "un hacha"
				case "martillo":
					name = "un martillo"
				case "sierra":
					name = "una sierra"
				case "olla":
					name = "una olla"
				case "pala":
					name = "una pala"
				}
			}
			return "Te falta: " + name + "."
		}
	}
	for _, in := range r.In {
		if countIng(p, in) < in.N {
			return "Te faltan materiales."
		}
	}
	if r.Near == "fire" {
		ok := false
		px, py := int(p.X), int(p.Y)
		for y := py - 2; y <= py+2; y++ {
			for x := px - 2; x <= px+2; x++ {
				o := g.w.obj(x, y)
				if o == O_FIRE_ON || (o == O_STOVE && g.powerOn()) {
					ok = true
				}
			}
		}
		if !ok {
			return "Necesitas estar junto a una fogata encendida (o una estufa con electricidad)."
		}
	}
	return ""
}

func (g *Game) craft(p *Player, id string) {
	r := recipeByID[id]
	if r == nil || r.Build != 0 || p.Sleeping {
		return
	}
	if e := g.checkRecipe(p, r); e != "" {
		g.msg(p, "warn", e)
		return
	}
	if r.ID == "repostar" {
		saw := p.Weapon
		if saw == nil || saw.ID != "motosierra" {
			saw = findItem(p.Inv, "motosierra", false)
		}
		if saw == nil {
			g.msg(p, "warn", "No tienes motosierra.")
			return
		}
		for _, in := range r.In {
			if in.Item != "motosierra" {
				p.removeIng(in)
			}
		}
		saw.D = items["motosierra"].Dur
		g.giveOrDrop(p, g.newItem("bidon_vacio", 1))
		g.msg(p, "good", "Motosierra repostada.")
		p.invDirty = true
		return
	}
	for _, in := range r.In {
		p.removeIng(in)
	}
	out := g.newItem(r.Out, r.OutN)
	if d := items[r.Out]; d != nil && d.Perish > 0 {
		out.X = math.Floor((g.Time+d.Perish*1440)/1440)*1440 + 1
	}
	g.giveOrDrop(p, out)
	if r.Back != "" {
		g.giveOrDrop(p, g.newItem(r.Back, 1))
	}
	if r.XP > 0 {
		g.addXP(p, r.XPSk, r.XP)
	}
	g.ev(p.X, p.Y, "snd", "craft", r2(p.X), r2(p.Y))
	g.msg(p, "good", fmt.Sprintf("Fabricado: %s ×%d", items[r.Out].Name, r.OutN))
	p.invDirty = true
}

func (g *Game) build(p *Player, id string, tx, ty int) {
	r := recipeByID[id]
	if r == nil || r.Build == 0 || !g.w.in(tx, ty) || p.Sleeping {
		return
	}
	cx, cy := float64(tx)+0.5, float64(ty)+0.5
	if math.Hypot(p.X-cx, p.Y-cy) > 3.4 {
		g.msg(p, "warn", "Demasiado lejos.")
		return
	}
	if e := g.checkRecipe(p, r); e != "" {
		g.msg(p, "warn", e)
		return
	}
	i := g.w.idx(tx, ty)
	o := int(g.w.Obj[i])
	gr := int(g.w.Ground[i])
	newObj := r.Build
	switch r.On {
	case "door":
		te := g.te(i)
		switch o {
		case O_DOOR, O_DOOR_OPEN, O_DOOR_LOCKED:
			if o == O_DOOR_OPEN && g.tileOccupied(tx, ty) {
				g.msg(p, "", "Hay algo en medio.")
				return
			}
			te.Prev = O_DOOR
			newObj = O_DOOR_BARR
		case O_WINDOW, O_WINDOW_BROKEN:
			if g.tileOccupied(tx, ty) {
				g.msg(p, "", "Hay algo en medio.")
				return
			}
			te.Prev = o
			newObj = O_WINDOW_BARR
		case O_DOOR_BARR, O_WINDOW_BARR:
			// reforzar
			max := float64(objDefs[o].HP) * 2
			hp := g.tileHP(i)
			if hp >= max-1 {
				g.msg(p, "", "Ya no se puede reforzar más.")
				return
			}
			for _, in := range r.In {
				p.removeIng(in)
			}
			te.HP = math.Min(max, hp+float64(objDefs[o].HP))
			g.addXP(p, r.XPSk, r.XP)
			g.ev(cx, cy, "snd", "build", r2(cx), r2(cy))
			g.noise(cx, cy, 9, nil)
			g.msg(p, "good", "Refuerzas la barricada.")
			return
		default:
			g.msg(p, "warn", "La barricada se coloca sobre una puerta o ventana.")
			return
		}
	case "ground":
		if o != O_NONE || g.w.Bld[i] != 0 || (gr != G_GRASS && gr != G_DIRT && gr != G_FOREST && gr != G_FIELD) {
			g.msg(p, "warn", "Solo se puede arar sobre pasto o tierra al aire libre.")
			return
		}
	default:
		if o != O_NONE || gr == G_WATER {
			g.msg(p, "warn", "Ese lugar está ocupado.")
			return
		}
		if objDefs[newObj].Solid && g.tileOccupied(tx, ty) {
			g.msg(p, "warn", "Hay alguien en esa casilla.")
			return
		}
		if newObj == O_COLLECTOR && g.w.Bld[i] != 0 {
			g.msg(p, "warn", "El colector debe estar al aire libre.")
			return
		}
	}
	for _, in := range r.In {
		p.removeIng(in)
	}
	g.setObj(i, newObj)
	te := g.te(i)
	te.HP = 0
	switch newObj {
	case O_FIRE_OFF:
		te.Fuel = 150
	case O_SPIKES:
		te.Uses = 14
	case O_CHEST:
		g.conts[i] = &Container{Gen: true}
	case O_WALL_LOG:
		lvl := float64(skillLevel(p.Skills["carpinteria"]))
		te.HP = float64(objDefs[O_WALL_LOG].HP) * (1 + 0.1*lvl)
	}
	if r.XP > 0 {
		g.addXP(p, r.XPSk, r.XP)
	}
	g.ev(cx, cy, "snd", "build", r2(cx), r2(cy))
	g.noise(cx, cy, 9, nil)
	p.invDirty = true
}

// --- trucos (solo con -dev) ------------------------------------------------------

func (g *Game) cheat(p *Player, s string) {
	f := strings.Fields(s)
	arg := func(k int) string {
		if k < len(f) {
			return f[k]
		}
		return ""
	}
	num := func(k int, d float64) float64 {
		if v, err := strconv.ParseFloat(arg(k), 64); err == nil {
			return v
		}
		return d
	}
	switch f[0] {
	case "/give":
		if items[arg(1)] != nil {
			it := g.newItem(arg(1), int(num(2, 1)))
			if d := items[arg(1)]; d.Cat == "gun" {
				it.L = d.Mag
			}
			p.Inv = addStack(p.Inv, it)
			p.invDirty = true
		}
	case "/time":
		nt := math.Floor(g.Time/1440)*1440 + num(1, 12)*60
		if nt < g.Time {
			nt += 1440
		}
		g.Time = nt
		g.lastHour = int(g.Time / 60)
	case "/day":
		g.Time += 1440 * num(1, 1)
		g.lastHour = int(g.Time / 60)
	case "/tp":
		p.X, p.Y = num(1, p.X), num(2, p.Y)
		p.conn.sendJSON(map[string]interface{}{"t": "tp", "x": p.X, "y": p.Y})
	case "/spawn":
		for k := 0; k < int(num(1, 1)); k++ {
			a := g.rng.Float64() * 6.28
			d := num(3, 6) + g.rng.Float64()*2
			x, y := p.X+math.Cos(a)*d, p.Y+math.Sin(a)*d
			if !g.w.solid(int(x), int(y)) {
				g.addZombie(x, y, int(num(2, 0)))
			}
		}
	case "/spawnat":
		// /spawnat x y [n] [tipo]: zombis en un punto, ya persiguiendo al jugador
		for k := 0; k < int(num(3, 1)); k++ {
			x, y := num(1, p.X)+(g.rng.Float64()-0.5)*0.6, num(2, p.Y)+(g.rng.Float64()-0.5)*0.6
			if !g.w.solid(int(x), int(y)) {
				z := g.addZombie(x, y, int(num(4, 0)))
				z.State, z.Target = ZS_CHASE, p.ID
			}
		}
	case "/god":
		p.god = !p.god
	case "/xp":
		g.addXP(p, arg(1), num(2, 100))
	case "/horde":
		g.spawnHorde()
	case "/heli":
		g.startHeli()
	case "/rain":
		g.Rain = !g.Rain
		g.RainUntil = g.Time + 180
	case "/hurt":
		p.HP -= num(1, 10)
	case "/bite":
		p.Virus = num(1, 0.01)
		p.Bitten = true
	case "/set":
		switch arg(1) {
		case "hunger":
			p.Hunger = num(2, 50)
		case "thirst":
			p.Thirst = num(2, 50)
		case "fatigue":
			p.Fatigue = num(2, 50)
		case "bleed":
			p.Bleed = num(2, 0.3)
		}
	case "/killall":
		for _, z := range g.zombies {
			z.dead = true
		}
	case "/where":
		g.msg(p, "", fmt.Sprintf("x=%.1f y=%.1f zombis=%d", p.X, p.Y, len(g.zombies)))
	case "/find":
		for _, b := range g.w.Buildings {
			if b.Type == arg(1) {
				g.msg(p, "", fmt.Sprintf("%s en %d,%d (%dx%d)", b.Name, b.X, b.Y, b.W, b.H))
			}
		}
	}
}
