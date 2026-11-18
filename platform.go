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

// openBrowser abre el juego. Si hay Edge o Chrome, usa una ventana tipo
// aplicación (sin barra de direcciones); si no, el navegador por defecto.
func openBrowser(url string) {
	defer func() { recover() }()
	switch runtime.GOOS {
	case "windows":
		var cands []string
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LocalAppData")} {
			if base == "" {
				continue
			}
			cands = append(cands,
				filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
				filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"),
				filepath.Join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"))
		}
		for _, c := range cands {
			if _, err := os.Stat(c); err == nil {
				if exec.Command(c, "--app="+url, "--window-size=1400,860").Start() == nil {
					return
				}
			}
		}
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		for _, app := range []string{"Google Chrome", "Microsoft Edge", "Brave Browser"} {
			if _, err := os.Stat("/Applications/" + app + ".app"); err == nil {
				if exec.Command("open", "-na", app, "--args", "--app="+url, "--window-size=1400,860").Start() == nil {
					return
				}
			}
		}
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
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
