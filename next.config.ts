import type { NextConfig } from "next";

// Safety check: anything in a NEXT_PUBLIC_ variable is shipped to every visitor's browser.
// Stop the build (and dev server) if an admin/secret Supabase key ends up in one.
function isAdminKey(raw: string): boolean {
  const value = raw.trim();
  // The whole value must be the key (a commit message that merely mentions one is fine).
  if (/^sb_secret_[A-Za-z0-9_-]+$/.test(value)) return true;
  const parts = value.split(".");
  if (parts.length === 3 && parts[0].startsWith("eyJ")) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      if (payload?.role === "service_role") return true;
    } catch {
      // not a JWT
    }
  }
  return false;
}

const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const leaked = Object.entries(process.env)
  // NEXT_PUBLIC_VERCEL_* are Vercel's own (commit message, branch, ...), never keys.
  .filter(([name, value]) => name.startsWith("NEXT_PUBLIC_") && !name.startsWith("NEXT_PUBLIC_VERCEL_") && value &&
    (isAdminKey(value) || (!!secretKey && value.trim() === secretKey)))
  .map(([name]) => name);

if (leaked.length) {
  throw new Error(
    `Refusing to build: ${leaked.join(", ")} holds a Supabase secret/service_role key. ` +
    "NEXT_PUBLIC_ variables are public. Put the publishable key (sb_publishable_...) there, " +
    "and keep the secret key only in SUPABASE_SERVICE_ROLE_KEY.",
  );
}

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          { key: "Content-Type", value: "application/manifest+json" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
