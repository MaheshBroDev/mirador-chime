import { describe, expect, test } from "bun:test";
import { DEFAULT_TONE, momentOf, playerArgs, playerCommand, playSound, Throttle, toneOf, TONES } from "../sounds.ts";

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

describe("TONES", () => {
  test("offers each tone once, with a label and a file", () => {
    expect(TONES.length).toBeGreaterThan(50);
    expect(new Set(TONES.map((tone) => tone.id)).size).toBe(TONES.length);
    for (const tone of TONES) {
      expect(tone.label.length).toBeGreaterThan(0);
      expect(tone.file.startsWith("/")).toBe(true);
    }
  });
});

describe("toneOf", () => {
  test("finds a tone by id", () => {
    expect(toneOf("bell", "finished").id).toBe("bell");
  });

  test("falls back to the moment's default for anything unknown", () => {
    expect(toneOf(undefined, "failed").id).toBe(DEFAULT_TONE.failed);
    expect(toneOf("no such tone", "stopped").id).toBe(DEFAULT_TONE.stopped);
    expect(toneOf(42, "finished").id).toBe(DEFAULT_TONE.finished);
  });

  test("every default is an offered tone", () => {
    for (const id of Object.values(DEFAULT_TONE)) expect(TONES.some((tone) => tone.id === id)).toBe(true);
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

describe("playerCommand", () => {
  test("prefers ffplay, then paplay, then pw-play", () => {
    const all = (command: string) => (["ffplay", "paplay", "pw-play"].includes(command) ? `/usr/bin/${command}` : null);
    expect(playerCommand(all)).toBe("/usr/bin/ffplay");
    expect(playerCommand((command) => (command === "paplay" ? "/usr/bin/paplay" : null))).toBe("/usr/bin/paplay");
    expect(playerCommand((command) => (command === "pw-play" ? "/usr/bin/pw-play" : null))).toBe("/usr/bin/pw-play");
  });

  test("is null when there is no player", () => {
    expect(playerCommand(() => null)).toBeNull();
  });
});

describe("playerArgs", () => {
  test("asks ffplay for a headless, boosted play", () => {
    expect(playerArgs("/usr/bin/ffplay", "/s/x.oga", 2.5)).toEqual([
      "/usr/bin/ffplay",
      "-nodisp",
      "-autoexit",
      "-loglevel",
      "quiet",
      "-af",
      "volume=2.5",
      "/s/x.oga",
    ]);
  });

  test("plain players get only the file", () => {
    expect(playerArgs("/usr/bin/paplay", "/s/x.oga", 2.5)).toEqual(["/usr/bin/paplay", "/s/x.oga"]);
  });
});

describe("playSound", () => {
  test("spawns the first player with the file and the volume", () => {
    const spawned: string[][] = [];
    const played = playSound("/s/x.oga", 2, {
      which: () => "/usr/bin/ffplay",
      spawn: (command) => spawned.push(command),
    });
    expect(played).toBe(true);
    expect(spawned).toEqual([["/usr/bin/ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet", "-af", "volume=2", "/s/x.oga"]]);
  });

  test("does nothing without a player", () => {
    const spawned: string[][] = [];
    const played = playSound("/s/x.oga", 2, { which: () => null, spawn: (command) => spawned.push(command) });
    expect(played).toBe(false);
    expect(spawned).toEqual([]);
  });

  test("swallows a player that fails to start", () => {
    const played = playSound("/s/x.oga", 2, {
      which: () => "/usr/bin/ffplay",
      spawn: () => {
        throw new Error("no audio device");
      },
    });
    expect(played).toBe(false);
  });
});
