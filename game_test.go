package main

import "testing"

// Un cultivo regado madura en unas 54 horas de juego.
func TestCropGrowth(t *testing.T) {
	g := newGame(3, false)
	i := g.w.idx(10, 10)
	g.w.Obj[i] = O_CROP1
	g.tes[i] = &TileEnt{Crop: "tomate", Water: 1}
	h := int(g.Time / 60)
	for k := 0; k < 40; k++ {
		h++
		g.hourly(h)
		if te := g.tes[i]; te.Water < 0.5 {
			te.Water = 1 // el jugador riega
		}
	}
	if o := g.w.Obj[i]; o != O_CROP2 {
		t.Fatalf("a las 40 h debería estar creciendo (CROP2), está en %d", o)
	}
	for k := 0; k < 20; k++ {
		h++
		g.hourly(h)
		g.tes[i].Water = 1
	}
	if o := g.w.Obj[i]; o != O_CROP3 {
		t.Fatalf("a las 60 h debería estar maduro, está en %d", o)
	}
}

// El botín de los contenedores se genera y respeta las tablas.
func TestLootGeneration(t *testing.T) {
	g := newGame(11, false)
	found := map[string]int{}
	for i, o := range g.w.Obj {
		if objDefs[o].Cont == "" || objDefs[o].Cont == "empty" {
			continue
		}
		c := g.container(i)
		for _, it := range c.Items {
			if items[it.ID] == nil {
				t.Fatalf("ítem desconocido %q", it.ID)
			}
			found[it.ID] += it.N
		}
	}
	for _, need := range []string{"lata_frijoles", "botella_agua", "venda", "martillo", "pistola", "antiviral", "fusil"} {
		if found[need] == 0 {
			t.Errorf("no se generó ningún %s en todo el mapa", need)
		}
	}
	t.Logf("objetos distintos: %d · antivirales: %d · pistolas: %d · fusiles: %d", len(found), found["antiviral"], found["pistola"], found["fusil"])
}

// Todas las recetas usan ítems existentes.
func TestRecipesValid(t *testing.T) {
	for _, r := range recipes {
		for _, in := range r.In {
			if in.Item != "" && items[in.Item] == nil {
				t.Errorf("receta %s: ingrediente %q no existe", r.ID, in.Item)
			}
		}
		if r.Out != "" && items[r.Out] == nil {
			t.Errorf("receta %s: resultado %q no existe", r.ID, r.Out)
		}
	}
	for name, tb := range lootTables {
		for _, e := range tb.E {
			if items[e.Item] == nil {
				t.Errorf("tabla %s: ítem %q no existe", name, e.Item)
			}
		}
	}
}
