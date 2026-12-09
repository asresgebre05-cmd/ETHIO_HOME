import { describe, expect, it } from "vitest";
import { messages, translate } from "./i18n";

describe("translation catalogue", () => {
  it("has the same non-empty keys in English and Amharic", () => {
    expect(Object.keys(messages.am).sort()).toEqual(Object.keys(messages.en).sort());
    for (const [key, value] of Object.entries(messages.en)) {
      expect(value.trim(), `English translation ${key}`).not.toBe("");
      expect(messages.am[key as keyof typeof messages.am].trim(), `Amharic translation ${key}`).not.toBe("");
    }
  });

  it("returns the selected language value", () => {
    expect(translate("am", "searchTitle")).toBe("የሚገባዎትን ቤት ያግኙ");
  });
});
