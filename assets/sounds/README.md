# Sounds

| File | What it is | License |
|---|---|---|
| `bell.mp3` | The closing bell a session ends with while the bell is on in Settings | The template's own (AGPL-3.0-only) |

`bell.mp3` is not a recording. `scripts/gen-bell.mjs` synthesizes it with ffmpeg from five sine
partials, each fading out at its own rate, under a short attack and a one-second fade at the end.
It lasts eight seconds, the room the kit keeps for a closing bell (`CLOSING_BELL_MS` in
`@prokizzle/meditation-catalog`). The encode carries no metadata, so running the script again
writes the same bytes:

```bash
node scripts/gen-bell.mjs   # needs ffmpeg on PATH
```

To use your own bell, replace `bell.mp3` and keep the name. If it is not eight seconds long, set
`player.closingBell.durationMs` in `meditation.config.js` to its length. Keep its license with it.
