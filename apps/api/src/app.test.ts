import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

describe("API", () => {
  it("GET /health", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("POST /predict returns probability, range and reasons", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST", url: "/predict",
      payload: { trainNumber: "12301", travelDate: "2027-03-01", travelClass: "3A", wlType: "GNWL", wlPosition: 12 },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.probability).toBeGreaterThan(0);
    expect(body.range).toHaveLength(2);
    expect(body.modelVersion).toBe("rules-v1");
  });

  it("POST /predict rejects bad input with 400", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "POST", url: "/predict", payload: { wlPosition: -1 } });
    expect(res.statusCode).toBe(400);
  });

  it("POST /pnr/check predicts for a waitlisted passenger, hides the raw PNR, and caches", async () => {
    const app = await buildApp();
    const call = () => app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567895" } });
    const first = (await call()).json();
    expect(first.cached).toBe(false);
    expect(first.passengers[0].prediction.probability).toBeGreaterThan(0);
    expect(JSON.stringify(first)).not.toContain("1234567895");
    expect((await call()).json().cached).toBe(true);
  });

  it("POST /pnr/check returns 404 for a flushed PNR and 400 for a malformed one", async () => {
    const app = await buildApp();
    expect((await app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567890" } })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "12" } })).statusCode).toBe(400);
  });
});
