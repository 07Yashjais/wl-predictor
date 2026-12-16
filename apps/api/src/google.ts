import { createHash, randomBytes } from "node:crypto";

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  /** Must match an "Authorized redirect URI" in the Google Cloud console exactly. */
  redirectUri: string;
}

export interface GoogleProfile {
  /** Google's stable account id. Use this, not the email, to recognise a returning user. */
  sub: string;
  email: string;
  name: string | null;
}

export class GoogleAuthError extends Error {}

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

/** The public address of the web app. Google sends users back through it (the web app proxies /api/* to this API). */
export const publicUrlFromEnv = (env: Env = process.env) => (env.PUBLIC_URL ?? "http://localhost:3010").replace(/\/$/, "");

/** Returns null when Google login isn't configured, so the rest of the app still runs. */
export function googleConfigFromEnv(env: Env = process.env): GoogleConfig | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: `${publicUrlFromEnv(env)}/api/auth/google/callback`,
  };
}

const b64url = (buf: Buffer) => buf.toString("base64url");

/** PKCE: the verifier stays with us; only its hash goes to Google, so a stolen auth code is useless on its own. */
export function newPkce() {
  const verifier = b64url(randomBytes(32));
  return { verifier, challenge: b64url(createHash("sha256").update(verifier).digest()) };
}

export const newState = () => b64url(randomBytes(24));

export function buildAuthUrl(cfg: GoogleConfig, state: string, challenge: string): string {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/**
 * Exchanges the one-time code for the user's profile.
 *
 * The ID token comes straight from Google's token endpoint over TLS, so (per OpenID Connect Core 3.1.3.7)
 * its signature doesn't need re-checking. We still verify who it's for, who issued it and that it hasn't expired.
 */
export async function exchangeCode(
  cfg: GoogleConfig,
  code: string,
  verifier: string,
  fetchFn: FetchFn = fetch,
  now: () => number = Date.now,
): Promise<GoogleProfile> {
  let res: Response;
  try {
    res = await fetchFn(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GoogleAuthError("Could not reach Google");
  }
  if (!res.ok) throw new GoogleAuthError(`Google rejected the login code (${res.status})`);

  const { id_token } = (await res.json().catch(() => ({}))) as { id_token?: string };
  if (!id_token) throw new GoogleAuthError("Google returned no ID token");

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    throw new GoogleAuthError("Unreadable ID token");
  }

  if (!ISSUERS.has(String(claims.iss))) throw new GoogleAuthError("ID token has the wrong issuer");
  if (claims.aud !== cfg.clientId) throw new GoogleAuthError("ID token was issued for a different app");
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now()) throw new GoogleAuthError("ID token has expired");
  if (typeof claims.sub !== "string" || !claims.sub) throw new GoogleAuthError("ID token has no account id");
  if (typeof claims.email !== "string" || claims.email_verified !== true)
    throw new GoogleAuthError("Your Google email isn't verified");

  return { sub: claims.sub, email: claims.email.toLowerCase(), name: typeof claims.name === "string" ? claims.name : null };
}
