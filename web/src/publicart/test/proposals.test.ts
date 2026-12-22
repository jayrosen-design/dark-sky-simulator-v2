import { describe, expect, it } from "vitest";
import { capFor, defaultPolicy } from "../engine/ledger";
import { PRIORITIES, sideBySide } from "../engine/proposals";
import { cpi, seed } from "./fixtures";

const P = defaultPolicy(seed);

describe("the six priorities", () => {
  it("lists the handout's six in order, with pooling and media as clarifications of what the code already allows", () => {
    expect(PRIORITIES.map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(PRIORITIES.filter((p) => p.kind === "clarifies").map((p) => p.n)).toEqual([3, 4]);
    expect(PRIORITIES[2].code1989).toMatch(/already allowed/i);
  });
});

describe("one project under both versions", () => {
  it("a $30 million unrestricted project before indexing: $100,000 against $300,000, of which $45,000 is reserved and $255,000 remains", () => {
    const { old, draft } = sideBySide({ eligible: 30e6, fy: 2027, restricted: false }, P, seed, cpi);
    expect([old.raw, old.alloc, old.reserve]).toEqual([300000, 100000, 0]);
    expect([draft.raw, draft.alloc, draft.reserve, draft.onsite + draft.pooled, draft.capped]).toEqual([300000, 300000, 45000, 255000, 0]);
  });

  it("matches the cap to the rounded CPI figure once indexing starts", () => {
    const { draft } = sideBySide({ eligible: 90e6, fy: 2029, restricted: false }, P, seed, cpi);
    expect(draft.alloc).toBe(capFor(2029, P, seed, cpi));
    expect(draft.alloc % 5000).toBe(0);
    expect(draft.alloc).toBeGreaterThan(300000);
  });

  it("gives the same 1% under both when the project is below the old cap", () => {
    const { old, draft } = sideBySide({ eligible: 8e6, fy: 2027, restricted: false }, P, seed, cpi);
    expect(old.alloc).toBe(80000);
    expect(draft.alloc).toBe(80000);
    expect(draft.reserve).toBe(12000);
  });

  it("keeps restricted money in its own account, with nothing to the reserve", () => {
    const { old, draft } = sideBySide({ eligible: 30e6, fy: 2027, restricted: true }, P, seed, cpi);
    expect(old.commingled).toBe(100000);
    expect([draft.restrictedSub, draft.reserve, draft.pooled]).toEqual([300000, 0, 0]);
  });
});
