// Último Refugio — supervivencia zombi cooperativa.
// Un solo ejecutable: servidor de partida + cliente web embebido.
package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

const VERSION = "1.0"

var BUILD = "dev"

//go:embed web
var webFS embed.FS

var quitCh = make(chan bool, 1)

type Client struct {
	ws   *websocket.Conn
	send chan []byte
	p    *Player
	host bool
	once sync.Once
}

func (c *Client) sendJSON(v interface{}) {
	b, err := json.Marshal(v)
	if err != nil {
		return
	}
	select {
	case c.send <- b:
	default:
		c.kill() // cliente demasiado lento
	}
}

func (c *Client) kill() {
	c.once.Do(func() { c.ws.Close() })
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:    4096,
	WriteBufferSize:   16384,
	EnableCompression: true,
	CheckOrigin:       func(r *http.Request) bool { return true },
}

func isLoopback(addr string) bool {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func lanIPs() []string {
	var out []string
	addrs, _ := net.InterfaceAddrs()
	for _, a := range addrs {
		if ipn, ok := a.(*net.IPNet); ok {
			ip := ipn.IP.To4()
			if ip == nil || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
				continue
			}
			out = append(out, ip.String())
		}
	}
	sort.Slice(out, func(a, b int) bool {
		pa, pb := strings.HasPrefix(out[a], "192.168."), strings.HasPrefix(out[b], "192.168.")
		if pa != pb {
			return pa
		}
		return out[a] < out[b]
	})
	return out
}

func (g *Game) info(host bool, port int) map[string]interface{} {
	var names []string
	alive := 0
	for _, p := range g.players {
		st := ""
		if !p.Alive {
			st = " (muerto)"
		} else {
			alive++
		}
		names = append(names, p.Name+st)
	}
	sort.Strings(names)
	return map[string]interface{}{"game": "ultimo-refugio", "version": VERSION, "host": host, "ips": lanIPs(), "port": port,
		"day": g.day(), "players": names, "started": len(g.players) > 0, "over": g.Over, "dev": g.dev}
}

func main() {
	port := flag.Int("port", 27015, "puerto TCP del servidor")
	dev := flag.Bool("dev", false, "modo desarrollo (trucos por chat)")
	noBrowser := flag.Bool("nobrowser", false, "no abrir el navegador al iniciar")
	dedicated := flag.Bool("servidor", false, "servidor dedicado: no se cierra solo al quedarse sin jugadores")
	seed := flag.Int64("seed", 0, "semilla del mundo (0 = aleatoria)")
	savePath := flag.String("save", "", "ruta del archivo de guardado")
	flag.Parse()

	logFile := setupLog()
	if logFile != nil {
		defer logFile.Close()
	}

	// ¿ya hay una instancia en marcha? entonces solo abrimos el navegador
	var ln net.Listener
	var err error
	for try := 0; try < 6; try++ {
		ln, err = net.Listen("tcp", fmt.Sprintf(":%d", *port))
		if err == nil {
			break
		}
		if isOurServer(*port) {
			fmt.Println("El juego ya está en marcha. Abriendo el navegador...")
			openBrowser(fmt.Sprintf("http://localhost:%d", *port))
			return
		}
		*port++
	}
	if err != nil {
		fatal("No se pudo abrir ningún puerto de red: " + err.Error())
	}

	s := *seed
	if s == 0 {
		s = time.Now().UnixNano()
	}
	path := *savePath
	if path == "" {
		path = defaultSavePath()
	}
	var g *Game
	if lg, err := loadGame(path, *dev); err == nil && lg != nil {
		g = lg
		log.Printf("Partida cargada: día %d, %d zombis", g.day(), len(g.zombies))
	} else {
		if err != nil && !os.IsNotExist(err) {
			log.Printf("No se pudo cargar la partida guardada (%v). Se crea un mundo nuevo.", err)
		}
		g = newGame(s, *dev)
		log.Printf("Mundo nuevo generado: %d edificios, %d zombis", len(g.w.Buildings), len(g.zombies))
	}
	g.savePath = path
	g.lastSeen = time.Now()

	sub, _ := fs.Sub(webFS, "web")
	mux := http.NewServeMux()
	fileSrv := http.FileServer(http.FS(sub))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		fileSrv.ServeHTTP(w, r)
	}))
	mux.HandleFunc("/info", func(w http.ResponseWriter, r *http.Request) {
		g.mu.Lock()
		inf := g.info(isLoopback(r.RemoteAddr), *port)
		g.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		json.NewEncoder(w).Encode(inf)
	})
	mux.HandleFunc("/upnp", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if !isLoopback(r.RemoteAddr) {
			json.NewEncoder(w).Encode(map[string]interface{}{"ok": false, "msg": "Solo el anfitrión puede hacer esto."})
			return
		}
		ok, ip, msg := tryUPnP(*port)
		json.NewEncoder(w).Encode(map[string]interface{}{"ok": ok, "ip": ip, "msg": msg, "port": *port})
	})
	mux.HandleFunc("/leave", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		g.mu.Lock()
		ok := isLoopback(r.RemoteAddr) && !g.everConn && !*dedicated
		g.mu.Unlock()
		json.NewEncoder(w).Encode(map[string]interface{}{"ok": ok})
		if ok {
			fmt.Println("\nTe has unido a la partida de otro jugador. Este servidor local se cierra.")
			go func() {
				time.Sleep(300 * time.Millisecond)
				quitCh <- true
			}()
		}
	})
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		ws, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		ws.SetReadLimit(1 << 16)
		c := &Client{ws: ws, send: make(chan []byte, 512), host: isLoopback(r.RemoteAddr)}
		g.mu.Lock()
		g.clients[c] = true
		g.mu.Unlock()
		done := make(chan struct{})
		go func() { // escritor
			for {
				select {
				case b := <-c.send:
					ws.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := ws.WriteMessage(websocket.TextMessage, b); err != nil {
						c.kill()
						return
					}
				case <-done:
					return
				}
			}
		}()
		for {
			_, data, err := ws.ReadMessage()
			if err != nil {
				break
			}
			var m inMsg
			if json.Unmarshal(data, &m) != nil {
				continue
			}
			g.mu.Lock()
			func() {
				defer func() {
					if r := recover(); r != nil {
						log.Printf("error procesando mensaje %q: %v", m.T, r)
					}
				}()
				g.handle(c, &m)
			}()
			g.mu.Unlock()
		}
		close(done)
		c.kill()
		g.mu.Lock()
		g.leave(c)
		g.mu.Unlock()
	})

	srv := &http.Server{Handler: mux}
	go func() {
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			fatal("Error del servidor: " + err.Error())
		}
	}()
	go g.loop()

	url := fmt.Sprintf("http://localhost:%d", *port)
	banner(*port)
	var winClosed chan struct{}
	if !*noBrowser {
		winClosed = openBrowser(url)
	}

	// cierre: señal del sistema, botón "salir" o inactividad
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
	tk := time.NewTicker(5 * time.Second)
	start := time.Now()
loop:
	for {
		select {
		case <-sig:
			break loop
		case <-quitCh:
			break loop
		case <-winClosed:
			// el jugador cerró la ventana del juego: si nadie más está conectado, se guarda y se sale
			winClosed = nil
			time.Sleep(3 * time.Second)
			g.mu.Lock()
			n := len(g.clients)
			g.mu.Unlock()
			if n == 0 && !*dedicated {
				log.Printf("Ventana del juego cerrada: guardando y cerrando.")
				break loop
			}
			if n > 0 {
				log.Printf("Ventana cerrada, pero hay %d jugador(es) conectado(s): el servidor sigue abierto.", n)
			}
		case <-tk.C:
			if *dedicated {
				continue
			}
			g.mu.Lock()
			n := len(g.clients)
			ever := g.everConn
			idle := time.Since(g.lastSeen)
			g.mu.Unlock()
			if n == 0 && ((ever && idle > 3*time.Minute) || (!ever && time.Since(start) > 20*time.Minute)) {
				log.Printf("Sin jugadores conectados: guardando y cerrando.")
				break loop
			}
		}
	}
	g.mu.Lock()
	saved := len(g.players) > 0 && !g.Over
	g.save()
	g.mu.Unlock()
	saveWG.Wait()
	closeUPnP()
	if saved {
		fmt.Println("Partida guardada. ¡Hasta la próxima!")
	}
}

func isOurServer(port int) bool {
	cl := http.Client{Timeout: 1500 * time.Millisecond}
	resp, err := cl.Get(fmt.Sprintf("http://127.0.0.1:%d/info", port))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	var m map[string]interface{}
	if json.NewDecoder(resp.Body).Decode(&m) != nil {
		return false
	}
	return m["game"] == "ultimo-refugio"
}

func banner(port int) {
	fmt.Println("==============================================================")
	fmt.Println("   ÚLTIMO REFUGIO  ·  supervivencia zombi cooperativa  v" + VERSION)
	fmt.Println("==============================================================")
	fmt.Printf("\n  Tu juego se abre solo en:   http://localhost:%d\n\n", port)
	fmt.Println("  PARA QUE TU COMPAÑERO SE UNA (elige una):")
	ips := lanIPs()
	if len(ips) == 0 {
		fmt.Println("   · (no se detectó red local)")
	}
	for _, ip := range ips {
		fmt.Printf("   · Misma red WiFi/LAN:  http://%s:%d\n", ip, port)
	}
	fmt.Printf("   · Por internet:        http://TU-IP-PUBLICA:%d\n", port)
	fmt.Println("       (abre el puerto en tu router o usa una VPN tipo Tailscale;")
	fmt.Println("        mira LEEME.txt o el menú «Invitar» dentro del juego)")
	fmt.Println("\n  Tu compañero puede abrir esa dirección en su navegador o en su")
	fmt.Println("  propio ejecutable con el botón «Unirse a otra partida».")
	fmt.Println("\n  >>> NO CIERRES ESTA VENTANA MIENTRAS JUEGAN <<<")
	fmt.Println("  (al cerrarla se guarda la partida)")
	fmt.Println("==============================================================")
}

func fatal(msg string) {
	log.Println(msg)
	fmt.Println("\nERROR: " + msg)
	fmt.Println("Pulsa Enter para salir...")
	fmt.Scanln()
	os.Exit(1)
}
