/// <reference path="../pb_data/types.d.ts" />

/**
 * Higher rate limits for the welcome talk, where a whole lecture hall shares one public IP
 * (university Wi-Fi behind NAT). One app start takes about 25-30 requests (lists, a message page
 * per chat, login refresh, one realtime subscription per collection), so 1200 per minute would
 * already stop at ~45 phones. Wrong passwords and sign-up codes are still counted per account and
 * address by pb_hooks/abuse.pb.js and signup_code.pb.js, so guessing stays as hard as before.
 *
 * Only rules still at the old value change: limits set by hand in the dashboard stay.
 */
const CHANGES = [
  { label: "*:authWithPassword", from: 60, to: 200 },
  { label: "*:authRefresh", from: 60, to: 300 },
  { label: "users:create", from: 60, to: 200 },
  // Subscribing to realtime: one request per collection on every start
  { label: "/api/realtime", from: null, to: 3000 },
  { label: "/api/", from: 1200, to: 6000 },
];

function apply(app, up) {
  const settings = app.settings();
  const rules = [];
  for (const rule of settings.rateLimits.rules) {
    rules.push({ label: rule.label, maxRequests: rule.maxRequests, duration: rule.duration, audience: rule.audience });
  }
  for (const change of CHANGES) {
    const from = up ? change.from : change.to;
    const to = up ? change.to : change.from;
    const i = rules.findIndex((r) => r.label === change.label);
    if (i < 0) {
      // New rule on the way up (in front of the catch-all "/api/")
      if (up && from === null) {
        const all = rules.findIndex((r) => r.label === "/api/");
        rules.splice(all < 0 ? rules.length : all, 0, { label: change.label, maxRequests: to, duration: 60, audience: "" });
      }
      continue;
    }
    if (rules[i].maxRequests !== from || rules[i].duration !== 60) continue;
    if (to === null) rules.splice(i, 1);
    else rules[i].maxRequests = to;
  }
  settings.rateLimits.rules = rules;
  app.save(settings);
}

migrate(
  (app) => apply(app, true),
  (app) => apply(app, false),
);
