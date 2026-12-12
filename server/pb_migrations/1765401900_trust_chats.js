/// <reference path="../pb_data/types.d.ts" />

/**
 * "Vertrauensperson": an Ersti's confidential chat with the admins (kind "trust"). The Ersti
 * creates it; pb_hooks/trust_chats.pb.js fills in the members (the Ersti and every admin, kept in
 * step when someone becomes or stops being admin), allows one per Ersti, keeps it out of Matrix and
 * deletes it with the Ersti's account. Clients can't change or delete it (update/delete rules
 * stay limited to groups).
 */

const LOGGED_IN = '@request.auth.id != ""';

migrate(
  (app) => {
    const chats = app.findCollectionByNameOrId("chats");
    const kind = chats.fields.getByName("kind");
    kind.values = ["broadcast", "open", "group", "direct", "trust"];
    chats.createRule =
      `${LOGGED_IN} && @request.body.createdBy = @request.auth.id` +
      ' && (@request.body.kind = "group" || @request.body.kind = "direct" || @request.body.kind = "trust")' +
      " && @request.body.matrixRoom:isset = false";
    app.save(chats);
  },
  (app) => {
    app.db().newQuery("DELETE FROM chats WHERE kind = 'trust'").execute();
    const chats = app.findCollectionByNameOrId("chats");
    const kind = chats.fields.getByName("kind");
    kind.values = ["broadcast", "open", "group", "direct"];
    chats.createRule =
      `${LOGGED_IN} && @request.body.createdBy = @request.auth.id` +
      ' && (@request.body.kind = "group" || @request.body.kind = "direct")' +
      " && @request.body.matrixRoom:isset = false";
    app.save(chats);
  },
);
