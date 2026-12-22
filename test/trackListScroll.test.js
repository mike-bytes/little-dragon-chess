import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getTrackListScrollTarget } from "../src/services/trackListScroll.js";

const base = {
  listHeight: 200,
  itemHeight: 40,
  scrollTop: 0,
  scrollHeight: 1000,
};

function target(overrides) {
  return getTrackListScrollTarget({ ...base, ...overrides });
}

describe("Track list scroll target", () => {
  it("does not scroll when the item is fully visible", () => {
    assert.equal(target({ itemTop: 60 }), null);
    assert.equal(target({ itemTop: 0 }), null);
    assert.equal(target({ itemTop: 160 }), null);
  });

  it("scrolls just enough when the item is partially below the viewport", () => {
    assert.equal(target({ itemTop: 180 }), 20);
  });

  it("scrolls just enough when the item is partially above the viewport", () => {
    assert.equal(target({ itemTop: 420, scrollTop: 450 }), 420);
  });

  it("centres an item that is fully below the viewport", () => {
    // 500 - (200 - 40) / 2 = 420
    assert.equal(target({ itemTop: 500 }), 420);
  });

  it("centres an item that is fully above the viewport", () => {
    // 100 - (200 - 40) / 2 = 20
    assert.equal(target({ itemTop: 100, scrollTop: 300 }), 20);
  });

  it("clamps to the top and bottom of the list", () => {
    assert.equal(target({ itemTop: 0, scrollTop: 30 }), 0);
    assert.equal(target({ itemTop: 960 }), 800);
  });

  it("aligns the nearest edge when the item is taller than the list", () => {
    assert.equal(
      target({ itemTop: 400, itemHeight: 300, scrollTop: 600 }),
      400
    );
    assert.equal(
      target({ itemTop: 400, itemHeight: 300, scrollTop: 100 }),
      500
    );
  });

  it("ignores invalid measurements", () => {
    assert.equal(target({ listHeight: undefined }), null);
    assert.equal(target({ itemTop: Number.NaN }), null);
    assert.equal(target({ itemHeight: 0 }), null);
  });
});
