// Package server embeds the reviewed VPS installer. No network scripts are fetched.
package server

import _ "embed"

//go:embed install.sh
var Install string

//go:embed firewall.sh
var Firewall string

//go:embed uninstall.sh
var Uninstall string

//go:embed check.sh
var Check string
