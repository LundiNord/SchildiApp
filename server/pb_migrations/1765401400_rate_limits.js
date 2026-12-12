/// <reference path="../pb_data/types.d.ts" />

/**
 * Abuse protection, part 1: PocketBase's built-in rate limiter (per IP address).
 *
 * The limits are generous on purpose: at the welcome talk a whole lecture hall may share one
 * public IP (university Wi-Fi behind NAT) and sign up within minutes. Guessing passwords and
 * sign-up codes is stopped separately, by counting only failed attempts (pb_hooks/abuse.pb.js).
 *
 * PocketBase is only reachable through the reverse proxy (Caddy, or nginx/Traefik with
 * docker-compose.proxy.yml), so the client IP is read from the X-Forwarded-For header the proxy
 * sets. The rightmost entry is the one the proxy added, which a client can't forge.
 *
 * All values can be adjusted later in the dashboard: Settings → Application → Rate limits.
 */
const RULES = [
  // Logins: also counts the automatic login right after sign-up
  { label: "*:authWithPassword", maxRequests: 60, duration: 60, audience: "" },
  { label: "*:authRefresh", maxRequests: 60, duration: 60, audience: "" },
  // Sign-ups and everything that would send an e-mail
  { label: "users:create", maxRequests: 60, duration: 60, audience: "" },
  { label: "*:requestPasswordReset", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestVerification", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestEmailChange", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestOTP", maxRequests: 5, duration: 60, audience: "" },
  // Chat spam
  { label: "messages:create", maxRequests: 120, duration: 60, audience: "" },
  { label: "*:create", maxRequests: 200, duration: 60, audience: "" },
  { label: "/api/batch", maxRequests: 10, duration: 10, audience: "" },
  // Everything else: only stops floods, normal use stays far below
  { label: "/api/", maxRequests: 1200, duration: 60, audience: "" },
];

migrate(
  (app) => {
    const settings = app.settings();
    settings.rateLimits.enabled = true;
    settings.rateLimits.rules = RULES;
    settings.trustedProxy.headers = ["X-Forwarded-For"];
    settings.trustedProxy.useLeftmostIP = false;
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.rateLimits.enabled = false;
    settings.trustedProxy.headers = [];
    app.save(settings);
  },
);
