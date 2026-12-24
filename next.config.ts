import type { NextConfig } from "next";

// Safety check: anything in a NEXT_PUBLIC_ variable is shipped to every visitor's browser.
// Stop the build (and dev server) if an admin/secret Supabase key ends up in one.
function isAdminKey(value: string): boolean {
  if (value.includes("sb_secret_")) return true;
  const parts = value.trim().split(".");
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
  .filter(([name, value]) => name.startsWith("NEXT_PUBLIC_") && value &&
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
