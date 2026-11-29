package main

import (
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/huin/goupnp/dcps/internetgateway2"
)

func lower(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// appArgs: ventana de juego dedicada (Chromium en modo aplicación): perfil propio (sin
// extensiones ni pestañas del usuario), GPU forzada y sin frenar el juego en segundo plano.
func appArgs(url string) []string {
	prof := filepath.Join(os.TempDir(), "UltimoRefugio-ventana")
	if dir, err := os.UserConfigDir(); err == nil {
		prof = filepath.Join(dir, "UltimoRefugio", "ventana")
	}
	os.MkdirAll(prof, 0o755)
	return []string{
		"--app=" + url, "--user-data-dir=" + prof, "--start-maximized", "--window-size=1600,900",
		"--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync",
		"--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--enable-zero-copy",
		"--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
		"--autoplay-policy=no-user-gesture-required", "--disable-features=Translate,TranslateUI,HardwareMediaKeyHandling",
	}
}

// browserCandidates: navegadores basados en Chromium que pueden abrir la ventana de juego
func browserCandidates() []string {
	var c []string
	switch runtime.GOOS {
	case "windows":
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")} {
			if base == "" {
				continue
			}
			c = append(c,
				filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
				filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"),
				filepath.Join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"))
		}
	case "darwin":
		home, _ := os.UserHomeDir()
		for _, base := range []string{"/Applications", filepath.Join(home, "Applications")} {
			c = append(c,
				filepath.Join(base, "Google Chrome.app", "Contents", "MacOS", "Google Chrome"),
				filepath.Join(base, "Microsoft Edge.app", "Contents", "MacOS", "Microsoft Edge"),
				filepath.Join(base, "Brave Browser.app", "Contents", "MacOS", "Brave Browser"),
				filepath.Join(base, "Chromium.app", "Contents", "MacOS", "Chromium"))
		}
	default:
		for _, n := range []string{"google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"} {
			if p, err := exec.LookPath(n); err == nil {
				c = append(c, p)
			}
		}
	}
	return c
}

// openBrowser abre el juego en su propia ventana. Devuelve un canal que se cierra cuando
// el jugador cierra esa ventana (nil si se abrió el navegador por defecto y no se puede saber).
func openBrowser(url string) (closed chan struct{}) {
	defer func() { recover() }()
	for _, c := range browserCandidates() {
		if _, err := os.Stat(c); err != nil {
			continue
		}
		cmd := exec.Command(c, appArgs(url)...)
		if cmd.Start() != nil {
			continue
		}
		ch := make(chan struct{})
		t0 := time.Now()
		go func() {
			cmd.Wait()
			// si el proceso termina enseguida es que se pasó a una ventana ya abierta: no cuenta como cierre
			if time.Since(t0) > 4*time.Second {
				close(ch)
			}
		}()
		return ch
	}
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
	return nil
}

// --- UPnP: abrir el puerto en el router (solo cuando el anfitrión lo pide) ----

type upnpClient interface {
	AddPortMapping(string, uint16, string, uint16, string, bool, string, uint32) error
	DeletePortMapping(string, uint16, string) error
	GetExternalIPAddress() (string, error)
}

var upnpMu sync.Mutex
var upnpActive upnpClient
var upnpPort int

func tryUPnP(port int) (ok bool, ip string, msg string) {
	upnpMu.Lock()
	defer upnpMu.Unlock()
	defer func() {
		if r := recover(); r != nil {
			ok, msg = false, "El router no respondió a UPnP."
		}
	}()
	type found struct {
		c    upnpClient
		host string
	}
	var list []found
	done := make(chan bool, 1)
	go func() {
		defer func() { recover(); done <- true }()
		if cs, _, err := internetgateway2.NewWANIPConnection2Clients(); err == nil {
			for _, c := range cs {
				list = append(list, found{c, c.Location.Host})
			}
		}
		if cs, _, err := internetgateway2.NewWANIPConnection1Clients(); err == nil {
			for _, c := range cs {
				list = append(list, found{c, c.Location.Host})
			}
		}
		if cs, _, err := internetgateway2.NewWANPPPConnection1Clients(); err == nil {
			for _, c := range cs {
				list = append(list, found{c, c.Location.Host})
			}
		}
	}()
	select {
	case <-done:
	case <-time.After(12 * time.Second):
		return false, "", "El router no respondió a tiempo. Tendrás que abrir el puerto a mano o usar una VPN."
	}
	if len(list) == 0 {
		return false, "", "Tu router no tiene UPnP activado. Abre el puerto a mano o usa una VPN (mira LEEME.txt)."
	}
	for _, f := range list {
		local := ""
		if conn, err := net.DialTimeout("udp", f.host, 2*time.Second); err == nil {
			local = conn.LocalAddr().(*net.UDPAddr).IP.String()
			conn.Close()
		}
		if local == "" {
			continue
		}
		err := f.c.AddPortMapping("", uint16(port), "TCP", uint16(port), local, true, "Ultimo Refugio", 0)
		if err != nil {
			continue
		}
		upnpActive, upnpPort = f.c, port
		ext, _ := f.c.GetExternalIPAddress()
		if ext == "" {
			return true, "", "Puerto abierto en el router, pero no se pudo leer tu IP pública. Búscala en Google: «cuál es mi IP»."
		}
		return true, ext, fmt.Sprintf("Puerto abierto. Tu compañero debe entrar a http://%s:%d", ext, port)
	}
	return false, "", "El router rechazó abrir el puerto. Ábrelo a mano o usa una VPN (mira LEEME.txt)."
}

func closeUPnP() {
	upnpMu.Lock()
	defer upnpMu.Unlock()
	if upnpActive == nil {
		return
	}
	done := make(chan bool, 1)
	c, port := upnpActive, upnpPort
	go func() {
		defer func() { recover(); done <- true }()
		c.DeletePortMapping("", uint16(port), "TCP")
	}()
	select {
	case <-done:
	case <-time.After(3 * time.Second):
	}
	upnpActive = nil
}
