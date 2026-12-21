// Run with Bun or Node 24.
import assert from "node:assert/strict";
import { ordinal, rankPlaces } from "../src/lib/adminRanking.ts";

const rows = [
  { id: "a", votes: 1 },
  { id: "b", votes: 5 },
  { id: "c", votes: 0 },
  { id: "d", votes: 1 },
  { id: "e", votes: 3 },
];
const places = rankPlaces(rows, (row) => row.votes || null);
assert.deepEqual(places.get("b"), { place: 1, tied: false });
assert.deepEqual(places.get("e"), { place: 2, tied: false });
assert.deepEqual(places.get("a"), { place: 3, tied: true });
assert.deepEqual(places.get("d"), { place: 3, tied: true });
assert.equal(places.has("c"), false);
assert.equal(rankPlaces([], () => 1).size, 0);
assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 63, 101, 111].map(ordinal), [
  "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "63rd", "101st", "111th",
]);
console.log("Passed ranking order, ties, missing values and ordinals.");
