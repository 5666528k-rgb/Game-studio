// PROTOTYPE - NOT FOR PRODUCTION
// Lets Node load probe.js by swapping the game's module for the stand-in.
import { register } from "node:module";
const mock = new URL("./fake-game.mjs", import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(
    `export const resolve = (s, c, n) => s === "cs_script/point_script" ? { url: ${JSON.stringify(mock)}, shortCircuit: true } : n(s, c);`));
