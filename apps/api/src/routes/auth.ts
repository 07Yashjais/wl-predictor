import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { PrismaClient } from "@wl/db";
import { HttpError } from "@wl/core";
import { buildAuthUrl, exchangeCode, newPkce, newState, type GoogleConfig, type GoogleProfile } from "../google.js";
import { createSession, destroySession, SESSION_COOKIE, SESSION_DAYS, userFromSession } from "../session.js";

const OAUTH_COOKIE = "wl_oauth";

export interface AuthOptions {
  prisma: PrismaClient;
  google: GoogleConfig | null;
  /** Where users land after login, e.g. http://localhost:3010 */
  publicUrl: string;
  fetchFn?: typeof fetch;
  /** Set when the Telegram bot's username is known, i.e. account linking can work. */
  telegramBotUsername?: string;
}

const sameValue = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Finds the user for a Google account: by Google id, else by verified email (links an existing account), else creates one. */
async function findOrCreateUser(prisma: PrismaClient, p: GoogleProfile) {
  const bySub = await prisma.user.findUnique({ where: { googleSub: p.sub } });
  if (bySub) return bySub;
  const byEmail = await prisma.user.findUnique({ where: { email: p.email } });
  if (byEmail) return prisma.user.update({ where: { id: byEmail.id }, data: { googleSub: p.sub, name: byEmail.name ?? p.name } });
  return prisma.user.create({ data: { googleSub: p.sub, email: p.email, name: p.name } });
}

export async function authRoutes(app: FastifyInstance, opts: AuthOptions) {
  const { prisma, google, publicUrl } = opts;
  const secure = process.env.NODE_ENV === "production";
  const r = app.withTypeProvider<ZodTypeProvider>();
  const cookieBase = { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };

  const backHome = (reply: FastifyReply, login?: "failed" | "denied") =>
    reply.redirect(login ? `${publicUrl}/?login=${login}` : `${publicUrl}/`);

  // Step 1: send the browser to Google, remembering a one-time state and PKCE verifier in a short-lived signed cookie.
  r.get("/auth/google", async (_req, reply) => {
    if (!google) throw new HttpError("Google login isn't configured on this server", 503);
    const { verifier, challenge } = newPkce();
    const state = newState();
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ state, verifier }), { ...cookieBase, signed: true, maxAge: 600 });
    return reply.redirect(buildAuthUrl(google, state, challenge));
  });

  // Step 2: Google sends the user back here with a one-time code.
  r.get(
    "/auth/google/callback",
    { schema: { querystring: z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }) } },
    async (req, reply) => {
      if (!google) throw new HttpError("Google login isn't configured on this server", 503);
      const { code, state, error } = req.query;

      // The cookie is single-use whatever happens next.
      const raw = req.cookies[OAUTH_COOKIE];
      reply.clearCookie(OAUTH_COOKIE, { path: "/" });
      if (error) return backHome(reply, "denied");

      const unsigned = raw ? req.unsignCookie(raw) : null;
      let saved: { state?: string; verifier?: string } = {};
      try {
        if (unsigned?.valid && unsigned.value) saved = JSON.parse(unsigned.value);
      } catch {
        /* treated as missing */
      }
      // CSRF check: the state Google echoes back must match the one we set in this browser.
      if (!code || !state || !saved.state || !saved.verifier || !sameValue(state, saved.state)) return backHome(reply, "failed");

      let user;
      try {
        const profile = await exchangeCode(google, code, saved.verifier, opts.fetchFn);
        user = await findOrCreateUser(prisma, profile);
      } catch (err) {
        req.log.warn({ err: (err as Error).message }, "Google login failed");
        return backHome(reply, "failed");
      }

      const { token, expiresAt } = await createSession(prisma, user.id);
      reply.setCookie(SESSION_COOKIE, token, { ...cookieBase, expires: expiresAt, maxAge: SESSION_DAYS * 86_400 });
      return backHome(reply);
    },
  );

  // Lets the web app show the login button only when it will actually work.
  r.get("/auth/providers", async () => ({ google: !!google, telegram: !!opts.telegramBotUsername }));

  r.get("/auth/me", async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    const user = token ? await userFromSession(prisma, token) : null;
    if (!user) throw new HttpError("Not logged in", 401);
    return { id: user.id, email: user.email, name: user.name, telegramLinked: !!user.telegramId };
  });

  r.post("/auth/logout", async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await destroySession(prisma, token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(204).send();
  });
}
