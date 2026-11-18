package main

import (
	"fmt"
	"os"
	"strings"
	"testing"
)

// Genera varios mundos y comprueba invariantes básicas.
func TestWorldGen(t *testing.T) {
	for seed := int64(1); seed <= 6; seed++ {
		g := newGame(seed, false)
		w := g.w
		if w.solid(int(w.SpawnX), int(w.SpawnY)) {
			t.Fatalf("seed %d: spawn sólido", seed)
		}
		// todo edificio debe ser alcanzable andando desde el spawn (abriendo puertas)
		seen := make([]bool, w.W*w.H)
		q := []int{w.idx(int(w.SpawnX), int(w.SpawnY))}
		seen[q[0]] = true
		for len(q) > 0 {
			c := q[0]
			q = q[1:]
			cx, cy := c%w.W, c/w.W
			for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
				nx, ny := cx+d[0], cy+d[1]
				if !w.in(nx, ny) {
					continue
				}
				ni := w.idx(nx, ny)
				if seen[ni] {
					continue
				}
				o := int(w.Obj[ni])
				if w.Ground[ni] == G_WATER || (objDefs[o].Solid && !isDoor(o)) {
					continue
				}
				seen[ni] = true
				q = append(q, ni)
			}
		}
		// cada contenedor debe tener una casilla vecina alcanzable
		unreach := 0
		total := 0
		for i, o := range w.Obj {
			if objDefs[o].Cont == "" || objDefs[o].Cont == "empty" {
				continue
			}
			total++
			x, y := i%w.W, i/w.W
			ok := false
			for _, d := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}} {
				if w.in(x+d[0], y+d[1]) && seen[w.idx(x+d[0], y+d[1])] {
					ok = true
				}
			}
			if !ok {
				unreach++
			}
		}
		types := map[string]int{}
		for _, b := range w.Buildings {
			types[b.Type]++
		}
		fmt.Printf("seed %d: edificios=%d zombis=%d contenedores=%d inalcanzables=%d tipos=%v\n", seed, len(w.Buildings), len(g.zombies), total, unreach, types)
		if unreach > total/50 {
			t.Errorf("seed %d: demasiados contenedores inalcanzables: %d", seed, unreach)
		}
		for _, need := range []string{"super", "hospital", "comisaria", "ferreteria", "farmacia", "armeria", "cabana", "granja", "gasolinera"} {
			if types[need] == 0 {
				t.Errorf("seed %d: falta %s", seed, need)
			}
		}
		if seed == 1 && os.Getenv("DUMPMAP") != "" {
			var sb strings.Builder
			for y := 0; y < w.H; y++ {
				for x := 0; x < w.W; x++ {
					i := w.idx(x, y)
					o := int(w.Obj[i])
					ch := byte('.')
					switch {
					case int(w.SpawnX) == x && int(w.SpawnY) == y:
						ch = '@'
					case objDefs[o].Wall && objDefs[o].Opaque && !isDoor(o):
						ch = '#'
					case isDoor(o):
						ch = '+'
					case o == O_WINDOW:
						ch = '='
					case o == O_TREE || o == O_PINE:
						ch = 'T'
					case o == O_CAR_A || o == O_CAR_B || o == O_CAR_PART:
						ch = 'c'
					case objDefs[o].Cont != "":
						ch = 'o'
					case o != 0:
						ch = 'x'
					case w.Ground[i] == G_WATER:
						ch = '~'
					case isRoad(int(w.Ground[i])):
						ch = ':'
					case w.Ground[i] == G_SIDEWALK:
						ch = ','
					case w.Bld[i] != 0:
						ch = ' '
					}
					sb.WriteByte(ch)
				}
				sb.WriteByte('\n')
			}
			os.WriteFile(os.Getenv("DUMPMAP"), []byte(sb.String()), 0o644)
		}
	}
}
