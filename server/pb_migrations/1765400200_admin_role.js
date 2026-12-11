/// <reference path="../pb_data/types.d.ts" />

/**
 * Adds the "admin" role: a tutor with extra rights. Admins count as tutors everywhere and are
 * the only ones who may create or delete ticket offers and change their price. Other tutors keep
 * selling tickets, recording payments, checking people in and editing the capacity.
 *
 * Only superusers grant "admin" (dashboard → users → role); no sign-up code leads to it.
 *
 * Every rule that mentioned tutors is set again in full, so this file shows them all.
 */

/** Rules for tutor-level access, given the expression that means "is staff". */
function rules(STAFF, ADMIN) {
  return {
    users: {
      listRule: `id = @request.auth.id || ${STAFF}`,
      viewRule: `id = @request.auth.id || ${STAFF}`,
    },
    events: { createRule: STAFF, updateRule: STAFF, deleteRule: STAFF },
    tasks: { listRule: STAFF, viewRule: STAFF, createRule: STAFF, updateRule: STAFF, deleteRule: STAFF },
    announcements: { createRule: STAFF, updateRule: STAFF, deleteRule: STAFF },
    ticket_offers: ADMIN
      ? {
          // Only admins create or delete offers or change a price; tutors may edit the rest
          createRule: ADMIN,
          updateRule: `${STAFF} && (@request.body.priceCents:isset = false || @request.body.priceCents = priceCents || ${ADMIN})`,
          deleteRule: ADMIN,
        }
      : { createRule: STAFF, updateRule: STAFF, deleteRule: STAFF },
    tickets: {
      listRule: `${STAFF} || (user != "" && user = @request.auth.id)`,
      viewRule: `${STAFF} || (user != "" && user = @request.auth.id)`,
      createRule: STAFF,
      updateRule: STAFF,
      deleteRule: STAFF,
    },
    messages: {
      // Post only as yourself, with your own name; the tutor badge must match the real role
      createRule:
        '@request.auth.id != "" && @request.body.author = @request.auth.id && @request.body.authorName = @request.auth.name' +
        ` && (@request.body.authorIsTutor:isset = false || @request.body.authorIsTutor = false || ${STAFF})`,
      deleteRule: `author = @request.auth.id || ${STAFF}`,
    },
  };
}

function apply(app, all) {
  for (const [name, set] of Object.entries(all)) {
    const c = app.findCollectionByNameOrId(name);
    for (const [rule, value] of Object.entries(set)) c[rule] = value;
    app.save(c);
  }
}

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.fields.getByName("role").values = ["ersti", "tutor", "admin"];
    app.save(users);

    apply(app, rules('(@request.auth.role = "tutor" || @request.auth.role = "admin")', '@request.auth.role = "admin"'));
  },
  (app) => {
    apply(app, rules('@request.auth.role = "tutor"', null));

    // Admins fall back to plain tutors
    app.db().newQuery("UPDATE users SET role = 'tutor' WHERE role = 'admin'").execute();
    const users = app.findCollectionByNameOrId("users");
    users.fields.getByName("role").values = ["ersti", "tutor"];
    app.save(users);
  },
);
