import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LINUX,
  MACOS,
  momentOf,
  Sounds,
  soundSystemOf,
  systemPlayback,
  Throttle,
  WINDOWS,
  type Playback,
  type SoundSystem,
} from "../sounds.ts";

const SYSTEMS: [string, SoundSystem][] = [
  ["Linux", LINUX],
  ["macOS", MACOS],
  ["Windows", WINDOWS],
];

/** A computer with these players and every sound file, unless told otherwise, that records what it is asked to start. */
function computer(players: string[], playback: Partial<Playback> = {}) {
  const spawned: string[][] = [];
  return {
    spawned,
    playback: {
      which: (command: string) => (players.includes(command) ? `/bin/${command}` : null),
      exists: () => true,
      spawn: (command: string[]) => void spawned.push(command),
      ...playback,
    },
  };
}

function fileOf(system: SoundSystem, id: string): string {
  return system.tones.find((tone) => tone.id === id)!.file;
}

describe("momentOf", () => {
  test("maps the three turn endings", () => {
    expect(momentOf("finished")).toBe("finished");
    expect(momentOf("failed")).toBe("failed");
    expect(momentOf("stopped")).toBe("stopped");
  });

  test("has no sound for anything else", () => {
    expect(momentOf("cancelled")).toBeNull();
    expect(momentOf("")).toBeNull();
  });
});

describe("soundSystemOf", () => {
  test("knows macOS and Windows, and takes anything else for Linux", () => {
    expect(soundSystemOf("darwin")).toBe(MACOS);
    expect(soundSystemOf("win32")).toBe(WINDOWS);
    expect(soundSystemOf("linux")).toBe(LINUX);
    expect(soundSystemOf("freebsd")).toBe(LINUX);
  });
});

describe.each(SYSTEMS)("the sounds of %s", (_name, system) => {
  test("offer each tone once, with a label and a file", () => {
    expect(new Set(system.tones.map((tone) => tone.id)).size).toBe(system.tones.length);
    for (const tone of system.tones) {
      expect(tone.label.length).toBeGreaterThan(0);
      expect(tone.file).toContain(tone.id);
    }
  });

  test("have every default among them", () => {
    for (const id of Object.values(system.defaults)) expect(system.tones.some((tone) => tone.id === id)).toBe(true);
  });
});

describe("toneOf", () => {
  const sounds = new Sounds(LINUX, computer([]).playback);

  test("finds a tone by id", () => {
    expect(sounds.toneOf("bell", "finished")?.id).toBe("bell");
  });

  test("falls back to the moment's default for anything unknown", () => {
    expect(sounds.toneOf(undefined, "failed")?.id).toBe(LINUX.defaults.failed);
    expect(sounds.toneOf("no such tone", "stopped")?.id).toBe(LINUX.defaults.stopped);
    expect(sounds.toneOf(42, "finished")?.id).toBe(LINUX.defaults.finished);
  });

  test("falls back to the default when the picked tone isn't installed", () => {
    const missing = fileOf(LINUX, "xylofon");
    const without = new Sounds(LINUX, computer([], { exists: (file) => file !== missing }).playback);
    expect(without.toneOf("xylofon", "finished")?.id).toBe(LINUX.defaults.finished);
  });

  test("falls back to an installed tone when the default isn't there either", () => {
    const only = fileOf(LINUX, "glass");
    const oneTone = new Sounds(LINUX, computer([], { exists: (file) => file === only }).playback);
    expect(oneTone.tones().map((tone) => tone.id)).toEqual(["glass"]);
    expect(oneTone.toneOf(undefined, "failed")?.id).toBe("glass");
  });

  test("is null when no tone is installed", () => {
    expect(new Sounds(LINUX, computer([], { exists: () => false }).playback).toneOf("bell", "finished")).toBeNull();
  });
});

describe("Throttle", () => {
  test("lets a key through once per interval", () => {
    let at = 0;
    const throttle = new Throttle(1000, () => at);
    expect(throttle.take("finished")).toBe(true);
    at = 500;
    expect(throttle.take("finished")).toBe(false);
    at = 1000;
    expect(throttle.take("finished")).toBe(true);
  });

  test("keeps keys independent", () => {
    const throttle = new Throttle(1000, () => 0);
    expect(throttle.take("finished")).toBe(true);
    expect(throttle.take("failed")).toBe(true);
  });
});

describe("play", () => {
  const played = (system: SoundSystem, players: string[], volume: number, id?: string) => {
    const { spawned, playback } = computer(players);
    expect(new Sounds(system, playback).play(id, "finished", volume)).toBe(true);
    return spawned;
  };

  test("prefers ffplay on Linux, headless and boosted", () => {
    expect(played(LINUX, ["pw-play", "paplay", "ffplay"], 2.5)).toEqual([
      ["/bin/ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet", "-af", "volume=2.5", fileOf(LINUX, "complete")],
    ]);
  });

  test("gives paplay and pw-play the volume, up to the computer's own", () => {
    expect(played(LINUX, ["pw-play", "paplay"], 0.5)).toEqual([["/bin/paplay", "--volume=52016", fileOf(LINUX, "complete")]]);
    expect(played(LINUX, ["pw-play"], 0.5)).toEqual([["/bin/pw-play", "--volume=0.5", fileOf(LINUX, "complete")]]);
    expect(played(LINUX, ["pw-play"], 3)).toEqual([["/bin/pw-play", "--volume=1", fileOf(LINUX, "complete")]]);
  });

  test("uses afplay on macOS", () => {
    expect(played(MACOS, ["afplay", "ffplay"], 1.5)).toEqual([["/bin/afplay", "-v", "1.5", fileOf(MACOS, "Glass")]]);
  });

  test("uses PowerShell on Windows, also for a file with spaces in its name", () => {
    const [command] = played(WINDOWS, ["powershell.exe"], 1, "Windows Notify");
    expect(command?.[0]).toBe("/bin/powershell.exe");
    expect(command?.at(-1)).toBe(`(New-Object System.Media.SoundPlayer '${fileOf(WINDOWS, "Windows Notify")}').PlaySync()`);
  });

  test("keeps an apostrophe in a file's path from ending PowerShell's string", () => {
    const file = "C:\\it's here\\chimes.wav";
    const [command] = played({ ...WINDOWS, tones: [{ id: "chimes", label: "Chimes", file }] }, ["powershell.exe"], 1);
    expect(command?.at(-1)).toContain("'C:\\it''s here\\chimes.wav'");
  });

  test("prefers ffplay on Windows, for its volume", () => {
    expect(played(WINDOWS, ["powershell.exe", "ffplay"], 0.5)[0]).toContain("volume=0.5");
  });

  test("does nothing without a player or a sound file", () => {
    const noPlayer = computer([]);
    const noFiles = computer(["ffplay"], { exists: () => false });
    for (const { spawned, playback } of [noPlayer, noFiles]) {
      expect(new Sounds(LINUX, playback).play("bell", "finished", 1)).toBe(false);
      expect(spawned).toEqual([]);
    }
  });

  test("swallows a player that fails to start", () => {
    const { playback } = computer(["ffplay"], {
      spawn: () => {
        throw new Error("no audio device");
      },
    });
    expect(new Sounds(LINUX, playback).play("bell", "finished", 1)).toBe(false);
  });
});

describe("problem", () => {
  test("is null when a sound can play", () => {
    expect(new Sounds(LINUX, computer(["pw-play"]).playback).problem()).toBeNull();
  });

  test("names what is missing", () => {
    expect(new Sounds(LINUX, computer([]).playback).problem()).toBe(LINUX.help.noPlayer);
    expect(new Sounds(LINUX, computer(["ffplay"], { exists: () => false }).playback).problem()).toBe(LINUX.help.noTones);
  });
});

describe("systemPlayback", () => {
  test("starts players in a locale with decimal points", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "chime-")), "locale");
    systemPlayback.spawn([process.execPath, "-e", `require("fs").writeFileSync(${JSON.stringify(file)}, process.env.LC_ALL ?? "")`]);
    while (!existsSync(file) || readFileSync(file, "utf8") === "") await Bun.sleep(10);
    expect(readFileSync(file, "utf8")).toBe("C");
  });
});
