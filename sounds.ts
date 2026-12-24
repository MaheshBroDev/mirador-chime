import { existsSync } from "node:fs";
import { join } from "node:path";

/** A turn ending this plugin has a sound for. */
export type Moment = "finished" | "failed" | "stopped";

/** One sound the user can pick for a moment. */
export interface Tone {
  id: string;
  label: string;
  file: string;
}

/** A program that plays a sound file. */
export interface Player {
  command: string;
  /** The loudest volume it can play at, 1 being the computer's own; null when it has no volume of its own. */
  loudest: number | null;
  args(file: string, volume: number): string[];
}

/** What one operating system plays sounds with, the preferred player first. */
export interface SoundSystem {
  tones: Tone[];
  defaults: Record<Moment, string>;
  players: Player[];
  /** What the user can do when none of the players, or none of the tones, is there. */
  help: { noPlayer: string; noTones: string };
}

const FREEDESKTOP = "/usr/share/sounds/freedesktop/stereo";
const GNOME = "/usr/share/sounds/gnome/default/alerts";
const MATE = "/usr/share/sounds/mate/default/alerts";
const ICONS = "/usr/share/sounds/sound-icons";
const MACOS_SOUNDS = "/System/Library/Sounds";
const WINDOWS_MEDIA = join(process.env.SystemRoot ?? "C:\\Windows", "Media");

/** A readable label from a sound file's stem: "message-new-instant" becomes "Message new instant". */
function labelOf(stem: string): string {
  const [first, ...rest] = stem.split("-");
  return [first[0].toUpperCase() + first.slice(1), ...rest].join(" ");
}

function tonesIn(folder: string, extension: string, stems: string[]): Tone[] {
  return stems.map((stem) => ({ id: stem, label: labelOf(stem), file: join(folder, `${stem}.${extension}`) }));
}

const LINUX_TONES: Tone[] = [
  ...tonesIn(FREEDESKTOP, "oga", [
    "complete",
    "message-new-instant",
    "message",
    "bell",
    "dialog-information",
    "dialog-warning",
    "dialog-error",
    "window-attention",
    "window-question",
    "alarm-clock-elapsed",
    "audio-volume-change",
    "camera-shutter",
    "device-added",
    "device-removed",
    "network-connectivity-established",
    "network-connectivity-lost",
    "onboard-key-feedback",
    "phone-incoming-call",
    "phone-outgoing-busy",
    "phone-outgoing-calling",
    "power-plug",
    "power-unplug",
    "screen-capture",
    "service-login",
    "service-logout",
    "suspend-error",
    "trash-empty",
  ]),
  ...tonesIn(GNOME, "ogg", ["click", "hum", "string", "swing"]),
  ...tonesIn(MATE, "ogg", ["bark", "drip", "glass", "sonar"]),
  ...tonesIn(ICONS, "wav", [
    "canary-long",
    "cembalo-1",
    "cembalo-2",
    "cembalo-3",
    "cembalo-6",
    "cembalo-10",
    "cembalo-11",
    "cembalo-12",
    "chord-7",
    "cockchafer-gentleman-1",
    "cymbaly-1",
    "electric-piano-3",
    "glass-water-1",
    "guitar-12",
    "guitar-13",
    "gummy-cat-2",
    "klavichord-4",
    "percussion-10",
    "percussion-12",
    "percussion-28",
    "percussion-50",
    "piano-3",
    "pipe",
    "pisk-down-cink",
    "pisk-down",
    "pisk-up-cink",
    "pisk-up",
    "prompt",
    "trumpet-1",
    "trumpet-12",
    "violoncello-7",
    "xylofon",
  ]),
];

const MACOS_TONES = tonesIn(MACOS_SOUNDS, "aiff", [
  "Glass",
  "Basso",
  "Pop",
  "Blow",
  "Bottle",
  "Frog",
  "Funk",
  "Hero",
  "Morse",
  "Ping",
  "Purr",
  "Sosumi",
  "Submarine",
  "Tink",
]);

const WINDOWS_TONES = tonesIn(WINDOWS_MEDIA, "wav", [
  "chimes",
  "chord",
  "ding",
  "notify",
  "tada",
  "Windows Background",
  "Windows Critical Stop",
  "Windows Ding",
  "Windows Error",
  "Windows Exclamation",
  "Windows Foreground",
  "Windows Message Nudge",
  "Windows Notify",
  "Windows Notify Calendar",
  "Windows Notify Email",
  "Windows Notify Messaging",
  "Windows Notify System Generic",
  "Windows Print complete",
  "Windows Proximity Connection",
  "Windows Proximity Notification",
  "Windows Unlock",
]);

const FFPLAY: Player = {
  command: "ffplay",
  loudest: 3,
  args: (file, volume) => ["-nodisp", "-autoexit", "-loglevel", "quiet", "-af", `volume=${volume}`, file],
};

const AFPLAY: Player = {
  command: "afplay",
  loudest: 3,
  args: (file, volume) => ["-v", String(volume), file],
};

const PULSEAUDIO_FULL_VOLUME = 65536;

/** PulseAudio cubes its volumes, so the cube root makes half the volume as loud as with the other players. */
const pulseAudioVolume = (volume: number) => Math.round(Math.cbrt(volume) * PULSEAUDIO_FULL_VOLUME);

const PAPLAY: Player = {
  command: "paplay",
  loudest: 1,
  args: (file, volume) => [`--volume=${pulseAudioVolume(volume)}`, file],
};

const PW_PLAY: Player = {
  command: "pw-play",
  loudest: 1,
  args: (file, volume) => [`--volume=${volume}`, file],
};

const POWERSHELL: Player = {
  command: "powershell.exe",
  loudest: null,
  args: (file) => [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `(New-Object System.Media.SoundPlayer '${file.replaceAll("'", "''")}').PlaySync()`,
  ],
};

export const LINUX: SoundSystem = {
  tones: LINUX_TONES,
  defaults: { finished: "complete", failed: "dialog-error", stopped: "bell" },
  players: [FFPLAY, PAPLAY, PW_PLAY],
  help: {
    noPlayer: "No sound can play: install ffplay (it comes with FFmpeg), paplay or pw-play.",
    noTones: "No sound can play: install a sound theme, such as sound-theme-freedesktop.",
  },
};

export const MACOS: SoundSystem = {
  tones: MACOS_TONES,
  defaults: { finished: "Glass", failed: "Basso", stopped: "Pop" },
  players: [AFPLAY],
  help: {
    noPlayer: "No sound can play: macOS's afplay isn't on the PATH.",
    noTones: `No sound can play: ${MACOS_SOUNDS} has none of the sounds of macOS.`,
  },
};

export const WINDOWS: SoundSystem = {
  tones: WINDOWS_TONES,
  defaults: { finished: "chimes", failed: "chord", stopped: "ding" },
  players: [FFPLAY, POWERSHELL],
  help: {
    noPlayer: "No sound can play: Windows PowerShell isn't on the PATH.",
    noTones: `No sound can play: ${WINDOWS_MEDIA} has none of the sounds of Windows.`,
  },
};

export function soundSystemOf(platform: NodeJS.Platform): SoundSystem {
  if (platform === "darwin") return MACOS;
  if (platform === "win32") return WINDOWS;
  return LINUX;
}

/** The moment an `ended` value means, or null for one this plugin has no sound for. */
export function momentOf(ended: string): Moment | null {
  return ended === "finished" || ended === "failed" || ended === "stopped" ? ended : null;
}

/** Says yes at most once per key each interval, so a burst of turns plays one sound. */
export class Throttle {
  private last = new Map<string, number>();

  constructor(
    private readonly intervalMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  take(key: string): boolean {
    const at = this.now();
    const last = this.last.get(key);
    if (last !== undefined && at - last < this.intervalMs) return false;
    this.last.set(key, at);
    return true;
  }
}

/** How a sound reaches the speakers, so tests can stand in for it. */
export interface Playback {
  which(command: string): string | null;
  exists(file: string): boolean;
  spawn(command: string[]): void;
}

export const systemPlayback: Playback = {
  which: (command) => Bun.which(command),
  exists: existsSync,
  spawn: (command) => {
    // pw-play before PipeWire 1.4 reads "0.5" as 0 in a locale with decimal commas.
    const env = { ...process.env, LC_ALL: "C" };
    Bun.spawn(command, { stdio: ["ignore", "ignore", "ignore"], windowsHide: true, env });
  },
};

const VOLUMES = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3];

/** The sounds of this computer: those of its operating system that are installed, and the first player it has. */
export class Sounds {
  constructor(
    private readonly system: SoundSystem = soundSystemOf(process.platform),
    private readonly playback: Playback = systemPlayback,
  ) {}

  tones(): Tone[] {
    return this.system.tones.filter((tone) => this.playback.exists(tone.file));
  }

  /** The tone with this id, else the moment's default, else any that is installed. */
  toneOf(id: unknown, moment: Moment): Tone | null {
    const tones = this.tones();
    const withId = (wanted: unknown) => tones.find((tone) => tone.id === wanted);
    return withId(id) ?? withId(this.system.defaults[moment]) ?? tones[0] ?? null;
  }

  /** The volumes the player can play at; none when it has no volume of its own. */
  volumes(): number[] {
    const loudest = this.player()?.loudest ?? 0;
    return VOLUMES.filter((volume) => volume <= loudest);
  }

  /** Why no sound can play, for the user; null when one can. */
  problem(): string | null {
    if (!this.player()) return this.system.help.noPlayer;
    return this.tones().length === 0 ? this.system.help.noTones : null;
  }

  /** Starts the moment's sound without waiting for it, and says whether it could; never throws. */
  play(id: unknown, moment: Moment, volume: number): boolean {
    const player = this.player();
    const tone = this.toneOf(id, moment);
    if (!player || !tone) return false;
    try {
      this.playback.spawn([player.path, ...player.args(tone.file, Math.min(volume, player.loudest ?? volume))]);
    } catch {
      return false;
    }
    return true;
  }

  private player(): (Player & { path: string }) | null {
    for (const player of this.system.players) {
      const path = this.playback.which(player.command);
      if (path) return { ...player, path };
    }
    return null;
  }
}
