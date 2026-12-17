/**
 * Checks the environment variables before a build (see next.config.ts) and
 * reports problems by NAME only: values are never printed.
 *
 * Rules:
 * - NEXT_PUBLIC_* values are copied into the browser bundle, so they must
 *   only hold things that are public by design (the Supabase URL and
 *   publishable key, the site URL, the app name).
 * - Secrets (service-role key, OpenAI, Paystack, VAPID private key,
 *   APP_SECRET) must never carry the NEXT_PUBLIC_ prefix.
 * - The browser can only read a variable whose name starts with NEXT_PUBLIC_,
 *   so removing the prefix from a public Supabase value breaks the app.
 */
export type EnvReport = { errors: string[]; warnings: string[] };

/** Public by design and read in the browser: must keep the NEXT_PUBLIC_ prefix. */
const BROWSER_VARS = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] as const;

/** Server-only secrets that must never be prefixed with NEXT_PUBLIC_. */
const SECRET_NAMES = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_DB_URL",
  "OPENAI_API_KEY",
  "PAYSTACK_SECRET_KEY",
  "VAPID_PRIVATE_KEY",
  "APP_SECRET",
];

/** Unprefixed names people try that the app does not read, and what it reads instead. */
const RENAMED: Record<string, string> = {
  SUPABASE_URL: "NEXT_PUBLIC_SUPABASE_URL",
  SUPABASE_PUBLISHABLE_KEY: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  SUPABASE_ANON_KEY: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  SITE_URL: "NEXT_PUBLIC_SITE_URL",
  APP_NAME: "NEXT_PUBLIC_APP_NAME",
  SUPPORT_EMAIL: "NEXT_PUBLIC_SUPPORT_EMAIL",
};

function jwtRole(value: string) {
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  try {
    const json = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return typeof json?.role === "string" ? (json.role as string) : null;
  } catch {
    return null;
  }
}

/** True when a value looks like a server secret (by its format, never by logging it). */
export function looksSecret(value: string) {
  const v = value.trim();
  return (
    /^sb_secret_/.test(v) || // Supabase secret key
    /^sk_(live|test)_/.test(v) || // Paystack secret key
    /^sk-[A-Za-z0-9_-]{16,}/.test(v) || // OpenAI key
    /^postgres(ql)?:\/\/[^:]+:[^@]+@/.test(v) || // database URL with a password
    jwtRole(v) === "service_role" // legacy Supabase service-role JWT
  );
}

export function auditEnv(env: Record<string, string | undefined>): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const has = (k: string) => Boolean(env[k]?.trim());

  // 1. Nothing secret may be exposed to the browser.
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith("NEXT_PUBLIC_") || !value) continue;
    const bare = name.slice("NEXT_PUBLIC_".length);
    if (SECRET_NAMES.includes(bare)) {
      errors.push(`${name} must not exist: it is a secret and the NEXT_PUBLIC_ prefix would expose it. Rename it to ${bare}.`);
    } else if (looksSecret(value)) {
      errors.push(`${name} holds what looks like a secret key. NEXT_PUBLIC_ values are sent to every visitor's browser: move the secret to a server-only variable and put the public value here.`);
    }
  }

  // 2. The browser needs the public Supabase values, with the prefix.
  const publishable = has("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || has("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  for (const name of BROWSER_VARS) {
    const present = name === "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" ? publishable : has(name);
    if (present) continue;
    const renamedFrom = Object.keys(RENAMED).filter((k) => RENAMED[k] === name && has(k));
    errors.push(
      renamedFrom.length
        ? `${name} is missing but ${renamedFrom.join(" / ")} is set. This value is public by design and the browser can only read it with the NEXT_PUBLIC_ prefix: rename it back to ${name}.`
        : `${name} is missing. Copy it from Supabase → Project Settings → API.`,
    );
  }
  if (has("NEXT_PUBLIC_SUPABASE_URL")) {
    try {
      const u = new URL(env.NEXT_PUBLIC_SUPABASE_URL!);
      if (u.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) warnings.push("NEXT_PUBLIC_SUPABASE_URL should start with https://.");
    } catch {
      errors.push("NEXT_PUBLIC_SUPABASE_URL is not a valid URL (expected https://YOUR-PROJECT.supabase.co).");
    }
  }

  // 3. Server-side values the app needs to work fully.
  if (!has("SUPABASE_SERVICE_ROLE_KEY") && !has("SUPABASE_SECRET_KEY")) {
    warnings.push("SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) is missing: public review pages can't save feedback and billing won't work.");
  }
  if (!has("APP_SECRET")) warnings.push("APP_SECRET is missing: a signing secret is derived from the service-role key. Set your own long random value.");
  const vapidPublic = has("VAPID_PUBLIC_KEY") || has("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  const vapidParts = [vapidPublic, has("VAPID_PRIVATE_KEY"), has("VAPID_SUBJECT")];
  if (vapidParts.some(Boolean) && !vapidParts.every(Boolean)) {
    warnings.push("Browser alerts are partly configured: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT together.");
  }

  // 4. Names the app doesn't read.
  for (const [old, current] of Object.entries(RENAMED)) {
    if (has(old) && !(current === "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" ? publishable : has(current))) {
      if (!BROWSER_VARS.includes(current as (typeof BROWSER_VARS)[number])) warnings.push(`${old} is set but the app reads ${current}. Rename it.`);
    }
  }
  return { errors, warnings };
}
