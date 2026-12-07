import { test } from "node:test";
import assert from "node:assert/strict";
import { toggleFav, MAX_FAVS } from "./favourites.js";

test("saving a dish puts it first", () => {
  assert.deepEqual(toggleFav([3, 1], 7), [7, 3, 1]);
});

test("tapping again takes it out", () => {
  assert.deepEqual(toggleFav([7, 3, 1], 3), [7, 1]);
});

test("only keeps the newest favourites", () => {
  const full = Array.from({ length: MAX_FAVS }, (_, i) => i + 1);
  const next = toggleFav(full, 99);
  assert.equal(next.length, MAX_FAVS);
  assert.equal(next[0], 99);
  assert.ok(!next.includes(MAX_FAVS));
});

test("doesn't change the old list", () => {
  const ids = [1, 2];
  toggleFav(ids, 5);
  assert.deepEqual(ids, [1, 2]);
});
