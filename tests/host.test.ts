import { describe, expect, test } from "bun:test";
import { createChime, DEFAULT_VOLUME } from "../host.ts";
import { LINUX, Sounds, WINDOWS, type Moment, type SoundSystem } from "../sounds.ts";
import type { CanvasPluginStorage, PluginActivityEvent } from "../mirador/api.ts";

function memoryStorage(initial: Record<string, unknown> = {}): CanvasPluginStorage {
  const values = new Map(Object.entries(initial));
  return {
    get: (key) => values.get(key),
    set: (key, value) => {
      if (value === undefined) values.delete(key);
      else values.set(key, value);
    },
  };
}

function recorder({ system = LINUX, player = "ffplay", installed = (): boolean => true } = {}) {
  const spawned: string[][] = [];
  const sounds = new Sounds(system, {
    which: (command) => (command === player ? `/usr/bin/${command}` : null),
    exists: installed,
    spawn: (command) => void spawned.push(command),
  });
  return { spawned, sounds };
}

/** The sound files a recorder heard, in order. */
function files(spawned: string[][]): (string | undefined)[] {
  return spawned.map((command) => command.at(-1));
}

function fileOf(id: string, system: SoundSystem = LINUX): string | undefined {
  return system.tones.find((tone) => tone.id === id)?.file;
}

function defaultFileOf(moment: Moment): string | undefined {
  return fileOf(LINUX.defaults[moment]);
}

function turnEnded(ended: string): PluginActivityEvent {
  return { kind: "turn-ended", ended, conversationId: "c1", conversationTitle: "One", sessionId: "s1", at: 0 };
}

function context(storage = memoryStorage()) {
  return { storage, windowChanged: () => {}, workspace: { id: "w1", name: "Work", folder: "/tmp" } };
}

describe("activity", () => {
  test("plays the moment's default tone", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    chime.activity!(turnEnded("finished"), context());
    expect(files(spawned)).toEqual([defaultFileOf("finished")]);
  });

  test("plays the tone the user picked", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    chime.activity!(turnEnded("finished"), context(memoryStorage({ "tone:finished": "bell" })));
    expect(files(spawned)).toEqual([fileOf("bell")]);
  });

  test("applies the stored volume", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    chime.activity!(turnEnded("failed"), context(memoryStorage({ volume: 3 })));
    expect(spawned[0]).toContain("volume=3");
  });

  test("stays silent when muted", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    chime.activity!(turnEnded("failed"), context(memoryStorage({ muted: true })));
    expect(spawned).toEqual([]);
  });

  test("ignores other activity and unknown endings", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    const shared = context();
    chime.activity!({ kind: "turn-started", conversationId: "c1", conversationTitle: "One", sessionId: "s1", at: 0 }, shared);
    chime.activity!(turnEnded("cancelled"), shared);
    expect(spawned).toEqual([]);
  });

  test("plays a burst once", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    const shared = context();
    chime.activity!(turnEnded("finished"), shared);
    chime.activity!(turnEnded("finished"), shared);
    expect(spawned).toHaveLength(1);
  });
});

describe("window", () => {
  test("state reads mute, volume and tones from storage", () => {
    const chime = createChime(recorder().sounds);
    expect(chime.window!.state({ storage: memoryStorage(), windowChanged: () => {} })).toEqual({
      muted: false,
      problem: null,
      volume: DEFAULT_VOLUME,
      volumes: [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3],
      choices: LINUX.tones.map(({ id, label }) => ({ id, label })),
      tones: { finished: "complete", failed: "dialog-error", stopped: "bell" },
    });
    expect(
      chime.window!.state({
        storage: memoryStorage({ muted: true, volume: 1.5, "tone:failed": "message" }),
        windowChanged: () => {},
      }),
    ).toMatchObject({ muted: true, volume: 1.5, tones: { failed: "message" } });
  });

  test("state offers no volume above the player's loudest, nor shows one", () => {
    const chime = createChime(recorder({ player: "paplay" }).sounds);
    expect(chime.window!.state({ storage: memoryStorage({ volume: 3 }), windowChanged: () => {} })).toMatchObject({
      volume: 1,
      volumes: [0.25, 0.5, 0.75, 1],
    });
  });

  test("state offers no volumes when the player has none of its own", () => {
    const chime = createChime(recorder({ system: WINDOWS, player: "powershell.exe" }).sounds);
    expect(chime.window!.state({ storage: memoryStorage(), windowChanged: () => {} })).toMatchObject({ problem: null, volumes: [] });
  });

  test("state says what is missing when no sound can play", () => {
    const context = { storage: memoryStorage(), windowChanged: () => {} };
    expect(createChime(recorder({ player: "none" }).sounds).window!.state(context)).toMatchObject({
      problem: LINUX.help.noPlayer,
      volumes: [],
    });
    expect(createChime(recorder({ installed: () => false }).sounds).window!.state(context)).toMatchObject({
      problem: LINUX.help.noTones,
      choices: [],
      tones: { finished: null, failed: null, stopped: null },
    });
  });

  test("toggle flips mute and asks for a redraw", () => {
    const storage = memoryStorage();
    let changed = 0;
    const chime = createChime(recorder().sounds);
    const result = chime.window!.action!({ op: "toggle" }, { storage, windowChanged: () => changed++ });
    expect(result).toEqual({ muted: true });
    expect(storage.get("muted")).toBe(true);
    expect(changed).toBe(1);
    chime.window!.action!({ op: "toggle" }, { storage, windowChanged: () => changed++ });
    expect(storage.get("muted")).toBe(false);
  });

  test("set-tone stores a known tone and rejects an unknown moment", () => {
    const storage = memoryStorage();
    const chime = createChime(recorder().sounds);
    expect(chime.window!.action!({ op: "set-tone", moment: "stopped", tone: "alarm-clock-elapsed" }, { storage, windowChanged: () => {} })).toEqual({
      moment: "stopped",
      tone: "alarm-clock-elapsed",
    });
    expect(storage.get("tone:stopped")).toBe("alarm-clock-elapsed");
    expect(chime.window!.action!({ op: "set-tone", moment: "nope", tone: "bell" }, { storage, windowChanged: () => {} })).toBeNull();
  });

  test("set-tone keeps the stored tone while none is installed", () => {
    const storage = memoryStorage({ "tone:stopped": "message" });
    const chime = createChime(recorder({ installed: () => false }).sounds);
    expect(chime.window!.action!({ op: "set-tone", moment: "stopped", tone: "bell" }, { storage, windowChanged: () => {} })).toBeNull();
    expect(storage.get("tone:stopped")).toBe("message");
  });

  test("set-volume stores a clamped multiple", () => {
    const storage = memoryStorage();
    const chime = createChime(recorder().sounds);
    expect(chime.window!.action!({ op: "set-volume", volume: 2 }, { storage, windowChanged: () => {} })).toEqual({ volume: 2 });
    expect(storage.get("volume")).toBe(2);
    chime.window!.action!({ op: "set-volume", volume: 10 }, { storage, windowChanged: () => {} });
    expect(storage.get("volume")).toBe(3);
    chime.window!.action!({ op: "set-volume", volume: 0.1 }, { storage, windowChanged: () => {} });
    expect(storage.get("volume")).toBe(0.25);
  });

  test("test plays the picked tone at the stored volume even when muted", () => {
    const { spawned, sounds } = recorder();
    const chime = createChime(sounds);
    chime.window!.action!(
      { op: "test", sound: "stopped" },
      { storage: memoryStorage({ muted: true, volume: 2, "tone:stopped": "message" }), windowChanged: () => {} },
    );
    expect(files(spawned)).toEqual([fileOf("message")]);
    expect(spawned[0]).toContain("volume=2");
  });

  test("test says nothing played when no sound could", () => {
    const { spawned, sounds } = recorder({ player: "none" });
    const played = createChime(sounds).window!.action!({ op: "test", sound: "finished" }, { storage: memoryStorage(), windowChanged: () => {} });
    expect(played).toBeNull();
    expect(spawned).toEqual([]);
  });
});
