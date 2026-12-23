import type { CanvasHost, CanvasPluginStorage, PluginActivityContext, PluginActivityEvent } from "./mirador/api.ts";
import {
  momentOf,
  playSound,
  Throttle,
  toneOf,
  TONES,
  type Moment,
  type Playback,
  systemPlayback,
} from "./sounds.ts";

const MUTED = "muted";
const VOLUME = "volume";
const TONE = "tone:";

/** The volume multiple used until the user picks another; the system volume here is quiet. */
export const DEFAULT_VOLUME = 2.5;

/** A stored volume multiple, kept between 1 (the system's own) and 3. */
export function volumeOf(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(3, Math.max(1, value));
}

interface ChimeWindowState {
  muted: boolean;
  volume: number;
  choices: { id: string; label: string }[];
  tones: Record<Moment, string>;
}

/** The plugin's host, with playback and throttling handed in so tests hear nothing. */
export function createChime(playback: Playback = systemPlayback, throttle = new Throttle(1000)): CanvasHost {
  const toneFor = (storage: CanvasPluginStorage, moment: Moment) => toneOf(storage.get(TONE + moment), moment);
  const volumeFor = (storage: CanvasPluginStorage) => volumeOf(storage.get(VOLUME));

  return {
    items: {},
    tools: {},
    activity(event: PluginActivityEvent, context: PluginActivityContext) {
      if (event.kind !== "turn-ended") return;
      if (context.storage.get(MUTED) === true) return;
      const moment = momentOf(event.ended);
      if (!moment || !throttle.take(moment)) return;
      playSound(toneFor(context.storage, moment).file, volumeFor(context.storage), playback);
    },
    window: {
      state: (context): ChimeWindowState => ({
        muted: context.storage.get(MUTED) === true,
        volume: volumeFor(context.storage),
        choices: TONES.map(({ id, label }) => ({ id, label })),
        tones: {
          finished: toneFor(context.storage, "finished").id,
          failed: toneFor(context.storage, "failed").id,
          stopped: toneFor(context.storage, "stopped").id,
        },
      }),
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
          if (!moment) return null;
          const tone = toneOf(asked.tone, moment);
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
          if (!moment) return null;
          playSound(toneFor(context.storage, moment).file, volumeFor(context.storage), playback);
          return { played: moment };
        }
        return null;
      },
    },
  };
}

const chime = createChime();

export default chime;
