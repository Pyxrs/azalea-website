# Azalea SMP website

https://azalea.pyxrs.com: live server status, both BlueMaps, player-count history,
leaderboards and player pages, and how to join. It's a Bun server with a Svelte 5
page built by Vite. It runs on `lab` as the `azalea` container. It used to be a
static Vite page on GitHub Pages; Pages was turned off on 2026-12-16.

## How it works

- `server/main.ts` pings both Minecraft servers every 30 s (server list ping, `server/ping.ts`).
  It keeps the live status, pushes it to open pages over server-sent events (`/api/live`), and
  writes a row per server every 5 minutes plus play sessions to SQLite (`/data/azalea.db`).
- `/import` is written once a minute by the host timer `lab-azalea-export`
  (`/usr/local/sbin/lab-azalea-export`, runs as root). It copies only what the site shows out of
  the AMP instances: names, vanilla stats, mod lists, AMP state (running / asleep) and block
  activity from the Ledger mod. The container never sees the AMP folders.
- History from before the site started recording (Season 3, Jan–Feb 2026) comes from Ledger
  block activity: who did something in each 10 minutes. Those points are drawn dashed and
  labelled "estimated", because people who are AFK don't show up in them.
- Skins come from Mojang through the server (`/api/skin/<uuid>.png`, cached 12 h), so visitors'
  browsers make no third-party requests. The maps are iframes of `maps.pyxrs.com` (BlueMap
  inside each server; Creative's map is off while Creative sleeps).

## Gallery

Pictures go in `~/dev/azalea/gallery` on lab (SMB: `\\lab\dev\azalea\gallery`): PNG, JPEG,
WebP or GIF, up to 25 MB, names of letters, digits, spaces and `._()-`. Optional
`captions.json` there: `{"file name.png": "caption"}`. Newest first. The Gallery link appears
in the menu once there's a picture.

## Settings

`/srv/docker/azalea/site.json` (see `config/site.example.json`): tagline, announcement banner,
Discord invite, server addresses and ping ports, map URLs, recommended client mods, rules, and
`hiddenPlayers` (names or UUIDs that never appear). Restart the container after editing:
`sudo docker restart azalea`.

## Change and deploy

```sh
cd /srv/docker
sudo docker compose build azalea && sudo docker compose up -d azalea
```

The type check is `bun run check`. Bun isn't installed on lab, so run it in the Bun image:

```sh
podman run --rm --userns=keep-id -e HOME=/tmp -v "$PWD":/src -w /src docker.io/oven/bun:1.5.0-slim \
  sh -c "bun install && bun run check"
```

`bun install` also updates `bun.lock` after a change in `package.json`; the image is built from
exactly what's locked there. It refuses npm packages less than a day old (`bunfig.toml`).

## Pages

`/` home (status, players on now, recently on) · `/map`, `/map/<server>` · `/stats` (players
online, players per day, busiest times; 24h to all time) · `/players` (leaderboards) ·
`/players/<name>` · `/join`.
