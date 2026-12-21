// Run with Bun or Node 24.
import assert from "node:assert/strict";
import { fitText, mendCut, wasCut } from "../convex/aiText.ts";

assert.equal(fitText("  Short and whole.  ", 600), "Short and whole.");
assert.equal(fitText(undefined, 600), "");
const words = "word ".repeat(200);
assert.match(fitText(words, 100), /word…$/);
assert.ok(fitText(words, 100).length <= 100);
assert.equal(fitText("First sentence is long enough. Second one runs past the limit here", 45), "First sentence is long enough.");
assert.equal(fitText("Hi. " + "alpha ".repeat(30), 60).endsWith("alpha…"), true);

const cut = ("The app gives people a way to plan. ".repeat(10)).slice(0, 238) + "pe";
assert.equal(cut.length, 240);
assert.ok(wasCut(cut));
assert.ok(mendCut(cut).endsWith("…") && !/\bpe…$/.test(mendCut(cut)));
assert.equal(mendCut("Ends well."), "Ends well.");
const exact = "x".repeat(238) + " .";
assert.equal(mendCut(exact), exact);
console.log("Passed AI text limits, sentence ends, old cuts and whole text.");
