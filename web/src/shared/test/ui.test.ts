import { describe, expect, it } from "vitest";
import { nextOption } from "../ui";

describe("arrow keys in tabs and option rows", () => {
  it("step both ways, wrap at the ends, and jump with Home and End", () => {
    expect(["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].map((k) => nextOption(k, 0, 5))).toEqual([1, 1, 4, 4, 0, 4]);
    expect(nextOption("ArrowRight", 4, 5)).toBe(0);
  });
  it("leave every other key alone", () => expect(["Tab", "Enter", " ", "a"].map((k) => nextOption(k, 1, 5))).toEqual([null, null, null, null]));
});
