/// <reference path="../pb_data/types.d.ts" />

/**
 * Schema and access rules for SchildiApp.
 *
 * Who can do what:
 * - Anyone (no login): read the week plan, announcements and ticket offers.
 * - Erstis (role "ersti", self sign-up): see only their own tickets, read and write chat.
 * - Tutors (role "tutor", via the tutor sign-up code or set by an admin): manage everything.
 *
 * The sign-up code decides the role (pb_hooks/signup_code.pb.js); afterwards only superusers change `role`.
 */

const TUTOR = '@request.auth.role = "tutor"';
const LOGGED_IN = '@request.auth.id != ""';

migrate(
  (app) => {
    // --- users: add role, lock it down -------------------------------------------------------
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(
      new SelectField({ name: "role", values: ["ersti", "tutor"], maxSelect: 1 }),
    );
    // Own record, or tutors (to see who is who). Erstis cannot list other users.
    users.listRule = `id = @request.auth.id || ${TUTOR}`;
    users.viewRule = `id = @request.auth.id || ${TUTOR}`;
    // Sign-up allowed, but never with a role other than ersti
    users.createRule = '@request.body.role:isset = false || @request.body.role = "ersti"';
    // Users may edit their own name etc., but not their role
    users.updateRule = "id = @request.auth.id && @request.body.role:isset = false";
    users.deleteRule = "id = @request.auth.id";
    app.save(users);

    const usersId = users.id;
    const timestamps = [
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ];

    // --- events (week plan) ------------------------------------------------------------------
    const events = new Collection({
      type: "base",
      name: "events",
      listRule: "",
      viewRule: "",
      createRule: TUTOR,
      updateRule: TUTOR,
      deleteRule: TUTOR,
      fields: [
        { name: "day", type: "number", required: false, min: 0, max: 5, onlyInt: true },
        { name: "start", type: "text", max: 5, pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
        { name: "end", type: "text", max: 5, pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
        { name: "title", type: "text", required: true, max: 200 },
        { name: "location", type: "text", max: 300 },
        { name: "mapUrl", type: "url" },
        { name: "notes", type: "text", max: 2000 },
        { name: "sort", type: "number" },
        { name: "leads", type: "relation", collectionId: usersId, maxSelect: 50, cascadeDelete: false },
        ...timestamps,
      ],
    });
    app.save(events);

    // --- tasks (tutors only) -----------------------------------------------------------------
    const tasks = new Collection({
      type: "base",
      name: "tasks",
      listRule: TUTOR,
      viewRule: TUTOR,
      createRule: TUTOR,
      updateRule: TUTOR,
      deleteRule: TUTOR,
      fields: [
        { name: "title", type: "text", required: true, max: 300 },
        { name: "event", type: "relation", collectionId: events.id, maxSelect: 1, cascadeDelete: false },
        { name: "assignees", type: "relation", collectionId: usersId, maxSelect: 50, cascadeDelete: false },
        { name: "done", type: "bool" },
        ...timestamps,
      ],
    });
    app.save(tasks);

    // --- announcements -----------------------------------------------------------------------
    const announcements = new Collection({
      type: "base",
      name: "announcements",
      listRule: "",
      viewRule: "",
      createRule: TUTOR,
      updateRule: TUTOR,
      deleteRule: TUTOR,
      fields: [
        { name: "text", type: "text", required: true, max: 4000 },
        { name: "pinned", type: "bool" },
        // Stored as text so Erstis can see who posted without access to the users list
        { name: "authorName", type: "text", max: 100 },
        ...timestamps,
      ],
    });
    app.save(announcements);

    // --- ticket offers -----------------------------------------------------------------------
    const offers = new Collection({
      type: "base",
      name: "ticket_offers",
      listRule: "",
      viewRule: "",
      createRule: TUTOR,
      updateRule: TUTOR,
      deleteRule: TUTOR,
      fields: [
        { name: "title", type: "text", required: true, max: 200 },
        { name: "priceCents", type: "number", min: 0, onlyInt: true },
        { name: "event", type: "relation", collectionId: events.id, maxSelect: 1, cascadeDelete: false },
        { name: "capacity", type: "number", min: 0, onlyInt: true },
        ...timestamps,
      ],
    });
    app.save(offers);

    // --- tickets: Erstis see only their own --------------------------------------------------
    const tickets = new Collection({
      type: "base",
      name: "tickets",
      listRule: `${TUTOR} || (user != "" && user = @request.auth.id)`,
      viewRule: `${TUTOR} || (user != "" && user = @request.auth.id)`,
      createRule: TUTOR,
      updateRule: TUTOR,
      deleteRule: TUTOR,
      fields: [
        { name: "offer", type: "relation", collectionId: offers.id, maxSelect: 1, required: true, cascadeDelete: true },
        // Linked Ersti account (optional: tutors can also sell to someone without the app)
        { name: "user", type: "relation", collectionId: usersId, maxSelect: 1, cascadeDelete: true },
        { name: "holderName", type: "text", required: true, max: 100 },
        { name: "code", type: "text", required: true, min: 6, max: 12 },
        { name: "paid", type: "bool" },
        { name: "collectedBy", type: "relation", collectionId: usersId, maxSelect: 1, cascadeDelete: false },
        { name: "paidAt", type: "date" },
        { name: "checkedIn", type: "bool" },
        ...timestamps,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_tickets_code ON tickets (code)"],
    });
    app.save(tickets);

    // --- chat messages: logged-in users only -------------------------------------------------
    const messages = new Collection({
      type: "base",
      name: "messages",
      listRule: LOGGED_IN,
      viewRule: LOGGED_IN,
      // You can only post as yourself, with your own name
      createRule: `${LOGGED_IN} && @request.body.author = @request.auth.id && @request.body.authorName = @request.auth.name`,
      updateRule: null,
      deleteRule: `author = @request.auth.id || ${TUTOR}`,
      fields: [
        { name: "text", type: "text", required: true, max: 2000 },
        { name: "author", type: "relation", collectionId: usersId, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "authorName", type: "text", max: 100 },
        { name: "authorIsTutor", type: "bool" },
        ...timestamps,
      ],
    });
    // Tutor badge must match the real role
    messages.createRule +=
      ' && (@request.body.authorIsTutor:isset = false || @request.body.authorIsTutor = false || @request.auth.role = "tutor")';
    app.save(messages);
  },
  (app) => {
    for (const name of ["messages", "tickets", "ticket_offers", "announcements", "tasks", "events"]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("role");
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    users.createRule = "";
    users.updateRule = "id = @request.auth.id";
    users.deleteRule = "id = @request.auth.id";
    app.save(users);
  },
);
