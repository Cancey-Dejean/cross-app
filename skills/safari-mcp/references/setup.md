# Safari MCP setup

Requires **macOS** and **Safari 27+** (`/usr/bin/safaridriver --mcp`) or **Safari Technology Preview 247+**.

Confirm:

```bash
/usr/bin/safaridriver --help | grep -e --mcp
```

If `--mcp` is missing, install Safari 27 or [Safari Technology Preview](https://developer.apple.com/safari/download/).

## Enable in Safari

1. Safari → Settings → Advanced → **Show features for web developers**
2. Safari → Settings → Developer → **Allow remote automation and external agents**

STP: same checkboxes inside Safari Technology Preview.

## Claude Code / Codex

```bash
claude mcp add safari-mcp -- "/usr/bin/safaridriver" --mcp
codex mcp add safari-mcp -- "/usr/bin/safaridriver" --mcp
```

STP binary path: `/Applications/Safari Technology Preview.app/Contents/MacOS/safaridriver`

## Failure modes

| Symptom | Fix |
|---|---|
| Tools missing after config | Reload MCP / restart the client |
| Connection refused / not authorized | Enable remote automation in Safari Developer settings |
| `--mcp` unknown | Upgrade to Safari 27 or STP 247+ |
| Wrong browser / Chromium tools | You are not in Safari MCP — do not report the result as Safari verification |

## Privacy

The server is local and does not phone home. Captured DOM, screenshots, and console go to **the connected agent**, not Apple. Isolated automation profile only — no personal Safari data.
