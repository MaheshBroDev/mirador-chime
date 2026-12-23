/**
 * Mirador's canvas plugin API, version 39, as this plugin uses it. Mirador doesn't publish these types yet, so this is
 * a copy of the parts of its shared/canvas-plugins.ts and shared/canvas-document.ts this plugin uses.
 */

/** What the plugin keeps across conversations and restarts; values are JSON. */
export interface CanvasPluginStorage {
  get(key: string): unknown;
  /** Undefined takes the key out. */
  set(key: string, value: unknown): void;
}

/** The context of the plugin's window and of its activity hook. */
export interface PluginWindowContext {
  storage: CanvasPluginStorage;
  /** Mirador asks `window.state` again soon after, and hands what it returns to the plugin's open windows. */
  windowChanged(): void;
}

/** One thing that happened in a conversation, as the activity hook hears it. */
export type PluginActivity =
  | { kind: "user-message" }
  | { kind: "turn-started" }
  | { kind: "turn-ended"; ended: string }
  | { kind: "tool-started"; toolCallId: string; toolKind: string }
  | { kind: "tool-ended"; toolCallId: string; failed: boolean };

export type PluginActivityEvent = PluginActivity & {
  conversationId: string;
  conversationTitle: string;
  sessionId: string;
  at: number;
};

export interface PluginActivityContext extends PluginWindowContext {
  /** The workspace the conversation works in. */
  workspace: { id: string; name: string; folder: string };
}

/** A window of the plugin's own, drawn by its view with `place` set to "window". */
export interface PluginWindow<State = unknown> {
  state(context: PluginWindowContext): State;
  action?(action: unknown, context: PluginWindowContext): unknown;
}

/** What the host module exports. Mirador calls it in its own process. */
export interface CanvasHost {
  /** A kind of item a plugin's canvas view draws; none here. */
  items: Record<string, unknown>;
  /** A tool the agent can call; none here. */
  tools: Record<string, unknown>;
  /**
   * Every conversation's activity, as it happens. It runs after the event, never holding up the agent.
   */
  activity?(event: PluginActivityEvent, context: PluginActivityContext): void;
  window?: PluginWindow;
}

/** `window.mirador` in the plugin view's frame, as its bridge makes it. */
export interface PluginViewBridge<State = unknown> {
  place: "canvas" | "window" | "tab" | "room-tab";
  /** In the plugin's window: what its `window.state` returns. */
  onState(listener: (state: State) => void): () => void;
  /** In the plugin's window: reaches `window.action`. */
  send(action: unknown): Promise<unknown>;
}

declare global {
  interface Window {
    mirador: PluginViewBridge;
  }
}
