import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { buildApp } from "./app.js";

/** Prediction logging runs in the background, so wait for the rows to show up. */
async function logged(count: number) {
  for (let i = 0; i < 50; i++) {
    const rows = await prisma.predictionLog.findMany({ orderBy: { createdAt: "asc" } });
    if (rows.length >= count) return rows;
    await new Promise((r) => setTimeout(r, 50));
  }
  return prisma.predictionLog.findMany();
}

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
async function newApp(deps: Parameters<typeof buildApp>[0] = {}) {
  const app = await buildApp(deps);
  apps.push(app);
  return app;
}

describe("API", () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe("TRUNCATE predictions_log CASCADE");
  });
  // Closing an app waits for its background prediction-log writes, so none leak into the next test.
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  it("GET /health", async () => {
    const app = await newApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("POST /predict returns probability, range and reasons", async () => {
    const app = await newApp();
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
    const app = await newApp();
    const res = await app.inject({ method: "POST", url: "/predict", payload: { wlPosition: -1 } });
    expect(res.statusCode).toBe(400);
  });

  it("POST /pnr/check predicts for a waitlisted passenger, hides the raw PNR, and caches", async () => {
    const app = await newApp();
    const call = () => app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567895" } });
    const first = (await call()).json();
    expect(first.cached).toBe(false);
    expect(first.passengers[0].prediction.probability).toBeGreaterThan(0);
    expect(JSON.stringify(first)).not.toContain("1234567895");
    expect((await call()).json().cached).toBe(true);
  });

  it("POST /pnr/check returns 404 for a flushed PNR and 400 for a malformed one", async () => {
    const app = await newApp();
    expect((await app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567890" } })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "12" } })).statusCode).toBe(400);
  });

  it("POST /predict saves the prediction to the log", async () => {
    const app = await newApp();
    const payload = { trainNumber: "12301", travelDate: "2027-03-01", travelClass: "3A", wlType: "GNWL", wlPosition: 12 };
    const body = (await app.inject({ method: "POST", url: "/predict", payload })).json();
    const rows = await logged(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "PREDICT", probability: body.probability, modelVersion: "rules-v1" });
    expect(rows[0].inputs).toMatchObject({ ...payload, quota: "GN", passengers: 1 });
  });

  it("a rejected /predict request isn't logged", async () => {
    const app = await newApp();
    await app.inject({ method: "POST", url: "/predict", payload: { wlPosition: -1 } });
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.predictionLog.count()).toBe(0);
  });

  it("POST /pnr/check logs the prediction without the PNR", async () => {
    const app = await newApp();
    await app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567895" } });
    const rows = await logged(1);
    expect(rows[0].source).toBe("PNR_CHECK");
    expect(JSON.stringify(rows[0])).not.toContain("1234567895");
  });
});

describe("PNR check rate limit", () => {
  it("allows 10 checks per client, then answers 429, without affecting other clients", async () => {
    const app = await newApp({ trustProxy: true });
    const check = (ip: string) =>
      app.inject({ method: "POST", url: "/pnr/check", payload: { pnr: "1234567895" }, headers: { "x-forwarded-for": ip } });
    for (let i = 0; i < 10; i++) expect((await check("198.51.100.1")).statusCode).toBe(200);
    const blocked = await check("198.51.100.1");
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().message).toMatch(/try again/i);
    expect((await check("198.51.100.2")).statusCode).toBe(200);
  });
});

describe("client IP behind a proxy", () => {
  /** Sends 101 requests as one client (limit is 100/minute), then one more as another client. */
  async function hammer(app: Awaited<ReturnType<typeof buildApp>>) {
    const get = (ip: string) => app.inject({ method: "GET", url: "/health", headers: { "x-forwarded-for": ip } });
    let last = 200;
    for (let i = 0; i < 101; i++) last = (await get("203.0.113.1")).statusCode;
    return { first: last, other: (await get("203.0.113.2")).statusCode };
  }

  it("with trustProxy, rate limits each forwarded client separately", async () => {
    const app = await newApp({ trustProxy: true });
    expect(await hammer(app)).toEqual({ first: 429, other: 200 });
  });

  it("by default ignores X-Forwarded-For, so a client can't dodge the limit by faking it", async () => {
    const app = await newApp();
    expect(await hammer(app)).toEqual({ first: 429, other: 429 });
  });
});
