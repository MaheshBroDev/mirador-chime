import type { CanvasHost, CanvasPluginStorage, PluginActivityContext, PluginActivityEvent } from "./mirador/api.ts";
import { momentOf, Sounds, Throttle, type Moment } from "./sounds.ts";

const MUTED = "muted";
const VOLUME = "volume";
const TONE = "tone:";

/** The volume used until the user picks another: the computer's own. */
export const DEFAULT_VOLUME = 1;

/** A stored volume multiple, kept between a quarter of the computer's own volume and 3 times it. */
export function volumeOf(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(3, Math.max(0.25, value));
}

export interface ChimeWindowState {
  muted: boolean;
  /** Why no sound can play, or null when one can. */
  problem: string | null;
  volume: number;
  /** The volumes to offer; none when the player has no volume of its own. */
  volumes: number[];
  choices: { id: string; label: string }[];
  tones: Record<Moment, string | null>;
}

/** The plugin's host, with the sounds and throttling handed in so tests hear nothing. */
export function createChime(sounds = new Sounds(), throttle = new Throttle(1000)): CanvasHost {
  const toneIdFor = (storage: CanvasPluginStorage, moment: Moment) =>
    sounds.toneOf(storage.get(TONE + moment), moment)?.id ?? null;
  const play = (storage: CanvasPluginStorage, moment: Moment) =>
    sounds.play(storage.get(TONE + moment), moment, volumeOf(storage.get(VOLUME)));

  return {
    items: {},
    tools: {},
    activity(event: PluginActivityEvent, context: PluginActivityContext) {
      if (event.kind !== "turn-ended") return;
      if (context.storage.get(MUTED) === true) return;
      const moment = momentOf(event.ended);
      if (!moment || !throttle.take(moment)) return;
      play(context.storage, moment);
    },
    window: {
      state: ({ storage }): ChimeWindowState => {
        const volumes = sounds.volumes();
        return {
          muted: storage.get(MUTED) === true,
          problem: sounds.problem(),
          volume: Math.min(volumeOf(storage.get(VOLUME)), volumes.at(-1) ?? DEFAULT_VOLUME),
          volumes,
          choices: sounds.tones().map(({ id, label }) => ({ id, label })),
          tones: {
            finished: toneIdFor(storage, "finished"),
            failed: toneIdFor(storage, "failed"),
            stopped: toneIdFor(storage, "stopped"),
          },
        };
      },
      action(action, context) {
        const asked = (typeof action === "object" && action !== null ? action : {}) as Record<string, unknown>;
        if (asked.op === "toggle") {
          const muted = context.storage.get(MUTED) !== true;
          context.storage.set(MUTED, muted);
          context.windowChanged();
          return { muted };
        }
        if (asked.op === "set-tone") {
          const moment = typeof asked.moment === "string" ? momentOf(asked.moment) : null;
          const tone = moment && sounds.toneOf(asked.tone, moment);
          if (!tone) return null;
          context.storage.set(TONE + moment, tone.id);
          context.windowChanged();
          return { moment, tone: tone.id };
        }
        if (asked.op === "set-volume") {
          const volume = volumeOf(asked.volume);
          context.storage.set(VOLUME, volume);
          context.windowChanged();
          return { volume };
        }
        if (asked.op === "test") {
          const moment = typeof asked.sound === "string" ? momentOf(asked.sound) : null;
          return moment && play(context.storage, moment) ? { played: moment } : null;
        }
        return null;
      },
    },
  };
}

const chime = createChime();

export default chime;
