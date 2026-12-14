/// <reference path="../pb_data/types.d.ts" />

/** Helpers for pb_hooks/tasks.pb.js (loaded with require() inside handlers). */

const TEXTS = {
  de: { title: "Neue Aufgabe für dich", by: (name) => `von ${name}` },
  en: { title: "New task for you", by: (name) => `from ${name}` },
};

const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** The ids in a relation field, as a plain array */
function idsOf(value) {
  const out = [];
  if (!value) return out;
  for (let i = 0; i < value.length; i++) out.push(String(value[i]));
  return out;
}

/**
 * Tells the people newly assigned to a task, except whoever assigned them (they know).
 * Never throws: saving a task must work even when push doesn't.
 */
function notifyAssigned(task, before, actor) {
  try {
    if (task.getBool("done")) return;
    const old = new Set(idsOf(before));
    const actorId = actor ? actor.id : "";
    const added = idsOf(task.get("assignees")).filter((id) => !old.has(id) && id !== actorId);
    if (added.length === 0) return;

    let eventTitle = "";
    const eventId = task.getString("event");
    if (eventId) {
      try {
        eventTitle = $app.findRecordById("events", eventId).getString("title");
      } catch (_) {
        // Event deleted in the meantime: the task's own title is enough
      }
    }
    const actorName = actor ? actor.getString("name") : "";
    const lib = require(`${__hooks}/push_lib.js`);
    const notifications = [];
    for (const userId of added) {
      const subs = $app.findRecordsByFilter("push_subscriptions", "user = {:user}", "", 0, 0, { user: userId });
      for (const sub of subs) {
        const t = TEXTS[sub.getString("lang")] || TEXTS.de;
        const endpoint = sub.getString("endpoint");
        const payload = {
          title: t.title,
          body: [shorten(task.getString("title"), 180), eventTitle, actorName ? t.by(actorName) : ""]
            .filter(Boolean)
            .join(" · "),
          path: "/tutor/tasks",
          tag: `task-${task.id}`,
        };
        notifications.push(
          lib.isFcmEndpoint(endpoint)
            ? { endpoint, payload }
            : { endpoint, keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") }, payload },
        );
      }
    }
    lib.send(notifications);
  } catch (err) {
    console.log("tasks: assignment not announced:", err);
  }
}

module.exports = { notifyAssigned, idsOf };
