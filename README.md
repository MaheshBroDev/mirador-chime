# Chime

A plugin for [Mirador](https://github.com/getmirador/mirador) that plays a short sound when a conversation's turn ends - whichever agent runs it.

| The turn | macOS | Windows | Linux |
| --- | --- | --- | --- |
| finished | Glass | Chimes | Complete |
| failed | Basso | Chord | Dialog error |
| stopped by you | Pop | Ding | Bell |

Pick any of the system sounds installed on the computer for each moment, set the volume, mute them all, or preview each sound - all in the plugin's window.

The sounds play on the computer that runs Mirador, not on a phone or another computer that has it open.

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

## What it plays with

| | Sounds | Player, the first one found | Volume |
| --- | --- | --- | --- |
| macOS | `/System/Library/Sounds` | `afplay` | 25% to 300% |
| Windows | `%SystemRoot%\Media` | `ffplay` | 25% to 300% |
| | | Windows PowerShell | the computer's own |
| Linux | the freedesktop, GNOME, MATE and sound-icons themes | `ffplay` | 25% to 300% |
| | | `paplay` or `pw-play` | 25% to 100% |

macOS and Windows come with all they need. On Linux, install a player and a sound theme if the desktop has none, such as `pulseaudio-utils` and `sound-theme-freedesktop` on Debian and Ubuntu. When no sound can play, the plugin's window says what is missing.

## License

[MIT](LICENSE)
