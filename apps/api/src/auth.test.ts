import { createHash } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { NullCache, type PnrProvider, type PnrStatus } from "@wl/core";
import { buildApp } from "./app.js";
import { buildAuthUrl, exchangeCode, googleConfigFromEnv, newPkce, type GoogleConfig } from "./google.js";
import { createSession, userFromSession } from "./session.js";

const CFG: GoogleConfig = { clientId: "client-123", clientSecret: "secret-xyz", redirectUri: "http://localhost:3010/api/auth/google/callback" };
const PUBLIC = "http://localhost:3010";
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

class FakeProvider implements PnrProvider {
  async getStatus(): Promise<PnrStatus> {
    return {
      trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: inDays(20), from: "NDLS", to: "HWH", boardingPoint: "NDLS",
      travelClass: "3A", quota: "GN", chartPrepared: false, fetchedAt: "",
      passengers: [{ serial: 1, rawCurrentStatus: "GNWL/25", status: { kind: "WL", wlType: "GNWL", position: 25 } }],
    };
  }
}

function idToken(overrides: Record<string, unknown> = {}) {
  const payload = {
    iss: "https://accounts.google.com", aud: CFG.clientId, sub: "google-sub-1", email: "Asha@Example.com", email_verified: true,
    name: "Asha", exp: Math.floor(Date.now() / 1000) + 3600, ...overrides,
  };
  return `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
}

/** A stand-in for Google's token endpoint. Records what we sent so tests can check it. */
function fakeGoogle(token: string | null, status = 200) {
  const calls: URLSearchParams[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    calls.push(new URLSearchParams(String(init.body)));
    return new Response(JSON.stringify(token ? { id_token: token } : { error: "invalid_grant" }), { status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

async function appWith(fetchFn?: typeof fetch, google: GoogleConfig | null = CFG) {
  return buildApp({ provider: new FakeProvider(), cache: new NullCache(), google, publicUrl: PUBLIC, fetchFn });
}

const cookieOf = (res: { cookies: { name: string; value: string }[] }, name: string) => res.cookies.find((c) => c.name === name);
const asCookies = (...pairs: ([string, string] | undefined)[]) => pairs.filter(Boolean).map((p) => `${p![0]}=${p![1]}`).join("; ");

/** Runs step 1 and returns what the browser would hold plus the state Google would echo back. */
async function startLogin(app: Awaited<ReturnType<typeof appWith>>) {
  const res = await app.inject({ method: "GET", url: "/auth/google" });
  const url = new URL(res.headers.location as string);
  const oauth = cookieOf(res, "wl_oauth")!;
  return { res, url, state: url.searchParams.get("state")!, oauthCookie: ["wl_oauth", oauth.value] as [string, string] };
}

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, pnr_snapshots, outcomes, alerts, predictions_log CASCADE");
});
afterAll(() => prisma.$disconnect());

describe("google helpers", () => {
  it("is disabled unless both id and secret are set", () => {
    expect(googleConfigFromEnv({ GOOGLE_CLIENT_ID: "a" })).toBeNull();
    expect(googleConfigFromEnv({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", PUBLIC_URL: "https://wl.example/" })?.redirectUri).toBe(
      "https://wl.example/api/auth/google/callback",
    );
  });

  it("builds an auth URL with PKCE, state and the exact redirect URI", () => {
    const { challenge } = newPkce();
    const u = new URL(buildAuthUrl(CFG, "st", challenge));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      client_id: CFG.clientId, redirect_uri: CFG.redirectUri, response_type: "code", state: "st",
      code_challenge: challenge, code_challenge_method: "S256", scope: "openid email profile",
    });
  });

  it.each([
    ["a different app", { aud: "someone-else" }],
    ["a fake issuer", { iss: "https://evil.example" }],
    ["an expired token", { exp: Math.floor(Date.now() / 1000) - 10 }],
    ["an unverified email", { email_verified: false }],
    ["a missing account id", { sub: "" }],
  ])("rejects an ID token for %s", async (_name, override) => {
    const { fetchFn } = fakeGoogle(idToken(override));
    await expect(exchangeCode(CFG, "code", "verifier", fetchFn)).rejects.toThrow();
  });
});

describe("login flow", () => {
  it("returns 503 when Google isn't configured", async () => {
    const app = await appWith(undefined, null);
    expect((await app.inject({ method: "GET", url: "/auth/google" })).statusCode).toBe(503);
  });

  it("reports whether Google login is available", async () => {
    expect((await (await appWith()).inject({ method: "GET", url: "/auth/providers" })).json()).toEqual({ google: true, telegram: false });
    expect((await (await appWith(undefined, null)).inject({ method: "GET", url: "/auth/providers" })).json()).toEqual({ google: false, telegram: false });
  });

  it("redirects to Google and sets a signed, http-only state cookie", async () => {
    const { res, url } = await startLogin(await appWith());
    expect(res.statusCode).toBe(302);
    expect(url.hostname).toBe("accounts.google.com");
    const c = cookieOf(res, "wl_oauth") as { httpOnly?: boolean; sameSite?: string };
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe("Lax");
  });

  it("PKCE: Google only sees the verifier's hash at the start, the real verifier at the exchange", async () => {
    const google = fakeGoogle(idToken());
    const app = await appWith(google.fetchFn);
    const { url, state, oauthCookie } = await startLogin(app);
    await app.inject({ method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(oauthCookie) } });

    const verifier = google.calls[0].get("code_verifier")!;
    expect(url.search).not.toContain(verifier);
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(url.searchParams.get("code_challenge"));
  });

  it("logs in: creates the user and session, then /auth/me and /tracks accept the cookie", async () => {
    const google = fakeGoogle(idToken());
    const app = await appWith(google.fetchFn);
    const { state, oauthCookie } = await startLogin(app);

    const cb = await app.inject({
      method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(oauthCookie) },
    });
    expect(cb.statusCode).toBe(302);
    expect(cb.headers.location).toBe(`${PUBLIC}/`);
    const session = cookieOf(cb, "wl_session") as { value: string; httpOnly?: boolean };
    expect(session.httpOnly).toBe(true);

    // We sent Google the code, our secret and the PKCE verifier.
    expect(Object.fromEntries(google.calls[0])).toMatchObject({ code: "abc", client_secret: "secret-xyz", grant_type: "authorization_code" });
    expect(google.calls[0].get("code_verifier")).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({ where: { googleSub: "google-sub-1" } });
    expect(user).toMatchObject({ email: "asha@example.com", name: "Asha" });

    const cookie = asCookies(["wl_session", session.value]);
    const me = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });
    expect(me.json()).toMatchObject({ id: user.id, email: "asha@example.com", name: "Asha", telegramLinked: false });

    const created = await app.inject({ method: "POST", url: "/tracks", headers: { cookie }, payload: { pnr: "4409876543" } });
    expect(created.statusCode).toBe(201);
    expect((await prisma.trackedPnr.findFirstOrThrow()).userId).toBe(user.id);
  });

  it("stores only a hash of the session token", async () => {
    const app = await appWith(fakeGoogle(idToken()).fetchFn);
    const { state, oauthCookie } = await startLogin(app);
    const cb = await app.inject({ method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(oauthCookie) } });
    const token = cookieOf(cb, "wl_session")!.value;
    const row = await prisma.session.findFirstOrThrow();
    expect(row.tokenHash).not.toBe(token);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects a callback whose state doesn't match, or that has no state cookie", async () => {
    const google = fakeGoogle(idToken());
    const app = await appWith(google.fetchFn);
    const { oauthCookie } = await startLogin(app);

    const wrong = await app.inject({ method: "GET", url: "/auth/google/callback?code=abc&state=forged", headers: { cookie: asCookies(oauthCookie) } });
    expect(wrong.headers.location).toBe(`${PUBLIC}/?login=failed`);
    const none = await app.inject({ method: "GET", url: "/auth/google/callback?code=abc&state=anything" });
    expect(none.headers.location).toBe(`${PUBLIC}/?login=failed`);

    expect(google.calls).toHaveLength(0); // never even asked Google
    expect(await prisma.session.count()).toBe(0);
  });

  it("rejects a tampered state cookie", async () => {
    const app = await appWith(fakeGoogle(idToken()).fetchFn);
    const { state, oauthCookie } = await startLogin(app);
    const forged: [string, string] = ["wl_oauth", oauthCookie[1].replace(/.$/, (c) => (c === "A" ? "B" : "A"))];
    const res = await app.inject({ method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(forged) } });
    expect(res.headers.location).toBe(`${PUBLIC}/?login=failed`);
  });

  it("reports a refused login and a Google failure without creating a session", async () => {
    const app = await appWith(fakeGoogle(null, 400).fetchFn);
    const denied = await app.inject({ method: "GET", url: "/auth/google/callback?error=access_denied" });
    expect(denied.headers.location).toBe(`${PUBLIC}/?login=denied`);

    const { state, oauthCookie } = await startLogin(app);
    const failed = await app.inject({ method: "GET", url: `/auth/google/callback?code=bad&state=${state}`, headers: { cookie: asCookies(oauthCookie) } });
    expect(failed.headers.location).toBe(`${PUBLIC}/?login=failed`);
    expect(await prisma.session.count()).toBe(0);
  });

  it("links to an existing account with the same verified email instead of duplicating it", async () => {
    const existing = await prisma.user.create({ data: { email: "asha@example.com", telegramId: "999" } });
    const app = await appWith(fakeGoogle(idToken()).fetchFn);
    const { state, oauthCookie } = await startLogin(app);
    await app.inject({ method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(oauthCookie) } });

    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).toMatchObject({ googleSub: "google-sub-1", telegramId: "999" });
  });

  it("recognises a returning user by Google id even if their email changed", async () => {
    const user = await prisma.user.create({ data: { googleSub: "google-sub-1", email: "old@example.com" } });
    const app = await appWith(fakeGoogle(idToken({ email: "new@example.com" })).fetchFn);
    const { state, oauthCookie } = await startLogin(app);
    await app.inject({ method: "GET", url: `/auth/google/callback?code=abc&state=${state}`, headers: { cookie: asCookies(oauthCookie) } });
    expect(await prisma.user.count()).toBe(1);
    expect((await prisma.session.findFirstOrThrow()).userId).toBe(user.id);
  });
});

describe("sessions", () => {
  it("logout ends the session on the server, not just in the browser", async () => {
    const app = await appWith();
    const user = await prisma.user.create({ data: { email: "a@example.com" } });
    const { token } = await createSession(prisma, user.id);
    const cookie = asCookies(["wl_session", token]);

    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/auth/logout", headers: { cookie } })).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } })).statusCode).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("ignores expired and unknown sessions", async () => {
    const user = await prisma.user.create({ data: { email: "a@example.com" } });
    const { token } = await createSession(prisma, user.id, new Date(Date.now() - 31 * 86_400_000));
    expect(await userFromSession(prisma, token)).toBeNull();
    expect(await userFromSession(prisma, "not-a-real-token")).toBeNull();

    const app = await appWith();
    const res = await app.inject({ method: "GET", url: "/tracks", headers: { cookie: asCookies(["wl_session", token]) } });
    expect(res.statusCode).toBe(401);
  });

  it("a session cookie identifies the user even when a dev header names someone else", async () => {
    const app = await appWith();
    const user = await prisma.user.create({ data: { email: "a@example.com" } });
    const { token } = await createSession(prisma, user.id);
    await app.inject({
      method: "POST", url: "/tracks", payload: { pnr: "4409876543" },
      headers: { cookie: asCookies(["wl_session", token]), "x-user-id": "someone-else" },
    });
    expect((await prisma.trackedPnr.findFirstOrThrow()).userId).toBe(user.id);
  });
});
