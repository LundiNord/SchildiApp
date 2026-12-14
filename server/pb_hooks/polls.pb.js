/// <reference path="../pb_data/types.d.ts" />

/**
 * Poll checks the API rules can't express (see pb_migrations/1765400000_init_schildi.js):
 * - Starting a poll: in a chat only where you may write (tutors/admins in "Infos" and "Alle",
 *   members in groups and direct chats), or under a news post (pb_migrations/1765402100_news_polls.js);
 *   always exactly one of the two, with 2–6 non-empty options. Totals start at zero.
 * - Changing a poll: only `closed` changes; question, options and totals stay as they are.
 * - Voting: in a chat you can see (news polls: any account), on an open poll, for an option that exists.
 * - After every vote change the server counts the votes again and saves the totals, which
 *   realtime then sends to everyone. Nobody can read other people's votes.
 * Superusers (dashboard) skip the request checks. Helpers live in polls_lib.js.
 */

onRecordCreateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");
  const lib = require(`${__hooks}/polls_lib.js`);

  lib.requirePlace(e.record, auth);
  const options = lib.optionsOf(e.record).map((o) => String(o == null ? "" : o).trim());
  if (options.length < 2 || options.length > 6 || options.some((o) => !o || o.length > 100)) {
    throw new BadRequestError("Eine Umfrage braucht 2 bis 6 Antworten mit höchstens 100 Zeichen.");
  }
  const question = e.record.getString("question").trim();
  if (!question) throw new BadRequestError("Die Frage fehlt.");

  e.record.set("question", question);
  e.record.set("options", options);
  e.record.set("counts", options.map(() => 0));
  e.record.set("voters", 0);
  e.record.set("closed", false);
  e.next();
}, "polls");

onRecordUpdateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  const before = e.record.original();
  for (const field of ["chat", "announcement", "question", "options", "counts", "voters", "createdBy"]) {
    if (e.record.getString(field) !== before.getString(field)) {
      throw new BadRequestError("An einer Umfrage lässt sich nur noch ändern, ob sie geschlossen ist.");
    }
  }
  e.next();
}, "polls");

onRecordCreateRequest((e) => {
  require(`${__hooks}/polls_lib.js`).checkVote(e);
  e.next();
}, "poll_votes");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/polls_lib.js`).checkVote(e);
  e.next();
}, "poll_votes");

// Taking a vote back changes the totals too, so not once the poll is closed.
// (Votes of a deleted account still go: that is no API request and doesn't run this.)
onRecordDeleteRequest((e) => {
  const auth = e.requestInfo().auth;
  if (!(auth && auth.isSuperuser())) {
    let closed = false;
    try {
      closed = $app.findRecordById("polls", e.record.getString("poll")).getBool("closed");
    } catch (_) {}
    if (closed) throw new BadRequestError("Diese Umfrage ist schon geschlossen.");
  }
  e.next();
}, "poll_votes");

onRecordAfterCreateSuccess((e) => {
  e.next();
  require(`${__hooks}/polls_lib.js`).recount(e.record.getString("poll"));
}, "poll_votes");

onRecordAfterUpdateSuccess((e) => {
  e.next();
  require(`${__hooks}/polls_lib.js`).recount(e.record.getString("poll"));
}, "poll_votes");

// Also runs when a vote goes with a deleted account (cascade)
onRecordAfterDeleteSuccess((e) => {
  e.next();
  require(`${__hooks}/polls_lib.js`).recount(e.record.getString("poll"));
}, "poll_votes");
