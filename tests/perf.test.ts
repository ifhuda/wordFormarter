import { describe, expect, it } from "vitest";
import { applyFormatting, getPreset, parseDocx, resolveRoles } from "../src/lib/engine";
import { fixtureLong } from "./fixtures/builder";

describe("performance", () => {
  it("handles a long document (~2,000 paragraphs) quickly", async () => {
    const input = await fixtureLong(150);
    const t0 = performance.now();
    const m = await parseDocx(input);
    const t1 = performance.now();
    const { report } = await applyFormatting(input, resolveRoles(m, {}), getPreset("academic-formal")!);
    const t2 = performance.now();
    expect(m.paragraphs.length).toBeGreaterThan(1800);
    expect(report.headingsByLevel.H1).toBe(150);
    expect(report.headingsByLevel.H2).toBe(450);
    console.log(`parse ${Math.round(t1 - t0)} ms, apply ${Math.round(t2 - t1)} ms for ${m.paragraphs.length} paragraphs`);
    expect(t2 - t0).toBeLessThan(10000);
  });
});
