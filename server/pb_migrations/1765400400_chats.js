/// <reference path="../pb_data/types.d.ts" />

/**
 * Several chats instead of one:
 * - "Infos" (broadcast): everyone reads, only tutors and admins write.
 * - "Alle" (open): everyone reads and writes. Messages from the old single chat move here.
 * - Groups: anyone creates one; the creator manages its members.
 * - Direct chats between two people: with tutors/admins, or with someone you share a group with.
 *
 * The two default chats have no member list. What the rules below can't express (who may start a
 * direct chat, who may write where, what non-creators may change) is checked in
 * pb_hooks/chats.pb.js.
 *
 * Users become visible to more people so names show up: tutors and admins to everyone logged in,
 * Erstis to the people they share a group or direct chat with. Emails stay hidden.
 */

const LOGGED_IN = '@request.auth.id != ""';
const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';

/** Rules from 1765400200_admin_role.js, restored on the way down. */
const OLD = {
  usersRead: `id = @request.auth.id || ${STAFF}`,
  messagesRead: LOGGED_IN,
  messagesDelete: `author = @request.auth.id || ${STAFF}`,
};

// "Shares a chat": one of this user's chats (back-relation) also has the caller as a member.
// (Two `members.id ?=` conditions on the same chat would share one join and never match.)
const USERS_READ =
  `id = @request.auth.id || ${STAFF}` +
  ` || (${LOGGED_IN} && (role = "tutor" || role = "admin"))` +
  ` || (${LOGGED_IN} && chats_via_members.members.id ?= @request.auth.id)`;

const CHAT_VISIBLE = 'kind = "broadcast" || kind = "open" || members.id ?= @request.auth.id';
const MESSAGE_VISIBLE = 'chat.kind = "broadcast" || chat.kind = "open" || chat.members.id ?= @request.auth.id';

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");

    const chats = new Collection({
      type: "base",
      name: "chats",
      listRule: `${LOGGED_IN} && (${CHAT_VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${CHAT_VISIBLE})`,
      createRule:
        `${LOGGED_IN} && @request.body.createdBy = @request.auth.id` +
        ' && (@request.body.kind = "group" || @request.body.kind = "direct")',
      // Members only; the hook lets non-creators do nothing but leave
      updateRule: `${LOGGED_IN} && kind = "group" && members.id ?= @request.auth.id`,
      deleteRule: `${LOGGED_IN} && kind = "group" && createdBy = @request.auth.id`,
      fields: [
        { name: "kind", type: "select", values: ["broadcast", "open", "group", "direct"], maxSelect: 1, required: true },
        { name: "name", type: "text", max: 100 },
        { name: "members", type: "relation", collectionId: users.id, maxSelect: 500, cascadeDelete: false },
        { name: "createdBy", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    app.save(chats);

    const infos = new Record(chats);
    infos.set("kind", "broadcast");
    infos.set("name", "Infos");
    app.save(infos);
    const alle = new Record(chats);
    alle.set("kind", "open");
    alle.set("name", "Alle");
    app.save(alle);

    // Messages belong to a chat; the old ones go to "Alle"
    let messages = app.findCollectionByNameOrId("messages");
    messages.fields.add(
      new RelationField({ name: "chat", collectionId: chats.id, maxSelect: 1, cascadeDelete: true, required: false }),
    );
    app.save(messages);
    app.db().newQuery("UPDATE messages SET chat = {:chat}").bind({ chat: alle.id }).execute();

    messages = app.findCollectionByNameOrId("messages");
    messages.fields.getByName("chat").required = true;
    messages.listRule = `${LOGGED_IN} && (${MESSAGE_VISIBLE})`;
    messages.viewRule = `${LOGGED_IN} && (${MESSAGE_VISIBLE})`;
    messages.deleteRule = `author = @request.auth.id || (${STAFF} && (chat.kind = "open" || chat.kind = "broadcast"))`;
    app.save(messages);

    users.listRule = USERS_READ;
    users.viewRule = USERS_READ;
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.listRule = OLD.usersRead;
    users.viewRule = OLD.usersRead;
    app.save(users);

    // Messages from groups and direct chats would turn public in the single chat, so drop them first
    app
      .db()
      .newQuery("DELETE FROM messages WHERE chat IN (SELECT id FROM chats WHERE kind IN ('group', 'direct'))")
      .execute();

    const messages = app.findCollectionByNameOrId("messages");
    messages.fields.removeByName("chat");
    messages.listRule = OLD.messagesRead;
    messages.viewRule = OLD.messagesRead;
    messages.deleteRule = OLD.messagesDelete;
    app.save(messages);

    app.delete(app.findCollectionByNameOrId("chats"));
  },
);
