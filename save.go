package main

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"log"
	"math/rand"
	"os"
	"path/filepath"
	"sync"
)

type SaveData struct {
	Version   int
	Seed      int64
	Time      float64
	World     *World
	Conts     map[int]*Container
	Tes       map[int]*TileEnt
	Zombies   []*Zombie
	Players   []*Player
	Rain      bool
	RainUntil float64
	PowerOff  float64
	WaterOff  float64
	PowerMsg  bool
	WaterMsg  bool
	HordeAt   float64
	HeliAt    float64
	InitialZ  int
	Kills     int
	NextPID   int
	NextZID   int
}

var saveWG sync.WaitGroup
var saveMu sync.Mutex

func defaultSavePath() string {
	dir, err := os.UserConfigDir()
	if err != nil || dir == "" {
		exe, _ := os.Executable()
		dir = filepath.Dir(exe)
	}
	dir = filepath.Join(dir, "UltimoRefugio")
	os.MkdirAll(dir, 0o755)
	return filepath.Join(dir, "partida.json.gz")
}

func setupLog() *os.File {
	dir, err := os.UserConfigDir()
	if err != nil {
		return nil
	}
	dir = filepath.Join(dir, "UltimoRefugio")
	os.MkdirAll(dir, 0o755)
	f, err := os.OpenFile(filepath.Join(dir, "registro.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return nil
	}
	log.SetOutput(io.MultiWriter(os.Stderr, f))
	return f
}

// save serializa la partida (con el candado tomado) y la escribe en segundo plano.
func (g *Game) save() {
	if g.savePath == "" || g.Over || len(g.players) == 0 {
		return
	}
	sd := &SaveData{Version: 1, Seed: g.Seed, Time: g.Time, World: g.w, Conts: g.conts, Tes: g.tes, Zombies: g.zombies,
		Rain: g.Rain, RainUntil: g.RainUntil, PowerOff: g.PowerOff, WaterOff: g.WaterOff, PowerMsg: g.powerMsg, WaterMsg: g.waterMsg,
		HordeAt: g.HordeAt, HeliAt: g.HeliAt, InitialZ: g.InitialZ, Kills: g.Kills, NextPID: g.nextPID, NextZID: g.nextZID}
	for _, p := range g.players {
		sd.Players = append(sd.Players, p)
	}
	raw, err := json.Marshal(sd)
	if err != nil {
		log.Printf("error al guardar: %v", err)
		return
	}
	path := g.savePath
	saveWG.Add(1)
	go func() {
		defer saveWG.Done()
		saveMu.Lock()
		defer saveMu.Unlock()
		var buf bytes.Buffer
		zw := gzip.NewWriter(&buf)
		zw.Write(raw)
		zw.Close()
		tmp := path + ".tmp"
		if err := os.WriteFile(tmp, buf.Bytes(), 0o644); err != nil {
			log.Printf("error al guardar: %v", err)
			return
		}
		os.Remove(path)
		if err := os.Rename(tmp, path); err != nil {
			log.Printf("error al guardar: %v", err)
		}
	}()
}

func (g *Game) deleteSave() {
	if g.savePath == "" {
		return
	}
	path := g.savePath
	saveWG.Add(1)
	go func() {
		defer saveWG.Done()
		saveMu.Lock()
		defer saveMu.Unlock()
		os.Remove(path)
	}()
}

func loadGame(path string, dev bool) (*Game, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	zr, err := gzip.NewReader(f)
	if err != nil {
		return nil, err
	}
	raw, err := io.ReadAll(zr)
	if err != nil {
		return nil, err
	}
	var sd SaveData
	if err := json.Unmarshal(raw, &sd); err != nil {
		return nil, err
	}
	if sd.World == nil || len(sd.World.Obj) != sd.World.W*sd.World.H || len(sd.Players) == 0 {
		return nil, os.ErrNotExist
	}
	g := &Game{dev: dev}
	g.clients = map[*Client]bool{}
	g.Seed = sd.Seed
	g.rng = rand.New(rand.NewSource(sd.Seed ^ int64(sd.Time*1000)))
	g.Time = sd.Time
	g.lastHour = int(g.Time / 60)
	g.w = sd.World
	g.conts = sd.Conts
	if g.conts == nil {
		g.conts = map[int]*Container{}
	}
	g.tes = sd.Tes
	if g.tes == nil {
		g.tes = map[int]*TileEnt{}
	}
	g.zombies = sd.Zombies
	g.players = map[string]*Player{}
	for _, p := range sd.Players {
		p.openCont = -1
		if p.Skills == nil {
			p.Skills = map[string]float64{}
		}
		g.players[lower(p.Name)] = p
	}
	g.contDirty = map[int]bool{}
	g.Rain, g.RainUntil = sd.Rain, sd.RainUntil
	g.PowerOff, g.WaterOff = sd.PowerOff, sd.WaterOff
	g.powerMsg, g.waterMsg = sd.PowerMsg, sd.WaterMsg
	g.HordeAt, g.HeliAt = sd.HordeAt, sd.HeliAt
	g.InitialZ, g.Kills = sd.InitialZ, sd.Kills
	g.nextPID, g.nextZID = sd.NextPID, sd.NextZID
	g.timeScale = 1
	return g, nil
}
