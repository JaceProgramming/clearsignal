import { afterEach, describe, expect, it, vi } from "vitest";
import { isUnlocked, safeEqual } from "@/ai/gate";

afterEach(() => vi.unstubAllEnvs());

describe("owner password gate", () => {
  it("locked when OWNER_PASSWORD is unset, whatever the header says", () => {
    vi.stubEnv("OWNER_PASSWORD", "");
    expect(isUnlocked("anything")).toBe(false);
    expect(isUnlocked("")).toBe(false);
    expect(isUnlocked(null)).toBe(false);
  });

  it("unlocked only on an exact match", () => {
    vi.stubEnv("OWNER_PASSWORD", "test-pass-123");
    expect(isUnlocked("test-pass-123")).toBe(true);
    expect(isUnlocked("test-pass-124")).toBe(false);
    expect(isUnlocked("test-pass-12")).toBe(false);
    expect(isUnlocked("test-pass-1234")).toBe(false);
    expect(isUnlocked("TEST-PASS-123")).toBe(false);
    expect(isUnlocked("")).toBe(false);
    expect(isUnlocked(null)).toBe(false);
    expect(isUnlocked(undefined)).toBe(false);
  });

  it("safeEqual handles length mismatches without false positives", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("ab", "abc")).toBe(false);
    expect(safeEqual("abcabc", "abc")).toBe(false);
    expect(safeEqual("a", "aaa")).toBe(false);
    expect(safeEqual("", "abc")).toBe(false);
  });
});
