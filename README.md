# Meridian for Mac

[Try the interactive demo](https://nicolascheng78.github.io/meridian-for-mac/) · [Setup guide](https://nicolascheng78.github.io/meridian-for-mac/guide.html) · [Preview release](https://github.com/nicolascheng78/meridian-for-mac/releases/tag/v1.0.0-preview.1)

A personal OpenVPN client for the Mac menu bar. Add a fresh Linux VPS in each country you want to connect through. Meridian guides server setup over SSH, keeps the local server list encrypted and provides a read-only safety review. An optional DeepSeek explanation uses your own API key.

> **Early build for testing.** Targets macOS 13 and later on Apple silicon and Intel. The app is ad hoc signed and has no Apple notarization. Native Mac launch, Keychain, authorization, routing, and a live DeepSeek account still need testing. There is no kill switch. Traffic may return to your ordinary connection if the VPN drops.

[![Meridian above Marina Bay, with the Mac menu open](docs/assets/postcard.jpg)](https://nicolascheng78.github.io/meridian-for-mac/)

## Download and set up

[Download the Mac preview](https://nicolascheng78.github.io/meridian-for-mac/downloads/Meridian-Mac.zip) · [Get the full corresponding source](https://nicolascheng78.github.io/meridian-for-mac/downloads/Meridian-Full-Source.zip) · [Offline guide](https://nicolascheng78.github.io/meridian-for-mac/downloads/Meridian-Guide.html) · [SHA-256 checksums](https://nicolascheng78.github.io/meridian-for-mac/downloads/SHA256SUMS.txt)

1. Read the [verification record](Meridian/TESTING.md) and confirm you trust the download before granting it administrator access. Keep macOS security protections enabled.
2. Open the included guide and check your Mac before renting a VPS. For one person, start with Ubuntu 24.04 LTS, a public IPv4 address, one shared CPU, 1 GB RAM, 20 GB SSD and about 1 TB of monthly transfer.
3. Choose **Add your first server**, verify the host fingerprint through your provider’s console and complete setup on a new machine. Install only on a single-purpose server you administer.
4. Use **Safety check** to review the saved profile. **Check VPS too** signs in to the trusted host and reads server settings. DeepSeek only receives a report when you preview it and choose to send. These checks cannot rule out compromise.

Review the hosting provider’s policies, local rules and any service location requirements. Access to particular networks or sites is not guaranteed. Hosting and optional API usage are separately billed.

## Website

GitHub Pages serves [docs/](docs/) at [nicolascheng78.github.io/meridian-for-mac](https://nicolascheng78.github.io/meridian-for-mac/). The site has no application backend. The menu bar uses sample data. All demo controls and guide calculations run in the browser. Never enter a server password, SSH key or API key on the website.

[Site maintenance and tests](studio/README.md) cover the illustrations, animation, setup guide, offline packaging and public file integrity.

## Development

Read [the implementation and build guide](Meridian/README.md) and [the test record](Meridian/TESTING.md). The full source ZIP includes upstream OpenVPN 2.6.24 and OpenSSL 3.5.10 releases. Preserve the corresponding source and component notices when redistributing the app.

Do not post credentials, private keys, addresses or unredacted configuration files in issues.
