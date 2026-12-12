/// <reference path="../pb_data/types.d.ts" />

/**
 * Matrix bridge (see pb_hooks/matrix.pb.js and the README): a chat can be linked to a Matrix room,
 * and through the room's own bridges to Discord and Signal.
 * - chats.matrixRoom: the linked room's ID ("!abc:example.org"). Only superusers set it in the
 *   dashboard; direct chats are never linked.
 * - messages: author is now optional, because messages from Matrix have no account here. They
 *   carry the sender's name in authorName, e.g. "Anna (Discord)".
 *   matrixEvent / matrixSender: the Matrix event ID and, for messages from Matrix, the Matrix user.
 *   Both are hidden from the API; only the server needs them.
 *   edited: when the text was last changed. Authors may now edit the text of their own messages.
 * - reactions: emoji reactions on messages, from the app (own account) or from Matrix (senderName).
 * The app has no screens for edits and reactions yet; the data and the bridge already handle them.
 */

const LOGGED_IN = '@request.auth.id != ""';
const MESSAGE_VISIBLE =
  'message.chat.kind = "broadcast" || message.chat.kind = "open" || message.chat.members.id ?= @request.auth.id';
const NO_MATRIX_FIELDS = "@request.body.matrixEvent:isset = false && @request.body.matrixSender:isset = false";

migrate(
  (app) => {
    const chats = app.findCollectionByNameOrId("chats");
    chats.fields.add(new TextField({ name: "matrixRoom", max: 255 }));
    // Linked only through the dashboard
    chats.createRule += ' && @request.body.matrixRoom:isset = false';
    chats.updateRule += ' && @request.body.matrixRoom:isset = false';
    app.save(chats);

    const messages = app.findCollectionByNameOrId("messages");
    messages.fields.getByName("author").required = false;
    messages.fields.add(new TextField({ name: "matrixEvent", max: 255, hidden: true }));
    messages.fields.add(new TextField({ name: "matrixSender", max: 255, hidden: true }));
    messages.fields.add(new DateField({ name: "edited" }));
    messages.addIndex("idx_messages_matrix_event", true, "matrixEvent", "matrixEvent != ''");
    messages.createRule += ` && ${NO_MATRIX_FIELDS} && @request.body.edited:isset = false`;
    // Only the text of your own messages; pb_hooks/matrix.pb.js stamps "edited"
    messages.updateRule =
      `${LOGGED_IN} && author = @request.auth.id && ${NO_MATRIX_FIELDS}` +
      " && @request.body.chat:isset = false && @request.body.author:isset = false" +
      " && @request.body.authorName:isset = false && @request.body.authorIsTutor:isset = false" +
      " && @request.body.edited:isset = false";
    app.save(messages);

    const users = app.findCollectionByNameOrId("users");
    const reactions = new Collection({
      type: "base",
      name: "reactions",
      listRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      // The hook checks that the message is in a chat you can see and sets your name
      createRule: `${LOGGED_IN} && @request.body.user = @request.auth.id && ${NO_MATRIX_FIELDS}`,
      updateRule: null,
      deleteRule: `${LOGGED_IN} && user = @request.auth.id`,
      fields: [
        { name: "message", type: "relation", collectionId: messages.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "key", type: "text", required: true, max: 64 },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: true },
        { name: "senderName", type: "text", max: 100 },
        { name: "matrixEvent", type: "text", max: 255, hidden: true },
        { name: "matrixSender", type: "text", max: 255, hidden: true },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      ],
      indexes: [
        // One reaction per person and emoji
        "CREATE UNIQUE INDEX idx_reactions_user_key ON reactions (message, user, key) WHERE user != ''",
        "CREATE UNIQUE INDEX idx_reactions_matrix_event ON reactions (matrixEvent) WHERE matrixEvent != ''",
      ],
    });
    app.save(reactions);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("reactions"));

    // Messages from Matrix have no author and can't stay once author is required again
    app.db().newQuery("DELETE FROM messages WHERE author = ''").execute();
    const messages = app.findCollectionByNameOrId("messages");
    messages.removeIndex("idx_messages_matrix_event");
    for (const name of ["matrixEvent", "matrixSender", "edited"]) messages.fields.removeByName(name);
    messages.fields.getByName("author").required = true;
    messages.createRule = messages.createRule.replace(` && ${NO_MATRIX_FIELDS} && @request.body.edited:isset = false`, "");
    messages.updateRule = null;
    app.save(messages);

    const chats = app.findCollectionByNameOrId("chats");
    chats.fields.removeByName("matrixRoom");
    chats.createRule = chats.createRule.replace(' && @request.body.matrixRoom:isset = false', "");
    chats.updateRule = chats.updateRule.replace(' && @request.body.matrixRoom:isset = false', "");
    app.save(chats);
  },
);
