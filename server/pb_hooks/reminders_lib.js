/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/reminders.pb.js (loaded with require() inside handlers): reminders before
 * programme items and notifications for new announcements. Delivery goes through push_lib.js.
 */

/** How long before a programme item starts its reminder goes out */
const LEAD_MINUTES = 30;
/** The check runs every minute; a few minutes of slack cover a restart or a slow run */
const SLACK_MINUTES = 5;

const pad = (n) => (n < 10 ? `0${n}` : String(n));

/** Last Sunday of a month (0-based), as a UTC timestamp at midnight. */
function lastSunday(year, month) {
  const last = Date.UTC(year, month + 1, 0);
  return last - new Date(last).getUTCDay() * 86400000;
}

/**
 * Date and minute of the day in Germany (Europe/Berlin) at a moment: summer time from the last
 * Sunday of March to the last Sunday of October, both at 01:00 UTC. The server itself runs on UTC.
 */
function berlin(ms) {
  const year = new Date(ms).getUTCFullYear();
  const summer = ms >= lastSunday(year, 2) + 3600000 && ms < lastSunday(year, 9) + 3600000;
  const local = new Date(ms + (summer ? 2 : 1) * 3600000);
  return {
    date: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Days from one YYYY-MM-DD to another. */
function daysBetween(from, to) {
  const parse = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((parse(to) - parse(from)) / 86400000);
}

const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** The O-Phase's Monday from the dashboard, or "". */
function ophaseStart() {
  const found = $app.findRecordsByFilter("ophase", "start != ''", "-updated", 1, 0);
  return found.length > 0 ? found[0].getString("start") : "";
}

/**
 * Programme items whose reminder is due at `now`: they start LEAD_MINUTES from now (or up to
 * SLACK_MINUTES less, if a run was missed) and had no reminder for that date yet.
 */
function dueEvents(now) {
  const start = ophaseStart();
  if (!start) return { date: "", events: [] };
  const target = berlin(now + LEAD_MINUTES * 60000);
  const day = daysBetween(start, target.date);
  if (day < 0 || day > 5) return { date: target.date, events: [] };
  const candidates = $app.findRecordsByFilter(
    "events",
    "day = {:day} && start != '' && reminded != {:date}",
    "",
    0,
    0,
    { day, date: target.date },
  );
  const events = [];
  for (const event of candidates) {
    const m = minutesOf(event.getString("start"));
    if (m <= target.minutes && m > target.minutes - SLACK_MINUTES) events.push(event);
  }
  return { date: target.date, events };
}

const TEXTS = {
  de: {
    soon: (time, place) => `In ${LEAD_MINUTES} Minuten, ${time} Uhr${place ? ` · ${place}` : ""}`,
    news: "Neuigkeiten",
  },
  en: {
    soon: (time, place) => `In ${LEAD_MINUTES} minutes, ${time}${place ? ` · ${place}` : ""}`,
    news: "News",
  },
};

const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** What push_lib.send() takes for one subscription: browsers need their keys, Android doesn't. */
function notification(lib, sub, payload) {
  const endpoint = sub.getString("endpoint");
  if (lib.isFcmEndpoint(endpoint)) return { endpoint, payload };
  return { endpoint, keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") }, payload };
}

/** Sends the reminders that are due and marks their items, so they go out once. */
function remindEvents(now) {
  const due = dueEvents(now);
  if (due.events.length === 0) return 0;
  const lib = require(`${__hooks}/push_lib.js`);
  const subs = $app.findRecordsByFilter("push_subscriptions", "events = true", "", 0, 0);
  const notifications = [];
  for (const event of due.events) {
    // Marked first: a failing push service must not lead to the same reminder every minute
    $app
      .db()
      .newQuery("UPDATE events SET reminded = {:date} WHERE id = {:id}")
      .bind({ date: due.date, id: event.id })
      .execute();
    for (const sub of subs) {
      const t = TEXTS[sub.getString("lang")] || TEXTS.de;
      notifications.push(
        notification(lib, sub, {
          title: event.getString("title"),
          body: t.soon(event.getString("start"), shorten(event.getString("location"), 80)),
          path: `/event/${event.id}`,
          tag: `event-${event.id}`,
        }),
      );
    }
  }
  lib.send(notifications);
  return due.events.length;
}

/** A new announcement to everyone who wants news, except whoever posted it. */
function announce(record, authorId) {
  const lib = require(`${__hooks}/push_lib.js`);
  const subs = $app.findRecordsByFilter("push_subscriptions", "news = true && user != {:author}", "", 0, 0, {
    author: authorId || "",
  });
  const roles = {};
  const notifications = [];
  for (const sub of subs) {
    const userId = sub.getString("user");
    if (roles[userId] === undefined) {
      try {
        roles[userId] = $app.findRecordById("users", userId).getString("role");
      } catch (_) {
        roles[userId] = "";
      }
    }
    const lang = sub.getString("lang");
    const t = TEXTS[lang] || TEXTS.de;
    // English devices get the English text when the post has one
    const text = (lang === "en" && record.getString("textEn").trim()) || record.getString("text");
    notifications.push(
      notification(lib, sub, {
        title: t.news,
        body: shorten(text, 180),
        // Erstis have a news tab, tutors and admins read news under "Mehr"
        path: roles[userId] === "ersti" ? "/ersti/news" : "/tutor/more",
        tag: `news-${record.id}`,
      }),
    );
  }
  lib.send(notifications);
}

module.exports = { berlin, daysBetween, dueEvents, remindEvents, announce, LEAD_MINUTES };
