import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { NullCache, type PnrProvider, type PnrStatus } from "@wl/core";
import { buildApp } from "./app.js";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

class FakeProvider implements PnrProvider {
  status: PnrStatus = {
    trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: inDays(20),
    from: "NDLS", to: "HWH", boardingPoint: "NDLS", travelClass: "3A", quota: "GN", chartPrepared: false,
    fetchedAt: "", passengers: [{ serial: 1, rawCurrentStatus: "GNWL/25", status: { kind: "WL", wlType: "GNWL", position: 25 } }],
  };
  async getStatus() {
    return structuredClone(this.status);
  }
}

const PNR = "4409876543";
const as = (user: string) => ({ "x-user-id": user });

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, pnr_snapshots, outcomes, alerts, predictions_log CASCADE");
});
afterAll(() => prisma.$disconnect());

async function app() {
  return buildApp({ provider: new FakeProvider(), cache: new NullCache() });
}

describe("/tracks", () => {
  it("requires the dev user header", async () => {
    const a = await app();
    expect((await a.inject({ method: "GET", url: "/tracks" })).statusCode).toBe(401);
  });

  it("creates a track (201), then returns the same one (200)", async () => {
    const a = await app();
    const first = await a.inject({ method: "POST", url: "/tracks", headers: as("alice"), payload: { pnr: PNR } });
    expect(first.statusCode).toBe(201);
    const body = first.json();
    expect(body).toMatchObject({ trainNumber: "12301", wlType: "GNWL", originalWlPosition: 25, active: true });
    expect(body.pnrEncrypted).toBeUndefined();
    expect(body.pnrHash).toBeUndefined();
    expect(first.body).not.toContain(PNR);

    const again = await a.inject({ method: "POST", url: "/tracks", headers: as("alice"), payload: { pnr: PNR } });
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(body.id);
  });

  it("lists, shows history and stops, scoped to the user", async () => {
    const a = await app();
    const { id } = (await a.inject({ method: "POST", url: "/tracks", headers: as("alice"), payload: { pnr: PNR } })).json();

    expect((await a.inject({ method: "GET", url: "/tracks", headers: as("alice") })).json()).toHaveLength(1);
    expect((await a.inject({ method: "GET", url: "/tracks", headers: as("bob") })).json()).toHaveLength(0);

    const history = await a.inject({ method: "GET", url: `/tracks/${id}/history`, headers: as("alice") });
    expect(history.json().snapshots).toHaveLength(1);
    expect((await a.inject({ method: "GET", url: `/tracks/${id}/history`, headers: as("bob") })).statusCode).toBe(404);

    expect((await a.inject({ method: "DELETE", url: `/tracks/${id}`, headers: as("bob") })).statusCode).toBe(404);
    expect((await a.inject({ method: "DELETE", url: `/tracks/${id}`, headers: as("alice") })).statusCode).toBe(204);
    expect((await a.inject({ method: "GET", url: "/tracks", headers: as("alice") })).json()[0].active).toBe(false);
  });

  it("POST /feedback records how a ticket turned out, only after its travel date and only for the owner", async () => {
    const a = await app();
    const { id } = (await a.inject({ method: "POST", url: "/tracks", headers: as("alice"), payload: { pnr: PNR } })).json();
    const send = (user: string | null, payload: object) =>
      a.inject({ method: "POST", url: "/feedback", headers: user ? as(user) : {}, payload });

    expect((await send("alice", { trackId: id, result: "CONFIRMED" })).statusCode).toBe(409); // travel is in 20 days
    await prisma.trackedPnr.update({ where: { id }, data: { travelDate: new Date(inDays(-2)) } });

    expect((await send(null, { trackId: id, result: "CONFIRMED" })).statusCode).toBe(401);
    expect((await send("bob", { trackId: id, result: "CONFIRMED" })).statusCode).toBe(404);
    expect((await send("alice", { trackId: id, result: "MAYBE" })).statusCode).toBe(400);

    const ok = await send("alice", { trackId: id, result: "CONFIRMED" });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ result: "CONFIRMED", source: "USER" });
    expect((await a.inject({ method: "GET", url: "/tracks", headers: as("alice") })).json()[0].outcome).toEqual({ result: "CONFIRMED", source: "USER" });
  });

  it("validates the PNR", async () => {
    const a = await app();
    const res = await a.inject({ method: "POST", url: "/tracks", headers: as("alice"), payload: { pnr: "123" } });
    expect(res.statusCode).toBe(400);
  });
});
