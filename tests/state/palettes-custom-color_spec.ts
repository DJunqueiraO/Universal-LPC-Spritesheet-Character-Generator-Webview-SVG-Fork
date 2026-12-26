import { expect } from "chai";
import { describe, it } from "mocha-globals";
import {
  createCustomPalette,
  customColorHex,
  customColorKey,
  customColorOpacity,
  isCustomColorKey,
} from "../../sources/state/palettes.ts";

describe("state/palettes.ts custom colors", () => {
  it("preserves an optional alpha byte in custom color keys", () => {
    const key = customColorKey("#cc866550");
    if (!key) throw new Error("expected valid custom RGBA color");

    expect(key).to.equal("custom-cc866550");
    expect(isCustomColorKey(key)).to.equal(true);
    expect(customColorHex(key)).to.equal("#cc866550");
    expect(customColorOpacity(key)).to.equal(0x50 / 255);
    expect(
      createCustomPalette(["#271920", "#cc8665", "#faece7"], "#cc866550")[1],
    ).to.equal("#cc8665");
  });

  it("uses the chosen color's intensity as the body's middle tone", () => {
    const skinTones = [
      "#271920",
      "#99423c",
      "#cc8665",
      "#E4A47C",
      "#F9D5BA",
      "#FAECE7",
    ];

    const blackPalette = createCustomPalette(skinTones, "#000000");
    const brownPalette = createCustomPalette(skinTones, "#663300");

    expect(blackPalette[2]).to.equal("#000000");
    expect(blackPalette.every((color) => color === "#000000")).to.equal(true);
    expect(brownPalette[2]).to.equal("#663300");
    expect(brownPalette[0] === skinTones[0]).to.equal(false);
    expect(brownPalette[5]).to.equal("#a15000");
  });

  it("applies the same chosen intensity to shorter palettes", () => {
    const clothPalette = ["#11150b", "#0B2B28", "#2E403A", "#315B49"];
    const customPalette = createCustomPalette(clothPalette, "#0080ff");

    expect(customPalette.length).to.equal(clothPalette.length);
    expect(customPalette[1]).to.equal("#0080ff");
    expect(customPalette[3] === "#ffffff").to.equal(false);
    expect(customPalette[0] === customPalette[3]).to.equal(false);
  });
});
