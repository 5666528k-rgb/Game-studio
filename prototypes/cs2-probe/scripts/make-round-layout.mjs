// PROTOTYPE - NOT FOR PRODUCTION
// Writes the HUD page of one whole round (round.js): buy, plan, fight and result share one page.
// CS2 tells a script which button was clicked, never where the mouse is, so the map is covered by a grid of
// see-through buttons whose names carry the cell.
// Run: node scripts/make-round-layout.mjs   (COLS, ROWS, CELL and DOTS must match CONFIG.hud in round.js)
import { mkdirSync, writeFileSync } from "node:fs";

const COLS = 96, ROWS = 54, CELL = 20;
// Columns at each side that lie outside the map's walls. At the right edge CS2 does not deliver clicks at all:
// a button there lights up under the mouse, but the script hears nothing (seen from about x = 1765 of 1920).
// So every button of the plan stands in the left column.
const EMPTY = 8, DOTS = 480;
const WARES = [
    ["rifle", "M4A4", "3000", "m4a1"], ["smg", "MP9", "1200", "mp9"], ["deagle", "Deagle", "600", "deagle"], ["armor", "Броня", "1000", "armor_helmet"],
    ["flash", "Флеш", "200", "flashbang"], ["smoke", "Дым", "300", "smokegrenade"], ["he", "Осколочная", "300", "hegrenade"], ["fire", "Огонь", "500", "incgrenade"],
];
const FIVE = [1, 2, 3, 4, 5];
// The marks are laid out for 16:9. On a narrower screen (4:3 is 1440 wide) CS2 puts a panel wider than the screen at its left edge
// instead of the middle, and every mark slides right. Margins that shrink its outer size keep it centred on any screen.
const WIDER = "margin-left: -300px; margin-right: -300px;";

const text = (id, cls = "") => `<Label id="${id}"${cls && ` class="${cls}"`} text="{s:t}" />`;
// On a 4:3 screen CS2 drops clicks right of about 1050 of its 1440 units: the shop keeps this much free on its right
const DEAF = 420;
const button = (id, label, cls = "Act") => `<Button id="${id}" class="${cls}"><Label text="${label}" /></Button>`;
const panel = (attrs, inside) => `<Panel ${attrs}>\n${[].concat(inside).join("\n")}\n</Panel>`;

// Every button stands at its own margin: in a flow CS2 rounds the widths in a small window, and the far buttons drift by a cell or two
const grid = panel(`id="grid"`, Array.from({ length: ROWS }, (_, r) =>
    `<Panel class="Row Y${r * 4}">${Array.from({ length: COLS - EMPTY * 2 }, (_, c) => `<Button id="c_${c + EMPTY}_${r}" class="Cell X${(c + EMPTY) * 4}" />`).join("")}</Panel>`));
// Marks are a stock of dots that the script moves by classes: one HUD layer lets a script touch only 1024 ids, too few to colour the buttons
const dots = panel(`id="dots" hittest="false"`, Array.from({ length: DOTS }, (_, i) => `<Panel id="d_${i + 1}" class="Dot" hittest="false" />`));
const places = (axis, count, side) => Array.from({ length: count * 4 }, (_, i) => `.${axis}${i} { margin-${side}: ${i * CELL / 4}px; }`).join("\n");
const card = (n) => panel(`class="Card"`, [
    `<Panel class="Line"><Label class="Name" text="Боец ${n}" />${text(`sum_${n}`, "Sum")}</Panel>`,
    ...WARES.map(([id, name, price, icon]) =>
        `<Button id="b_${n}_${id}" class="Ware"><Panel class="Icon I_${icon}" /><Label class="WareName" text="${name}" /><Label class="Price" text="$${price}" /></Button>`),
]);
const team = (side, name) => panel(`class="Team Team${side}"`, [
    `<Label class="Name" text="${name}" />`,
    ...FIVE.map((n) => `<Panel id="row_${side}${n}" class="Man">${text(`r_${side}${n}`)}</Panel>`),
]);
const xml = `<root>
<styles>
<include src="file://{resources}/styles/custom_game/round.css" />
</styles>
${panel(`class="Root"`, panel(`id="dialog"`, [
    grid,
    panel(`id="zones" hittest="false"`, [1, 2, 3].map((n) => `<Button id="zone_${n}" class="Zone Z${n}">${text(`zt_${n}`)}</Button>`)),
    dots,
    panel(`id="top"`, [text("title"), text("hint")]),
    panel(`id="shop"`, [
        panel(`class="Line"`, FIVE.map(card)),
        panel(`class="Line Bottom"`, [button("full", "Фулл"), button("force", "Форс"), button("eco", "Эко"), button("sell", "Очистить"), button("to_plan", "К плану", "Act Go")]),
    ]),
    panel(`id="squad" class="Side"`, [
        ...FIVE.map((n) => `<Button id="fighter_${n}" class="Act Wide">${text(`f_${n}`)}</Button>`),
        // The same zones again: on a 4:3 screen CS2 drops the clicks at the right of the map, here they always arrive
        panel(`class="Lanes"`, [1, 2, 3].map((n) => `<Button id="lane_${n}" class="Act Lane">${text(`lt_${n}`)}</Button>`)),
        panel(`class="Pair"`, [button("undo", "Отмена", "Act Wide"), button("stay", "Стоять", "Act Wide")]),
        ...WARES.slice(4).map(([id, name, , icon]) =>
            `<Button id="nade_${id}" class="Act Wide"><Panel class="Icon I_${icon}" /><Panel class="Two"><Label text="${name}" />${text(`n_${id}`, "NadeTime")}</Panel></Button>`),
        button("to_buy", "К закупке", "Act Wide"), button("start", "Старт", "Act Wide Go"), button("resume", "Продолжить", "Act Wide Go"),
    ]),
    panel(`id="battle" class="Side"`, `<Button id="pause" class="Act Wide Go">${text("rest")}</Button>`),
    panel(`id="cam"`, [["left", "◀"], ["up", "▲"], ["down", "▼"], ["right", "▶"], ["out", "−"], ["in", "+"], ["all", "Вся карта"], ["auto", "Следить"]].map(([id, label]) => button(`cam_${id}`, label, "Act Small"))),
    panel(`id="result"`, [
        panel(`class="Line"`, [team("A", "Атака"), team("D", "Защита")]),
        text("score"),
        panel(`class="Line Bottom"`, [button("same", "Тот же план"), button("again", "Новый раунд", "Act Go")]),
    ]),
]))}
</root>
`;

const dot = (name, color, size) =>
    `.${name} { background-color: gradient( radial, 50% 50%, 0% 0%, ${size}% ${size}%, from( ${color} ), color-stop( 0.85, ${color} ), to( ${color}00 ) ); }`;
const ring = (name, color) =>
    `.${name} { background-color: gradient( radial, 50% 50%, 0% 0%, 50% 50%, from( ${color}00 ), color-stop( 0.6, ${color}00 ), color-stop( 0.68, ${color} ), color-stop( 0.9, ${color} ), to( ${color}00 ) ); }`;
const icon = (name) =>
    `background-image: url("s2r://panorama/images/icons/equipment/${name}.vsvg"); background-size: contain; background-repeat: no-repeat; background-position: center;`;
const css = `.Root { width: 100%; height: 100%; }
Label { color: #e8edf2; font-size: 20px; }
#dialog { width: 100%; height: 100%; visibility: collapse; }
#dialog.Open { visibility: visible; }
#grid { width: ${COLS * CELL}px; height: ${ROWS * CELL}px; horizontal-align: center; vertical-align: center; ${WIDER} visibility: collapse; }
#dots { width: ${COLS * CELL}px; height: ${ROWS * CELL}px; horizontal-align: center; vertical-align: center; ${WIDER} visibility: collapse; }
#dialog.Plan #dots, #dialog.Fight #dots { visibility: visible; }
#zones { width: ${COLS * CELL}px; height: ${ROWS * CELL}px; horizontal-align: center; vertical-align: center; ${WIDER} visibility: collapse; }
#dialog.Plan #zones, #dialog.Order #zones { visibility: visible; }
#dialog.Aim #zones { visibility: collapse; }
.Zone { border-radius: 8px; }
.Zone Label { font-size: 24px; font-weight: bold; margin: 6px 12px; text-shadow: 0px 0px 6px 4.0 #000000; }
.Zone.Off { visibility: collapse; }
${[["Z1", "#ff5a4a"], ["Z2", "#b07cf0"], ["Z3", "#35d0bd"]].map(([z, c]) => `.${z} { background-color: ${c}38; border: 2px solid ${c}90; }\n.${z}:hover { background-color: ${c}60; }\n.${z}.On { background-color: ${c}58; border: 4px solid #ffffff; }`).join("\n")}
${Array.from({ length: COLS }, (_, i) => `.W${i + 1} { width: ${(i + 1) * CELL}px; }`).join("\n")}
${Array.from({ length: ROWS }, (_, i) => `.H${i + 1} { height: ${(i + 1) * CELL}px; }`).join("\n")}
#cam { horizontal-align: left; vertical-align: bottom; margin-left: 6px; margin-bottom: 40px; flow-children: right; visibility: collapse; }
#dialog.Plan #cam, #dialog.Fight #cam { visibility: visible; }
.Small { margin: 0px 3px; padding: 6px 14px; }
#cam_auto { visibility: collapse; }
#dialog.Fight #cam_auto { visibility: visible; }
#dialog.Fight #cam_all { visibility: visible; }
#dialog.Order #cam_auto { visibility: collapse; }
.Dot { width: ${CELL}px; height: ${CELL}px; }
${places("X", COLS, "left")}
${places("Y", ROWS, "top")}
#dialog.Plan #grid { visibility: visible; }
#dialog.Fight #grid { visibility: visible; }
.Row { width: 100%; height: ${CELL + 1}px; }
.Cell { width: ${CELL + 1}px; height: ${CELL + 1}px; background-color: #00000000; }
#dialog.Plan .Cell:hover { background-color: #ffffff30; border: 1px solid #ffffff90; }
${dot("LineOther", "#5ab0ff", 14)}
${dot("PointOther", "#5ab0ff", 34)}
${dot("LinePicked", "#ffe14a", 26)}
${dot("PointPicked", "#ffe14a", 50)}
${dot("PointHeld", "#ffffff", 50)}
${dot("Throw", "#ffffff", 14)}
${ring("From", "#ffffff")}
${ring("Hold", "#d0d0d0")}
${ring("Site", "#ff5a2e")}
${dot("Bomb", "#ff2020", 50)}
${dot("ManA", "#3d9bff", 50)}
${dot("ManB", "#ff5a2e", 50)}
${ring("RingA", "#3d9bff")}
${ring("RingB", "#ff5a2e")}
.RingA, .RingB { pre-transform-scale2d: 2.4; }
.Pop_flash { background-color: #3a3f46; border: 1px solid #ffffff; border-radius: 10px; pre-transform-scale2d: 1.7; ${icon("flashbang")} }
.Pop_smoke { background-color: #5c6b78; border: 1px solid #ffffff; border-radius: 10px; pre-transform-scale2d: 1.7; ${icon("smokegrenade")} }
.Pop_he { background-color: #7a4a1c; border: 1px solid #ffffff; border-radius: 10px; pre-transform-scale2d: 1.7; ${icon("hegrenade")} }
.Pop_fire { background-color: #a3341c; border: 1px solid #ffffff; border-radius: 10px; pre-transform-scale2d: 1.7; ${icon("incgrenade")} }

#top { horizontal-align: center; vertical-align: top; flow-children: down; min-width: 720px; height: 84px; padding: 8px 22px; background-color: #101418; border-radius: 6px; }
#title { horizontal-align: center; font-size: 28px; font-weight: bold; }
#title.Alarm { color: #ff6a4a; }
#hint { horizontal-align: center; font-size: 18px; color: #b8c4d0; }
.Line { flow-children: right; horizontal-align: center; }
.Bottom { margin-top: 18px; }
.Act { margin: 0px 6px; padding: 10px 18px; background-color: #2b333d; border: 1px solid #ffffff30; border-radius: 4px; }
.Act:hover { background-color: #4a5766; }
.Act.On { background-color: #3c6ea8; border: 1px solid #ffffff; }
.Act.Go { background-color: #2f7d3b; }
.Act.Go:hover { background-color: #3fa34e; }
.Icon { width: 40px; height: 24px; vertical-align: center; margin-right: 8px; }
${WARES.map((w) => `.I_${w[3]} { ${icon(w[3])} }`).join("\n")}

#shop { visibility: collapse; horizontal-align: center; margin-right: ${DEAF}px; vertical-align: center; flow-children: down; padding: 12px; background-color: #101418ee; border: 1px solid #ffffff30; border-radius: 8px; }
#dialog.Buy #shop { visibility: visible; }
.Card { width: 190px; flow-children: down; margin: 0px 4px; padding: 8px; background-color: #1c232b; border-radius: 6px; }
.Name { width: 130px; font-size: 22px; font-weight: bold; margin-bottom: 8px; }
.Card .Name { width: 86px; font-size: 19px; }
.Sum { width: 86px; text-align: right; color: #ffd75a; font-size: 19px; }
.Ware { width: 174px; height: 44px; margin-top: 6px; padding: 0px 6px; flow-children: right; background-color: #2b333d; border: 1px solid #ffffff20; border-radius: 4px; }
.Ware:hover { background-color: #4a5766; }
.Ware.On { background-color: #3c6ea8; border: 1px solid #ffffff; }
.Ware .Icon { width: 32px; margin-right: 4px; }
.WareName { width: 82px; font-size: 14px; vertical-align: center; }
.Price { width: 42px; font-size: 14px; text-align: right; color: #ffd75a; vertical-align: center; }

.Side { visibility: collapse; width: 196px; vertical-align: center; flow-children: down; }
#dialog.Plan .Side { visibility: visible; }
#dialog.Order #squad { visibility: visible; }
#dialog.Fight #battle { visibility: visible; }
#dialog.Plan #battle, #dialog.Order #battle { visibility: collapse; }
#stay, #resume { visibility: collapse; }
#dialog.Order #stay, #dialog.Order #resume { visibility: visible; }
#dialog.Plan #undo, #dialog.Order #to_buy, #dialog.Order #start { visibility: collapse; }
#dialog.Order .Cell:hover { background-color: #ffffff30; border: 1px solid #ffffff90; }
#battle { horizontal-align: left; margin-left: 6px; margin-top: 130px; }
#squad { horizontal-align: left; margin-left: 6px; margin-top: 130px; }
.Pair { flow-children: right; }
.Pair .Wide { width: 90px; margin-right: 4px; padding: 8px 6px; }
.Lanes { flow-children: right; margin: 5px 0px; }
.Lane { width: 60px; margin: 0px 2px 0px 0px; padding: 8px 0px; }
.Lane Label { horizontal-align: center; font-size: 14px; }
.Wide { width: 184px; margin: 3px 0px; padding: 8px 10px; flow-children: right; }
.Wide Label { font-size: 15px; }
.Two { flow-children: down; }
.Wide .NadeTime { color: #ffd75a; }
.Wide.None { opacity: 0.35; }

#result { visibility: collapse; horizontal-align: center; vertical-align: center; flow-children: down; padding: 20px; background-color: #101418ee; border: 1px solid #ffffff30; border-radius: 8px; }
#dialog.Result #result { visibility: visible; }
.Team { width: 420px; flow-children: down; margin: 0px 10px; padding: 14px; background-color: #1c232b; border-radius: 6px; }
.TeamA .Name { color: #6db6ff; }
.TeamD .Name { color: #ff8a62; }
.Man { width: 390px; padding: 8px 10px; margin-top: 4px; background-color: #2b333d; }
.Man.Dead { opacity: 0.45; }
#score { horizontal-align: center; margin-top: 14px; }
`;
const root = new URL("../panorama/", import.meta.url);
for (const [dir, file, body] of [["layout", "round.xml", xml], ["styles", "round.css", css]]) {
    mkdirSync(new URL(`${dir}/custom_game/`, root), { recursive: true });
    writeFileSync(new URL(`${dir}/custom_game/${file}`, root), body);
}
