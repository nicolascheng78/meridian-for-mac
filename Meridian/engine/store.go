package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"syscall"
)

type Vault struct {
	file  string
	aead  cipher.AEAD
	items []Profile
}

const header = "meridian-v1\n"

var errVault = errors.New("Couldn’t unlock the server list. Check your login Keychain. The saved file has been left untouched.")

func newVault(directory string, key []byte) (*Vault, error) {
	if len(key) != 32 {
		return nil, errVault
	}
	if err := os.MkdirAll(directory, 0700); err != nil {
		return nil, errVault
	}
	info, err := os.Lstat(directory)
	if err != nil || !info.IsDir() || int(info.Sys().(*syscall.Stat_t).Uid) != os.Getuid() {
		return nil, errVault
	}
	if err = os.Chmod(directory, 0700); err != nil {
		return nil, errVault
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, errVault
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, errVault
	}
	v := &Vault{file: filepath.Join(directory, "Servers.vault"), aead: aead}
	fi, err := os.Lstat(v.file)
	if errors.Is(err, os.ErrNotExist) {
		return v, nil
	}
	if err != nil || !fi.Mode().IsRegular() || fi.Size() > 2<<20 {
		return nil, errVault
	}
	raw, err := os.ReadFile(v.file)
	if err != nil || !bytes.HasPrefix(raw, []byte(header)) {
		return nil, errVault
	}
	plain, err := aead.Open(nil, nil, raw[len(header):], []byte(header))
	if err != nil {
		return nil, errVault
	}
	defer clear(plain)
	if json.Unmarshal(plain, &v.items) != nil || len(v.items) > 64 {
		return nil, errVault
	}
	for _, p := range v.items {
		if !idPattern.MatchString(p.ID) || validateLocation(p.Location) != nil || p.Secrets.Host != p.Host || p.Port != p.Secrets.Port {
			return nil, errVault
		}
	}
	return v, nil
}

func (v *Vault) write(items []Profile) error {
	if len(items) > 64 {
		return errors.New("Remove an unused server before adding another.")
	}
	plain, err := json.Marshal(items)
	if err != nil {
		return err
	}
	defer clear(plain)
	data := v.aead.Seal([]byte(header), nil, plain, []byte(header))
	temp, err := os.CreateTemp(filepath.Dir(v.file), ".vault-")
	if err != nil {
		return err
	}
	defer os.Remove(temp.Name())
	if _, err = io.Copy(temp, bytes.NewReader(data)); err == nil {
		err = temp.Sync()
	}
	if closeErr := temp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err = os.Rename(temp.Name(), v.file); err != nil {
		return err
	}
	v.items = items
	return nil
}

func (v *Vault) find(id string) (Profile, bool) {
	for _, p := range v.items {
		if p.ID == id {
			return p, true
		}
	}
	return Profile{}, false
}
func (v *Vault) change(p Profile, remove bool) error {
	items := make([]Profile, 0, len(v.items)+1)
	found := false
	for _, old := range v.items {
		if old.ID == p.ID {
			found = true
			if !remove {
				items = append(items, p)
			}
		} else {
			items = append(items, old)
		}
	}
	if !remove && !found {
		items = append(items, p)
	}
	if err := v.write(items); err != nil {
		return errors.New("Couldn’t save the server list. Check disk space and try again.")
	}
	return nil
}
