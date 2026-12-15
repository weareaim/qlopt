import { expect, it } from "vitest";
import { braked } from "./brake";

it("lets calls through up to the limit, per key", () => {
  expect([1, 2, 3].map(() => braked("t", "a", 2, 1000))).toEqual([false, false, true]);
  expect(braked("t", "b", 2, 1000)).toBe(false);
});
