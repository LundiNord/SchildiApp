/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/polls.pb.js. Not a hook file itself (no .pb.js), so PocketBase only loads
 * it through require() inside a handler: handlers run in their own context and can't share
 * top-level functions.
 */

/** Throws unless the account may see (and so vote in) the chat. */
function requireChatAccess(chatId, auth) {
  let chat;
  try {
    chat = $app.findRecordById("chats", chatId);
  } catch (_) {
    throw new BadRequestError("Diesen Chat gibt es nicht.");
  }
  const kind = chat.getString("kind");
  if (kind !== "broadcast" && kind !== "open") {
    const members = chat.get("members") || [];
    let member = false;
    for (let i = 0; i < members.length; i++) if (String(members[i]) === auth.id) member = true;
    if (!member) throw new ForbiddenError("Du bist nicht in diesem Chat.");
  }
  return chat;
}

/**
 * Throws unless a new poll belongs to exactly one place: a chat the account may see, or an
 * existing news post (only staff get that far: the create rule).
 */
function requirePlace(poll, auth) {
  const chatId = poll.getString("chat");
  const announcementId = poll.getString("announcement");
  if (!chatId === !announcementId) {
    throw new BadRequestError("Eine Umfrage gehört entweder zu einem Chat oder zu einer Neuigkeit.");
  }
  if (chatId) return requireChatAccess(chatId, auth);
  try {
    $app.findRecordById("announcements", announcementId);
  } catch (_) {
    throw new BadRequestError("Diese Neuigkeit gibt es nicht.");
  }
}

/** The options of a poll record as an array of strings. */
function optionsOf(poll) {
  try {
    const parsed = JSON.parse(poll.getString("options") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

/** Checks a vote before it is saved: open poll, visible chat, existing option. */
function checkVote(e) {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return;
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");
  let poll;
  try {
    poll = $app.findRecordById("polls", e.record.getString("poll"));
  } catch (_) {
    throw new BadRequestError("Diese Umfrage gibt es nicht.");
  }
  if (poll.getBool("closed")) throw new BadRequestError("Diese Umfrage ist schon geschlossen.");
  // News polls: every account votes; chat polls: whoever sees the chat
  if (poll.getString("chat")) requireChatAccess(poll.getString("chat"), auth);
  const option = e.record.getInt("option");
  if (option < 0 || option >= optionsOf(poll).length) throw new BadRequestError("Diese Antwort gibt es nicht.");
}

/** Counts the votes of a poll again and saves the totals (skipped if the poll is gone). */
function recount(pollId) {
  let poll;
  try {
    poll = $app.findRecordById("polls", pollId);
  } catch (_) {
    return;
  }
  const rows = arrayOf(new DynamicModel({ option: 0, n: 0 }));
  $app
    .db()
    .newQuery("SELECT [[option]] AS option, COUNT(*) AS n FROM poll_votes WHERE poll = {:poll} GROUP BY [[option]]")
    .bind({ poll: pollId })
    .all(rows);
  const counts = optionsOf(poll).map(() => 0);
  let voters = 0;
  for (const row of rows) {
    if (row.option >= 0 && row.option < counts.length) counts[row.option] = row.n;
    voters += row.n;
  }
  poll.set("counts", counts);
  poll.set("voters", voters);
  $app.save(poll);
}

module.exports = { requireChatAccess, requirePlace, optionsOf, checkVote, recount };
