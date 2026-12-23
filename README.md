# Chime

A plugin for [Mirador](https://github.com/getmirador/mirador) that plays a short sound when a conversation's turn ends - whichever agent runs it.

| The turn | Default sound |
| --- | --- |
| finished | Complete |
| failed | Dialog error |
| stopped by you | Bell |

Pick any of 67 tones from the system sound themes for each moment, set the volume from 100% to 300%, mute them all, or preview each sound - all in the plugin's window.

## Install

From the official catalog, once Chime is listed: **Plugins…** in Mirador, then install Chime and restart Mirador.

From this repository: in **Plugins…**, add `https://github.com/MaheshBroDev/mirador-chime.git`. Mirador clones it, runs `bun install && bun run build`, and uses it from its next restart.

For development, from a local folder:

```bash
bun install
bun run build
```

Then add the folder in **Plugins…** and restart Mirador.

## What it hears

Mirador's plugin activity hook reports each conversation's turns, so Chime hears every conversation in the app. Permission prompts and questions never reach plugins, so those stay silent. Subagent and routine conversations fire turns too, and chime along.

## Develop

```bash
bun install
bun run typecheck
bun test tests
bun run build
```

It plays sounds with `ffplay`, `paplay` or `pw-play`, whichever it finds first - on Linux with a desktop sound theme. Where there is no player, it stays silent.

## License

[MIT](LICENSE)
