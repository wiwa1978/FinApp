import { describe, expect, it } from "vitest";
import { enMessages, getMessages, nlMessages } from "./index";

function collectLeafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  const paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      paths.push(next);
    } else if (value && typeof value === "object") {
      paths.push(...collectLeafPaths(value as Record<string, unknown>, next));
    }
  }
  return paths.sort();
}

describe("i18n dictionaries", () => {
  it("defaults to Dutch (nl)", () => {
    expect(getMessages()).toBe(nlMessages);
    expect(getMessages("en")).toBe(enMessages);
  });

  it("maintains exact key parity between nl and en with non-empty strings", () => {
    const enPaths = collectLeafPaths(enMessages as unknown as Record<string, unknown>);
    const nlPaths = collectLeafPaths(nlMessages as unknown as Record<string, unknown>);
    expect(nlPaths).toEqual(enPaths);
    expect(enPaths.length).toBeGreaterThan(50);
  });
});
