/// <reference path="../pb_data/types.d.ts" />

/**
 * The secret part of the personal QR code (users.qrCode) proves meeting in person (chats) and
 * holding a ticket (ticket check at the door). So it is hidden from the API: only its owner and
 * tutors/admins get it (pb_hooks/chats.pb.js, onRecordEnrich). Before, everyone who could see an
 * account (e.g. members of a shared chat) could read it and pass someone's ticket off as their own.
 * Nobody sets it through the API either; the server gives each account one.
 */
const UPDATE_BEFORE = "id = @request.auth.id && @request.body.role:isset = false";

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.getByName("qrCode").hidden = true;
    users.updateRule = `${UPDATE_BEFORE} && @request.body.qrCode:isset = false`;
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.getByName("qrCode").hidden = false;
    users.updateRule = UPDATE_BEFORE;
    app.save(users);
  },
);
