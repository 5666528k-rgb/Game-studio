// PROTOTYPE - NOT FOR PRODUCTION
// Writes the planning screen's layout. CS2 tells a script which button was clicked, never where the mouse is,
// so the map is covered by a grid of see-through buttons whose names carry the cell.
// Run: node scripts/make-layout.mjs   (COLS, ROWS and CELL must match CONFIG.plan in probe.js and CONFIG.hud in squad.js)
import { mkdirSync, writeFileSync } from "node:fs";

const COLS = 96, ROWS = 54, CELL = 20;
const rows = Array.from({ length: ROWS }, (_, r) =>
    `\t\t\t<Panel class="Row">${Array.from({ length: COLS }, (_, c) => `<Button id="c_${c}_${r}" class="Cell" />`).join("")}</Panel>`).join("\n");
const page = (style, buttons) => `<root>
\t<styles>
\t\t<include src="file://{resources}/styles/custom_game/${style}.css" />
\t</styles>

\t<Panel class="Root">
\t\t<Panel id="dialog" class="Dismissed">
\t\t\t<Panel id="grid">
${rows}
\t\t\t</Panel>
\t\t\t<Panel id="bar">
\t\t\t\t<Label id="hint" text="{s:hint}" />
\t\t\t\t<Panel id="buttons">
${buttons.map(([id, text]) => `\t\t\t\t\t<Button id="${id}" class="Act"><Label text="${text}" /></Button>`).join("\n")}
\t\t\t\t</Panel>
\t\t\t</Panel>
\t\t</Panel>
\t</Panel>
</root>
`;
const xml = page("welcome", [["fighter_a", "Боец CT"], ["fighter_b", "Боец T"], ["undo", "Отменить"], ["clear", "Стереть"], ["start", "Старт"]]);
// Five attackers, and a camera that moves over a big map
const squadXml = page("squad", [...[1, 2, 3, 4, 5].map((n) => [`fighter_${n}`, `${n}`]), ["undo", "Отменить"], ["clear", "Стереть"],
    ["left", "◀"], ["right", "▶"], ["up", "▲"], ["down", "▼"], ["zoom_in", "+"], ["zoom_out", "−"], ["start", "Старт"]]);
const dot = (name, color, size) => `.${name} { background-color: gradient( radial, 50% 50%, 0% 0%, ${size}% ${size}%, from( ${color} ), color-stop( 0.85, ${color} ), to( ${color}00 ) ); }`;
const css = `.Root { width: 100%; height: 100%; }
#dialog { width: 100%; height: 100%; }
#dialog.Dismissed { visibility: collapse; }

#grid { width: ${COLS * CELL}px; height: ${ROWS * CELL}px; horizontal-align: center; vertical-align: center; flow-children: down; }
.Row { flow-children: right; height: ${CELL}px; }
.Cell { width: ${CELL}px; height: ${CELL}px; background-color: #00000000; }
.Cell:hover { background-color: #ffffff30; border: 1px solid #ffffff90; }
${dot("LineA", "#5ab0ff", 26)}
${dot("LineB", "#ffb03a", 26)}
${dot("PointA", "#5ab0ff", 50)}
${dot("PointB", "#ffb03a", 50)}
${dot("PointHeld", "#ffffff", 50)}

#bar { horizontal-align: center; vertical-align: bottom; margin-bottom: 24px; flow-children: down; padding: 12px 18px; background-color: #101418e8; border: 1px solid #ffffff30; }
#hint { horizontal-align: center; color: white; font-size: 22px; margin-bottom: 10px; }
#buttons { flow-children: right; horizontal-align: center; }
.Act { margin: 0px 6px; padding: 10px 18px; background-color: #2b333d; border: 1px solid #ffffff30; }
.Act Label { color: white; font-size: 22px; }
.Act:hover { background-color: #4a5766; }
.Act.On { background-color: #3c6ea8; border: 1px solid #ffffff; }
#start { background-color: #2f7d3b; }
#start:hover { background-color: #3fa34e; }
`;
const squadCss = `${css}${dot("LineOther", "#5ab0ff", 18)}
${dot("PointOther", "#5ab0ff", 36)}
${dot("LinePicked", "#ffe14a", 28)}
${dot("PointPicked", "#ffe14a", 50)}
${dot("ManA", "#3d9bff", 50)}
${dot("ManB", "#ff5a2e", 50)}
#dialog.Fight #bar { visibility: collapse; }
`;
const root = new URL("../panorama/", import.meta.url);
for (const [dir, file, text] of [["layout", "welcome.xml", xml], ["styles", "welcome.css", css],
    ["layout", "squad.xml", squadXml], ["styles", "squad.css", squadCss]]) {
    mkdirSync(new URL(`${dir}/custom_game/`, root), { recursive: true });
    writeFileSync(new URL(`${dir}/custom_game/${file}`, root), text);
}
