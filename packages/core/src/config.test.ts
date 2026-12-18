import { describe, expect, it } from "vitest";
import { assertProductionConfig, productionConfigProblems } from "./config.js";

const good = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://x",
  PNR_PROVIDER: "rapidapi",
  PNR_HASH_SALT: "a-long-random-salt-value",
  PNR_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
};

describe("productionConfigProblems", () => {
  it("accepts a complete production environment", () => {
    expect(productionConfigProblems(good)).toEqual([]);
    expect(() => assertProductionConfig(good)).not.toThrow();
  });

  it("requires nothing outside production", () => {
    expect(productionConfigProblems({ NODE_ENV: "development" })).toEqual([]);
    expect(productionConfigProblems({})).toEqual([]);
  });

  it("reports every problem at once", () => {
    const problems = productionConfigProblems({ NODE_ENV: "production" });
    expect(problems).toHaveLength(4);
    expect(() => assertProductionConfig({ NODE_ENV: "production" })).toThrow(/DATABASE_URL[\s\S]*PNR_PROVIDER[\s\S]*PNR_HASH_SALT[\s\S]*PNR_ENCRYPTION_KEY/);
  });

  it("rejects default salts, a silent mock provider and a short key", () => {
    for (const PNR_HASH_SALT of ["change-me", "dev-salt", ""]) expect(productionConfigProblems({ ...good, PNR_HASH_SALT })).toHaveLength(1);
    expect(productionConfigProblems({ ...good, PNR_PROVIDER: undefined })).toHaveLength(1);
    expect(productionConfigProblems({ ...good, PNR_PROVIDER: "mock" })).toEqual([]); // explicit demo mode is allowed
    expect(productionConfigProblems({ ...good, PNR_ENCRYPTION_KEY: "c2hvcnQ=" })).toHaveLength(1);
  });

  it("never echoes secret values in the message", () => {
    try {
      assertProductionConfig({ ...good, PNR_HASH_SALT: "dev-salt", PNR_ENCRYPTION_KEY: "c2hvcnQ=" });
    } catch (err) {
      expect(String(err)).not.toContain("c2hvcnQ=");
    }
  });
});
