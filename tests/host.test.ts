import { describe, expect, test } from "bun:test";
import { createChime, DEFAULT_VOLUME } from "../host.ts";
import { toneOf, TONES } from "../sounds.ts";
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

function recorder() {
  const spawned: string[][] = [];
  return {
    spawned,
    playback: { which: () => "/usr/bin/ffplay", spawn: (command: string[]) => spawned.push(command) },
  };
}

/** The sound files a recorder heard, in order. */
function files(spawned: string[][]): (string | undefined)[] {
  return spawned.map((command) => command.at(-1));
}

function turnEnded(ended: string): PluginActivityEvent {
  return { kind: "turn-ended", ended, conversationId: "c1", conversationTitle: "One", sessionId: "s1", at: 0 };
}

function context(storage = memoryStorage()) {
  return { storage, windowChanged: () => {}, workspace: { id: "w1", name: "Work", folder: "/tmp" } };
}

describe("activity", () => {
  test("plays the moment's default tone", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    chime.activity!(turnEnded("finished"), context());
    expect(files(spawned)).toEqual([toneOf(undefined, "finished").file]);
  });

  test("plays the tone the user picked", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    chime.activity!(turnEnded("finished"), context(memoryStorage({ "tone:finished": "bell" })));
    expect(files(spawned)).toEqual([toneOf("bell", "finished").file]);
  });

  test("applies the stored volume", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    chime.activity!(turnEnded("failed"), context(memoryStorage({ volume: 3 })));
    expect(spawned[0]).toContain("volume=3");
  });

  test("stays silent when muted", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    chime.activity!(turnEnded("failed"), context(memoryStorage({ muted: true })));
    expect(spawned).toEqual([]);
  });

  test("ignores other activity and unknown endings", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    const shared = context();
    chime.activity!({ kind: "turn-started", conversationId: "c1", conversationTitle: "One", sessionId: "s1", at: 0 }, shared);
    chime.activity!(turnEnded("cancelled"), shared);
    expect(spawned).toEqual([]);
  });

  test("plays a burst once", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    const shared = context();
    chime.activity!(turnEnded("finished"), shared);
    chime.activity!(turnEnded("finished"), shared);
    expect(spawned).toHaveLength(1);
  });
});

describe("window", () => {
  test("state reads mute, volume and tones from storage", () => {
    const chime = createChime(recorder().playback);
    expect(chime.window!.state({ storage: memoryStorage(), windowChanged: () => {} })).toEqual({
      muted: false,
      volume: DEFAULT_VOLUME,
      choices: TONES.map(({ id, label }) => ({ id, label })),
      tones: { finished: "complete", failed: "dialog-error", stopped: "bell" },
    });
    expect(
      chime.window!.state({
        storage: memoryStorage({ muted: true, volume: 1.5, "tone:failed": "message" }),
        windowChanged: () => {},
      }),
    ).toMatchObject({ muted: true, volume: 1.5, tones: { failed: "message" } });
  });

  test("toggle flips mute and asks for a redraw", () => {
    const storage = memoryStorage();
    let changed = 0;
    const chime = createChime(recorder().playback);
    const result = chime.window!.action!({ op: "toggle" }, { storage, windowChanged: () => changed++ });
    expect(result).toEqual({ muted: true });
    expect(storage.get("muted")).toBe(true);
    expect(changed).toBe(1);
    chime.window!.action!({ op: "toggle" }, { storage, windowChanged: () => changed++ });
    expect(storage.get("muted")).toBe(false);
  });

  test("set-tone stores a known tone and rejects an unknown moment", () => {
    const storage = memoryStorage();
    const chime = createChime(recorder().playback);
    expect(chime.window!.action!({ op: "set-tone", moment: "stopped", tone: "alarm-clock-elapsed" }, { storage, windowChanged: () => {} })).toEqual({
      moment: "stopped",
      tone: "alarm-clock-elapsed",
    });
    expect(storage.get("tone:stopped")).toBe("alarm-clock-elapsed");
    expect(chime.window!.action!({ op: "set-tone", moment: "nope", tone: "bell" }, { storage, windowChanged: () => {} })).toBeNull();
  });

  test("set-volume stores a clamped multiple", () => {
    const storage = memoryStorage();
    const chime = createChime(recorder().playback);
    expect(chime.window!.action!({ op: "set-volume", volume: 2 }, { storage, windowChanged: () => {} })).toEqual({ volume: 2 });
    expect(storage.get("volume")).toBe(2);
    chime.window!.action!({ op: "set-volume", volume: 10 }, { storage, windowChanged: () => {} });
    expect(storage.get("volume")).toBe(3);
    chime.window!.action!({ op: "set-volume", volume: 0.2 }, { storage, windowChanged: () => {} });
    expect(storage.get("volume")).toBe(1);
  });

  test("test plays the picked tone at the stored volume even when muted", () => {
    const { spawned, playback } = recorder();
    const chime = createChime(playback);
    chime.window!.action!(
      { op: "test", sound: "stopped" },
      { storage: memoryStorage({ muted: true, volume: 2, "tone:stopped": "message" }), windowChanged: () => {} },
    );
    expect(files(spawned)).toEqual([toneOf("message", "stopped").file]);
    expect(spawned[0]).toContain("volume=2");
  });
});
