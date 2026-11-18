//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

// En Windows la consola usa por defecto otra página de códigos: activamos
// UTF-8 para que las tildes y la ñ se vean bien, y ponemos título a la ventana.
func init() {
	k := syscall.NewLazyDLL("kernel32.dll")
	if p := k.NewProc("SetConsoleOutputCP"); p.Find() == nil {
		p.Call(65001)
	}
	if p := k.NewProc("SetConsoleTitleW"); p.Find() == nil {
		t, _ := syscall.UTF16PtrFromString("Último Refugio - servidor (no cerrar mientras jugáis)")
		p.Call(uintptr(unsafe.Pointer(t)))
	}
}
