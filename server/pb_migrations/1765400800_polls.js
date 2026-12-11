/// <reference path="../pb_data/types.d.ts" />

/**
 * Polls in chats, started by tutors and admins. Votes are anonymous: each account can read only
 * its own vote; everyone sees the totals, which pb_hooks/polls.pb.js keeps in `counts`/`voters`.
 * Who may post in which chat, valid options and the read-only totals are checked in that hook.
 */

const LOGGED_IN = '@request.auth.id != ""';
const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';
const VISIBLE = 'chat.kind = "broadcast" || chat.kind = "open" || chat.members.id ?= @request.auth.id';
const OWNER_OR_ADMIN = 'createdBy = @request.auth.id || @request.auth.role = "admin"';

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const chats = app.findCollectionByNameOrId("chats");

    const polls = new Collection({
      type: "base",
      name: "polls",
      listRule: `${LOGGED_IN} && (${VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${VISIBLE})`,
      createRule: `${STAFF} && @request.body.createdBy = @request.auth.id`,
      updateRule: OWNER_OR_ADMIN,
      deleteRule: OWNER_OR_ADMIN,
      fields: [
        { name: "chat", type: "relation", collectionId: chats.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "question", type: "text", max: 200, required: true },
        { name: "options", type: "json", maxSize: 4000 },
        { name: "counts", type: "json", maxSize: 1000 },
        { name: "voters", type: "number", onlyInt: true, min: 0 },
        { name: "closed", type: "bool" },
        { name: "createdBy", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    app.save(polls);

    const OWN = "user = @request.auth.id";
    const votes = new Collection({
      type: "base",
      name: "poll_votes",
      listRule: OWN,
      viewRule: OWN,
      createRule: `${LOGGED_IN} && @request.body.user = @request.auth.id`,
      updateRule: `${OWN} && (@request.body.user:isset = false || @request.body.user = @request.auth.id) && (@request.body.poll:isset = false || @request.body.poll = poll)`,
      deleteRule: OWN,
      fields: [
        { name: "poll", type: "relation", collectionId: polls.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "option", type: "number", onlyInt: true, min: 0 },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_poll_votes_poll_user ON poll_votes (poll, user)"],
    });
    app.save(votes);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("poll_votes"));
    app.delete(app.findCollectionByNameOrId("polls"));
  },
);
