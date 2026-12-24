import type { ChimeWindowState } from "../host.ts";
import type { Moment } from "../sounds.ts";
import type { PluginViewBridge } from "../mirador/api.ts";
import styles from "./styles.css" with { type: "text" };

const bridge = window.mirador as PluginViewBridge<ChimeWindowState>;

const moments: { moment: Moment; label: string }[] = [
  { moment: "finished", label: "Turn finished" },
  { moment: "failed", label: "Turn failed" },
  { moment: "stopped", label: "Turn stopped" },
];

function element<T extends HTMLElement>(tag: string, text?: string): T {
  const node = document.createElement(tag) as T;
  if (text !== undefined) node.textContent = text;
  return node;
}

function option(value: string, label: string): HTMLOptionElement {
  return Object.assign(document.createElement("option"), { value, textContent: label });
}

document.head.append(Object.assign(document.createElement("style"), { textContent: styles }));

const main = document.body.appendChild(element("main"));
main.append(element("h1", "Chime"));

const toggle = element<HTMLButtonElement>("button");
toggle.addEventListener("click", () => void bridge.send({ op: "toggle" }));
main.append(toggle);

const problem = element("p");
problem.className = "problem";
problem.setAttribute("role", "status");
main.append(problem);

const rows = element("div");
rows.className = "rows";
const toneSelects = new Map<Moment, HTMLSelectElement>();
const playButtons: HTMLButtonElement[] = [];

function labelFor(control: HTMLSelectElement, id: string, text: string): HTMLLabelElement {
  control.id = id;
  return Object.assign(element<HTMLLabelElement>("label", text), { htmlFor: id });
}

for (const { moment, label } of moments) {
  const row = element("div");
  row.className = "row";
  const select = element<HTMLSelectElement>("select");
  select.addEventListener("change", () => void bridge.send({ op: "set-tone", moment, tone: select.value }));
  const play = element<HTMLButtonElement>("button", "Play");
  play.setAttribute("aria-label", `Play the sound for: ${label}`);
  play.addEventListener("click", () => void bridge.send({ op: "test", sound: moment }));
  row.append(labelFor(select, `tone-${moment}`, label), select, play);
  toneSelects.set(moment, select);
  playButtons.push(play);
  rows.append(row);
}

const volumeRow = element("div");
volumeRow.className = "row";
const volumeSelect = element<HTMLSelectElement>("select");
volumeSelect.addEventListener("change", () => void bridge.send({ op: "set-volume", volume: Number(volumeSelect.value) }));
volumeRow.append(labelFor(volumeSelect, "volume", "Volume"), volumeSelect);
rows.append(volumeRow);
main.append(rows);

main.append(
  element(
    "p",
    "A sound plays whenever any conversation's turn ends, across agents. Permission prompts and questions stay silent.",
  ),
);

function offer(select: HTMLSelectElement, options: HTMLOptionElement[], chosen: string) {
  select.replaceChildren(...options);
  select.value = chosen;
}

bridge.onState((state) => {
  toggle.textContent = state.muted ? "Sounds: off" : "Sounds: on";
  problem.textContent = state.problem ?? "";
  problem.hidden = state.problem === null;
  for (const [moment, select] of toneSelects) {
    offer(select, state.choices.map(({ id, label }) => option(id, label)), state.tones[moment] ?? "");
    select.disabled = state.choices.length === 0;
  }
  for (const play of playButtons) play.disabled = state.problem !== null;
  offer(volumeSelect, state.volumes.map((volume) => option(String(volume), `${volume * 100}%`)), String(state.volume));
  volumeRow.hidden = state.volumes.length === 0;
});
