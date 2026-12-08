import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptPnr, encryptPnr } from "./crypto.js";

const k = randomBytes(32).toString("base64");

describe("PNR encryption", () => {
  it("round-trips and never contains the plain PNR", () => {
    const enc = encryptPnr("7001327679", k);
    expect(enc).not.toContain("7001327679");
    expect(decryptPnr(enc, k)).toBe("7001327679");
  });
  it("uses a fresh IV each time", () => {
    expect(encryptPnr("7001327679", k)).not.toBe(encryptPnr("7001327679", k));
  });
  it("rejects tampering and wrong keys", () => {
    const enc = encryptPnr("7001327679", k);
    const [iv, tag, data] = enc.split(".");
    const flipped = Buffer.from(data!, "base64");
    flipped[0] = flipped[0]! ^ 1;
    expect(() => decryptPnr([iv, tag, flipped.toString("base64")].join("."), k)).toThrow();
    expect(() => decryptPnr(enc, randomBytes(32).toString("base64"))).toThrow();
  });
  it("demands a 32-byte key", () => {
    expect(() => encryptPnr("1", "c2hvcnQ=")).toThrow(/32 bytes/);
  });
});
