import type { Moment } from "../sounds.ts";
import type { PluginViewBridge } from "../mirador/api.ts";
import styles from "./styles.css" with { type: "text" };

interface Choice {
  id: string;
  label: string;
}

interface State {
  muted: boolean;
  volume: number;
  choices: Choice[];
  tones: Record<Moment, string>;
}

const bridge = window.mirador as PluginViewBridge<State>;

const moments: { moment: Moment; label: string }[] = [
  { moment: "finished", label: "Turn finished" },
  { moment: "failed", label: "Turn failed" },
  { moment: "stopped", label: "Turn stopped" },
];

const volumes = [1, 1.5, 2, 2.5, 3];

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

const rows = element("div");
rows.className = "rows";
const toneSelects = new Map<Moment, HTMLSelectElement>();
for (const { moment, label } of moments) {
  const row = element("div");
  row.className = "row";
  const select = element<HTMLSelectElement>("select");
  select.addEventListener("change", () => void bridge.send({ op: "set-tone", moment, tone: select.value }));
  const play = element<HTMLButtonElement>("button", "Play");
  play.addEventListener("click", () => void bridge.send({ op: "test", sound: moment }));
  row.append(element("span", label), select, play);
  toneSelects.set(moment, select);
  rows.append(row);
}

const volumeRow = element("div");
volumeRow.className = "row";
const volumeSelect = element<HTMLSelectElement>("select");
for (const multiple of volumes) volumeSelect.append(option(String(multiple), `${Math.round(multiple * 100)}%`));
volumeSelect.addEventListener("change", () => void bridge.send({ op: "set-volume", volume: Number(volumeSelect.value) }));
volumeRow.append(element("span", "Volume"), volumeSelect);
rows.append(volumeRow);
main.append(rows);

main.append(
  element(
    "p",
    "A sound plays whenever any conversation's turn ends, across agents. Permission prompts and questions stay silent.",
  ),
);

bridge.onState((state) => {
  toggle.textContent = state.muted ? "Sounds: off" : "Sounds: on";
  for (const [moment, select] of toneSelects) {
    if (select.options.length === 0) for (const choice of state.choices) select.append(option(choice.id, choice.label));
    select.value = state.tones[moment];
  }
  volumeSelect.value = String(state.volume);
});
