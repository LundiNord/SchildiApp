/// <reference path="../pb_data/types.d.ts" />

/**
 * A secret code per account, part of its personal QR code. Account ids aren't secret (every
 * message shows its author's id), so scanning in person is proven by this code instead: it's
 * needed to start a direct chat with, or add to a group, someone you don't share a chat with yet
 * (checked in pb_hooks/chats.pb.js).
 *
 * Only the account itself, tutors and people who already share a chat with it can read the code.
 * New accounts get one from the hook.
 */

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new TextField({ name: "qrCode", max: 32 }));
    app.save(users);

    for (const user of app.findAllRecords("users")) {
      user.set("qrCode", $security.randomString(16));
      app.save(user);
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("qrCode");
    app.save(users);
  },
);
