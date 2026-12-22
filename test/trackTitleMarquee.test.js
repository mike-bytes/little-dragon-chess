import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getTitleMarqueeMetrics } from "../src/services/trackTitleMarquee.js";

describe("Track title marquee", () => {
  it("returns null when the title fits inside the container", () => {
    assert.equal(getTitleMarqueeMetrics(300, 180), null);
    assert.equal(getTitleMarqueeMetrics(300, 300), null);
  });

  it("returns the overflow distance when the title is too wide", () => {
    const metrics = getTitleMarqueeMetrics(200, 320);

    assert.equal(metrics.distance, 120);
    assert.ok(metrics.duration >= 8);
  });

  it("keeps the duration within readable bounds for very long titles", () => {
    const metrics = getTitleMarqueeMetrics(100, 5000);

    assert.equal(metrics.distance, 4900);
    assert.equal(metrics.duration, 30);
  });

  it("ignores invalid measurements", () => {
    assert.equal(getTitleMarqueeMetrics(undefined, 200), null);
    assert.equal(getTitleMarqueeMetrics(100, Number.NaN), null);
  });
});
