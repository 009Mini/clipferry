# ClipFerry

This downstream edition of [SyncClipboardCfServer](https://github.com/leeefun/SyncClipboardCfServer) adds a setup guide and sample YuanShu keyboard scripts for sharing text across networks. Windows and macOS use the [official desktop clients](https://github.com/Jeric-X/SyncClipboard/releases). On iPhone and iPad, the two YuanShu actions send or retrieve text on demand without Shortcuts. The copy action uploads the complete system clipboard and verifies the stored text before reporting success. Optional Bark notifications link to the authenticated web UI for images and files. Text previews are off by default.

- [Chinese README](README.md) and [illustrated setup guide](docs/tutorial.md)
- [Security notes](SECURITY.md) and [MIT license](LICENSE)

This service is for a single trusted set of devices. It uses HTTPS but does not implement end-to-end encryption. Do not put credentials, production Cloudflare settings, data exports, or real clipboard screenshots in a public repository.
