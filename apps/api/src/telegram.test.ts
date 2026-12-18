import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { redeemTelegramLinkToken, NullCache } from "@wl/core";
import { buildApp } from "./app.js";
import { createSession } from "./session.js";

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
async function appWith(telegramBotUsername?: string) {
  const app = await buildApp({ cache: new NullCache(), telegramBotUsername });
  apps.push(app);
  return app;
}

/** A cookie header for a logged-in user. */
async function login(userId = "web") {
  const { token } = await createSession(prisma, userId);
  return { cookie: `wl_session=${token}` };
}

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, alerts, telegram_link_tokens, predictions_log CASCADE");
  await prisma.user.create({ data: { id: "web", email: "asha@example.com", googleSub: "g1" } });
});
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});
afterAll(() => prisma.$disconnect());

describe("Telegram linking API", () => {
  it("reports whether linking is configured", async () => {
    const on = await (await appWith("WL_Test_Bot")).inject({ method: "GET", url: "/auth/providers" });
    expect(on.json()).toMatchObject({ telegram: true });
    const off = await (await appWith()).inject({ method: "GET", url: "/auth/providers" });
    expect(off.json()).toMatchObject({ telegram: false });
  });

  it("gives a t.me deep link with a one-time token that completes the link", async () => {
    const app = await appWith("WL_Test_Bot");
    const res = await app.inject({ method: "POST", url: "/auth/telegram-link", headers: await login() });
    expect(res.statusCode).toBe(200);
    const { url, expiresAt } = res.json();
    expect(url).toMatch(/^https:\/\/t\.me\/WL_Test_Bot\?start=link_[A-Za-z0-9_-]{43}$/);
    expect(url.split("start=")[1].length).toBeLessThanOrEqual(64); // Telegram's deep-link payload limit
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

    const token = url.split("start=link_")[1];
    await redeemTelegramLinkToken(prisma, token, "777");

    const me = await app.inject({ method: "GET", url: "/auth/me", headers: await login() });
    expect(me.json()).toMatchObject({ telegramLinked: true });
    // Once linked there is nothing more to link.
    const again = await app.inject({ method: "POST", url: "/auth/telegram-link", headers: await login() });
    expect(again.statusCode).toBe(409);
  });

  it("requires login and a configured bot", async () => {
    const app = await appWith("WL_Test_Bot");
    expect((await app.inject({ method: "POST", url: "/auth/telegram-link" })).statusCode).toBe(401);
    expect((await app.inject({ method: "DELETE", url: "/auth/telegram" })).statusCode).toBe(401);
    const unconfigured = await appWith();
    expect((await unconfigured.inject({ method: "POST", url: "/auth/telegram-link", headers: await login() })).statusCode).toBe(503);
  });

  it("unlinks Telegram", async () => {
    await prisma.user.update({ where: { id: "web" }, data: { telegramId: "777" } });
    const app = await appWith("WL_Test_Bot");
    expect((await app.inject({ method: "DELETE", url: "/auth/telegram", headers: await login() })).statusCode).toBe(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: "web" } })).telegramId).toBeNull();
  });
});

describe("DELETE /account", () => {
  it("erases the logged-in user and their data, and clears the session cookie", async () => {
    await prisma.trackedPnr.create({ data: { userId: "web", pnrHash: "h", trainNumber: "12301", travelDate: new Date("2027-01-10"), travelClass: "3A" } });
    await prisma.user.create({ data: { id: "bystander" } });
    const app = await appWith("WL_Test_Bot");
    const res = await app.inject({ method: "DELETE", url: "/account", headers: await login() });
    expect(res.statusCode).toBe(204);
    expect(res.cookies.find((c) => c.name === "wl_session")?.value).toBe("");
    expect((await prisma.user.findMany()).map((u) => u.id)).toEqual(["bystander"]);
    expect(await prisma.trackedPnr.count()).toBe(0);
    expect(await prisma.session.count()).toBe(0);
  });

  it("requires login", async () => {
    expect((await (await appWith()).inject({ method: "DELETE", url: "/account" })).statusCode).toBe(401);
    expect(await prisma.user.count()).toBe(1);
  });
});
