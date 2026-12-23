/** A turn ending this plugin has a sound for. */
export type Moment = "finished" | "failed" | "stopped";

/** One sound the user can pick for a moment. */
export interface Tone {
  id: string;
  label: string;
  file: string;
}

const FREEDESKTOP = "/usr/share/sounds/freedesktop/stereo";
const GNOME = "/usr/share/sounds/gnome/default/alerts";
const MATE = "/usr/share/sounds/mate/default/alerts";
const ICONS = "/usr/share/sounds/sound-icons";

/** A readable label from a sound file's stem: "message-new-instant" becomes "Message new instant". */
function labelOf(stem: string): string {
  const [first, ...rest] = stem.split("-");
  return [first[0].toUpperCase() + first.slice(1), ...rest].join(" ");
}

function tonesIn(folder: string, extension: string, stems: string[]): Tone[] {
  return stems.map((stem) => ({ id: stem, label: labelOf(stem), file: `${folder}/${stem}.${extension}` }));
}

/** The tones the plugin's window offers: every alert sound of this Linux setup, the common ones first. */
export const TONES: Tone[] = [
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

/** The tone each moment plays until the user picks another. */
export const DEFAULT_TONE: Record<Moment, string> = {
  finished: "complete",
  failed: "dialog-error",
  stopped: "bell",
};

/** The moment an `ended` value means, or null for one this plugin has no sound for. */
export function momentOf(ended: string): Moment | null {
  return ended === "finished" || ended === "failed" || ended === "stopped" ? ended : null;
}

/** The tone with this id, or the moment's default for anything unknown. */
export function toneOf(id: unknown, moment: Moment): Tone {
  const wanted = typeof id === "string" ? id : DEFAULT_TONE[moment];
  return TONES.find((tone) => tone.id === wanted) ?? TONES.find((tone) => tone.id === DEFAULT_TONE[moment]) ?? TONES[0];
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
  spawn(command: string[]): void;
}

export const systemPlayback: Playback = {
  which: (command) => Bun.which(command),
  spawn: (command) => {
    Bun.spawn(command, { stdio: ["ignore", "ignore", "ignore"] });
  },
};

/**
 * The first player this computer has, in order of preference: ffplay can amplify past the
 * system volume, which is what makes a quiet sound audible; the others only play at it.
 */
export function playerCommand(which: Playback["which"]): string | null {
  for (const command of ["ffplay", "paplay", "pw-play"]) {
    const path = which(command);
    if (path) return path;
  }
  return null;
}

/** The command that plays a file, louder than the system volume by `volume` when the player can. */
export function playerArgs(player: string, file: string, volume: number): string[] {
  if (player.endsWith("ffplay")) return [player, "-nodisp", "-autoexit", "-loglevel", "quiet", "-af", `volume=${volume}`, file];
  return [player, file];
}

/** Plays a sound file without waiting for it; does nothing when there is no player, and never throws. */
export function playSound(file: string, volume = 1, playback: Playback = systemPlayback): boolean {
  const player = playerCommand(playback.which);
  if (!player) return false;
  try {
    playback.spawn(playerArgs(player, file, volume));
  } catch {
    return false;
  }
  return true;
}
