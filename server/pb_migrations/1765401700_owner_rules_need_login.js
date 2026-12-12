/// <reference path="../pb_data/types.d.ts" />

/**
 * Owner checks like `author = @request.auth.id` also match when both sides are empty: a visitor
 * without login has an empty @request.auth.id, and some records have no owner (any more):
 * - messages from Matrix have no author
 * - polls whose creator deleted their account have an empty createdBy
 * So anyone could delete those (and close such polls) without logging in, given the record's id,
 * which every account sees. The owner checks now need a login first.
 */

const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';
const LOGGED_IN = '@request.auth.id != ""';

const OLD = {
  messagesDelete: `author = @request.auth.id || (${STAFF} && (chat.kind = "open" || chat.kind = "broadcast"))`,
  pollsOwnerOrAdmin: 'createdBy = @request.auth.id || @request.auth.role = "admin"',
};

const NEW = {
  messagesDelete: `${LOGGED_IN} && (author = @request.auth.id || (${STAFF} && (chat.kind = "open" || chat.kind = "broadcast")))`,
  pollsOwnerOrAdmin: `${LOGGED_IN} && (createdBy = @request.auth.id || @request.auth.role = "admin")`,
};

function apply(app, rules) {
  const messages = app.findCollectionByNameOrId("messages");
  messages.deleteRule = rules.messagesDelete;
  app.save(messages);

  const polls = app.findCollectionByNameOrId("polls");
  polls.updateRule = rules.pollsOwnerOrAdmin;
  polls.deleteRule = rules.pollsOwnerOrAdmin;
  app.save(polls);
}

migrate(
  (app) => apply(app, NEW),
  (app) => apply(app, OLD),
);
