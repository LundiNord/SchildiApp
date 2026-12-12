/// <reference path="../pb_data/types.d.ts" />

/**
 * Schema, access rules and server settings of SchildiApp, in one place.
 *
 * Roles (users.role):
 * - "ersti": self sign-up with SIGNUP_CODE.
 * - "tutor": sign-up with TUTOR_SIGNUP_CODE, or set by a superuser.
 * - "admin": a tutor with extra rights; only superusers grant it (dashboard → users → role).
 * The sign-up code decides the role (pb_hooks/signup_code.pb.js); afterwards only superusers change it.
 * "Staff" below means tutors and admins.
 *
 * What the rules here can't express is checked in pb_hooks/ (chats, polls, tickets, push, live, matrix).
 */

const LOGGED_IN = '@request.auth.id != ""';
const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';
const ADMIN = '@request.auth.role = "admin"';
const OWN = "user = @request.auth.id";
/** Requests can't set `user` to anyone but themselves. */
const KEEP_OWN_USER = "(@request.body.user:isset = false || @request.body.user = @request.auth.id)";

const CREATED = { name: "created", type: "autodate", onCreate: true, onUpdate: false };
const UPDATED = { name: "updated", type: "autodate", onCreate: true, onUpdate: true };
const TIME = "^([01]\\d|2[0-3]):[0-5]\\d$";

const CHAT_VISIBLE = 'kind = "broadcast" || kind = "open" || members.id ?= @request.auth.id';
const MESSAGE_VISIBLE = 'chat.kind = "broadcast" || chat.kind = "open" || chat.members.id ?= @request.auth.id';
const NO_MATRIX_FIELDS = "@request.body.matrixEvent:isset = false && @request.body.matrixSender:isset = false";

/**
 * Rate limits per IP (abuse protection, part 1; failed logins and sign-up codes are counted in
 * pb_hooks/abuse.pb.js). Generous on purpose: at the welcome talk a whole lecture hall may share
 * one public IP (university Wi-Fi behind NAT) and sign up within minutes.
 * Adjustable later in the dashboard: Settings → Application → Rate limits.
 */
const RATE_LIMITS = [
  // Logins: also counts the automatic login right after sign-up
  { label: "*:authWithPassword", maxRequests: 60, duration: 60, audience: "" },
  { label: "*:authRefresh", maxRequests: 60, duration: 60, audience: "" },
  // Sign-ups and everything that would send an e-mail
  { label: "users:create", maxRequests: 60, duration: 60, audience: "" },
  { label: "*:requestPasswordReset", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestVerification", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestEmailChange", maxRequests: 5, duration: 60, audience: "" },
  { label: "*:requestOTP", maxRequests: 5, duration: 60, audience: "" },
  // Chat spam
  { label: "messages:create", maxRequests: 120, duration: 60, audience: "" },
  { label: "*:create", maxRequests: 200, duration: 60, audience: "" },
  { label: "/api/batch", maxRequests: 10, duration: 10, audience: "" },
  // Everything else: only stops floods, normal use stays far below
  { label: "/api/", maxRequests: 1200, duration: 60, audience: "" },
];

/** Created here, deleted again on the way down (in reverse). */
const COLLECTIONS = [
  "events", "tasks", "announcements", "ticket_offers", "tickets", "chats", "messages", "reactions",
  "preferences", "polls", "poll_votes", "push_subscriptions", "ophase", "live_locations",
];

migrate(
  (app) => {
    // --- users -------------------------------------------------------------------------------
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new SelectField({ name: "role", values: ["ersti", "tutor", "admin"], maxSelect: 1 }));
    // Secret part of the personal QR code. Account ids aren't secret (every message shows its
    // author's id), so meeting in person is proven by this code: it's needed to start a direct chat
    // with, or add to a group, someone you don't share a chat with yet (pb_hooks/chats.pb.js, which
    // also gives every new account one).
    users.fields.add(new TextField({ name: "qrCode", max: 32 }));
    // Sign-up allowed, but never with a role other than ersti
    users.createRule = '@request.body.role:isset = false || @request.body.role = "ersti"';
    // Users may edit their own name etc., but not their role
    users.updateRule = "id = @request.auth.id && @request.body.role:isset = false";
    // Admins clean up registrations (src/app/admin/users.tsx), but can't delete other admins, so no
    // admin can lock the others out
    users.deleteRule = 'id = @request.auth.id || (@request.auth.role = "admin" && role != "admin")';
    app.save(users);
    // (listRule/viewRule follow below, once the chats exist)

    // --- events: the week plan ---------------------------------------------------------------
    const events = new Collection({
      type: "base",
      name: "events",
      listRule: "",
      viewRule: "",
      createRule: STAFF,
      updateRule: STAFF,
      deleteRule: STAFF,
      fields: [
        { name: "day", type: "number", required: false, min: 0, max: 5, onlyInt: true },
        { name: "start", type: "text", max: 5, pattern: TIME },
        { name: "end", type: "text", max: 5, pattern: TIME },
        { name: "title", type: "text", required: true, max: 200 },
        { name: "location", type: "text", max: 300 },
        { name: "mapUrl", type: "url" },
        { name: "notes", type: "text", max: 2000 },
        { name: "sort", type: "number" },
        { name: "leads", type: "relation", collectionId: users.id, maxSelect: 50, cascadeDelete: false },
        CREATED,
        UPDATED,
        // The date a reminder went out for this item, so it goes out only once (pb_hooks/reminders.pb.js)
        { name: "reminded", type: "text", max: 10, hidden: true },
      ],
    });
    app.save(events);

    // --- tasks: staff only -------------------------------------------------------------------
    const tasks = new Collection({
      type: "base",
      name: "tasks",
      listRule: STAFF,
      viewRule: STAFF,
      createRule: STAFF,
      updateRule: STAFF,
      deleteRule: STAFF,
      fields: [
        { name: "title", type: "text", required: true, max: 300 },
        { name: "event", type: "relation", collectionId: events.id, maxSelect: 1, cascadeDelete: false },
        { name: "assignees", type: "relation", collectionId: users.id, maxSelect: 50, cascadeDelete: false },
        { name: "done", type: "bool" },
        CREATED,
        UPDATED,
      ],
    });
    app.save(tasks);

    // --- announcements -----------------------------------------------------------------------
    const announcements = new Collection({
      type: "base",
      name: "announcements",
      listRule: "",
      viewRule: "",
      createRule: STAFF,
      updateRule: STAFF,
      deleteRule: STAFF,
      fields: [
        { name: "text", type: "text", required: true, max: 4000 },
        { name: "pinned", type: "bool" },
        // Stored as text so Erstis can see who posted without access to the users list
        { name: "authorName", type: "text", max: 100 },
        CREATED,
        UPDATED,
      ],
    });
    app.save(announcements);

    // --- ticket offers: only admins create or delete them or change a price -----------------
    const offers = new Collection({
      type: "base",
      name: "ticket_offers",
      listRule: "",
      viewRule: "",
      createRule: ADMIN,
      // Other tutors may edit the rest, e.g. the capacity
      updateRule: `${STAFF} && (@request.body.priceCents:isset = false || @request.body.priceCents = priceCents || ${ADMIN})`,
      deleteRule: ADMIN,
      fields: [
        { name: "title", type: "text", required: true, max: 200 },
        { name: "priceCents", type: "number", min: 0, onlyInt: true },
        { name: "event", type: "relation", collectionId: events.id, maxSelect: 1, cascadeDelete: false },
        { name: "capacity", type: "number", min: 0, onlyInt: true },
        CREATED,
        UPDATED,
      ],
    });
    app.save(offers);

    // --- tickets: Erstis see only their own --------------------------------------------------
    // Paid tickets are financial records (pb_hooks/tickets.pb.js): paidCents and collectorName are
    // written by the server at payment time, so later price changes and deleted tutor accounts
    // don't change them. Deleting an account keeps its paid tickets (without the name) and
    // deletes the unpaid ones, so `user` doesn't cascade.
    const tickets = new Collection({
      type: "base",
      name: "tickets",
      listRule: `${STAFF} || (user != "" && user = @request.auth.id)`,
      viewRule: `${STAFF} || (user != "" && user = @request.auth.id)`,
      createRule: STAFF,
      updateRule: STAFF,
      deleteRule: STAFF,
      fields: [
        { name: "offer", type: "relation", collectionId: offers.id, maxSelect: 1, required: true, cascadeDelete: true },
        // Linked Ersti account (optional: tutors can also sell to someone without the app)
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: "holderName", type: "text", required: true, max: 100 },
        { name: "code", type: "text", required: true, min: 6, max: 12 },
        { name: "paid", type: "bool" },
        { name: "collectedBy", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: "paidAt", type: "date" },
        { name: "checkedIn", type: "bool" },
        CREATED,
        UPDATED,
        // "cash" (to a tutor) or "card" (O-Phase card reader; only the method, never card details).
        // Empty on unpaid tickets.
        { name: "method", type: "select", values: ["cash", "card"], maxSelect: 1 },
        { name: "paidCents", type: "number", min: 0, onlyInt: true },
        { name: "collectorName", type: "text", max: 100 },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_tickets_code ON tickets (code)"],
    });
    app.save(tickets);

    // --- chats -------------------------------------------------------------------------------
    // - "Infos" (broadcast): everyone reads, only staff write.
    // - "Alle" (open): everyone reads and writes.
    // - Groups: anyone creates one; the creator manages its members.
    // - Direct chats between two people: with staff, or with someone you share a group with or
    //   whose QR code you scanned.
    // The two default chats have no member list. Who may start a direct chat, who may write where
    // and what non-creators may change is checked in pb_hooks/chats.pb.js.
    // matrixRoom: the linked Matrix room ("!abc:example.org", see pb_hooks/matrix.pb.js); only
    // superusers set it in the dashboard, direct chats are never linked.
    const chats = new Collection({
      type: "base",
      name: "chats",
      listRule: `${LOGGED_IN} && (${CHAT_VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${CHAT_VISIBLE})`,
      createRule:
        `${LOGGED_IN} && @request.body.createdBy = @request.auth.id` +
        ' && (@request.body.kind = "group" || @request.body.kind = "direct")' +
        " && @request.body.matrixRoom:isset = false",
      // Members only; the hook lets non-creators do nothing but leave
      updateRule: `${LOGGED_IN} && kind = "group" && members.id ?= @request.auth.id && @request.body.matrixRoom:isset = false`,
      deleteRule: `${LOGGED_IN} && kind = "group" && createdBy = @request.auth.id`,
      fields: [
        { name: "kind", type: "select", values: ["broadcast", "open", "group", "direct"], maxSelect: 1, required: true },
        { name: "name", type: "text", max: 100 },
        { name: "members", type: "relation", collectionId: users.id, maxSelect: 500, cascadeDelete: false },
        { name: "createdBy", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        CREATED,
        UPDATED,
        { name: "matrixRoom", type: "text", max: 255 },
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

    // Users are visible where their names show up: your own account, staff see everyone, staff are
    // visible to everyone logged in, and Erstis to the people they share a chat with. E-mails stay
    // hidden. "Shares a chat": one of this user's chats (back-relation) also has the caller as a
    // member. (Two `members.id ?=` conditions on the same chat would share one join and never match.)
    const usersRead =
      `id = @request.auth.id || ${STAFF}` +
      ` || (${LOGGED_IN} && (role = "tutor" || role = "admin"))` +
      ` || (${LOGGED_IN} && chats_via_members.members.id ?= @request.auth.id)`;
    users.listRule = usersRead;
    users.viewRule = usersRead;
    app.save(users);

    // --- messages ----------------------------------------------------------------------------
    // author is optional because messages from Matrix have no account here; they carry the
    // sender's name in authorName, e.g. "Anna (Discord)". matrixEvent / matrixSender: the Matrix
    // event and, for messages from Matrix, the Matrix user (hidden: only the server needs them).
    // edited: when the text was last changed (stamped by pb_hooks/matrix.pb.js).
    const messages = new Collection({
      type: "base",
      name: "messages",
      listRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      // Post only as yourself, with your own name; the tutor badge must match the real role
      createRule:
        `${LOGGED_IN} && @request.body.author = @request.auth.id && @request.body.authorName = @request.auth.name` +
        ` && (@request.body.authorIsTutor:isset = false || @request.body.authorIsTutor = false || ${STAFF})` +
        ` && ${NO_MATRIX_FIELDS} && @request.body.edited:isset = false`,
      // Only the text of your own messages
      updateRule:
        `${LOGGED_IN} && author = @request.auth.id && ${NO_MATRIX_FIELDS}` +
        " && @request.body.chat:isset = false && @request.body.author:isset = false" +
        " && @request.body.authorName:isset = false && @request.body.authorIsTutor:isset = false" +
        " && @request.body.edited:isset = false",
      deleteRule: `author = @request.auth.id || (${STAFF} && (chat.kind = "open" || chat.kind = "broadcast"))`,
      fields: [
        { name: "text", type: "text", required: true, max: 2000 },
        { name: "author", type: "relation", collectionId: users.id, maxSelect: 1, required: false, cascadeDelete: true },
        { name: "authorName", type: "text", max: 100 },
        { name: "authorIsTutor", type: "bool" },
        CREATED,
        UPDATED,
        { name: "chat", type: "relation", collectionId: chats.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "matrixEvent", type: "text", max: 255, hidden: true },
        { name: "matrixSender", type: "text", max: 255, hidden: true },
        { name: "edited", type: "date" },
      ],
    });
    messages.addIndex("idx_messages_matrix_event", true, "matrixEvent", "matrixEvent != ''");
    app.save(messages);

    // --- reactions: emoji on messages, from the app (own account) or from Matrix (senderName) --
    const reactionVisible =
      'message.chat.kind = "broadcast" || message.chat.kind = "open" || message.chat.members.id ?= @request.auth.id';
    const reactions = new Collection({
      type: "base",
      name: "reactions",
      listRule: `${LOGGED_IN} && (${reactionVisible})`,
      viewRule: `${LOGGED_IN} && (${reactionVisible})`,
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
        CREATED,
      ],
      indexes: [
        // One reaction per person and emoji
        "CREATE UNIQUE INDEX idx_reactions_user_key ON reactions (message, user, key) WHERE user != ''",
        "CREATE UNIQUE INDEX idx_reactions_matrix_event ON reactions (matrixEvent) WHERE matrixEvent != ''",
      ],
    });
    app.save(reactions);

    // --- preferences: what an Ersti tells the organisers (alcohol, diet, a note) -------------
    // A collection of its own because user records are visible to tutors and chat partners; this
    // one only to the Ersti and to admins. Every answer is voluntary ("unknown" = keine Angabe),
    // since declining alcohol can hint at religion.
    const preferences = new Collection({
      type: "base",
      name: "preferences",
      listRule: `${OWN} || ${ADMIN}`,
      viewRule: `${OWN} || ${ADMIN}`,
      createRule: `${LOGGED_IN} && @request.body.user = @request.auth.id`,
      updateRule: `${OWN} && ${KEEP_OWN_USER}`,
      deleteRule: `${OWN} || ${ADMIN}`,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "alcohol", type: "select", values: ["yes", "no", "unknown"], maxSelect: 1, required: true },
        { name: "diet", type: "select", values: ["all", "vegetarian", "vegan", "unknown"], maxSelect: 1, required: true },
        { name: "note", type: "text", max: 500 },
        CREATED,
        UPDATED,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_preferences_user ON preferences (user)"],
    });
    app.save(preferences);

    // --- polls in chats, started by staff ----------------------------------------------------
    // Votes are anonymous: each account reads only its own vote; everyone sees the totals, which
    // pb_hooks/polls.pb.js keeps in counts/voters. That hook also checks who may post where,
    // valid options and the read-only totals.
    const ownerOrAdmin = `createdBy = @request.auth.id || ${ADMIN}`;
    const polls = new Collection({
      type: "base",
      name: "polls",
      listRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      viewRule: `${LOGGED_IN} && (${MESSAGE_VISIBLE})`,
      createRule: `${STAFF} && @request.body.createdBy = @request.auth.id`,
      updateRule: ownerOrAdmin,
      deleteRule: ownerOrAdmin,
      fields: [
        { name: "chat", type: "relation", collectionId: chats.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "question", type: "text", max: 200, required: true },
        { name: "options", type: "json", maxSize: 4000 },
        { name: "counts", type: "json", maxSize: 1000 },
        { name: "voters", type: "number", onlyInt: true, min: 0 },
        { name: "closed", type: "bool" },
        { name: "createdBy", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        CREATED,
        UPDATED,
      ],
    });
    app.save(polls);

    const votes = new Collection({
      type: "base",
      name: "poll_votes",
      listRule: OWN,
      viewRule: OWN,
      createRule: `${LOGGED_IN} && @request.body.user = @request.auth.id`,
      updateRule: `${OWN} && ${KEEP_OWN_USER} && (@request.body.poll:isset = false || @request.body.poll = poll)`,
      deleteRule: OWN,
      fields: [
        { name: "poll", type: "relation", collectionId: polls.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "option", type: "number", onlyInt: true, min: 0 },
        CREATED,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_poll_votes_poll_user ON poll_votes (poll, user)"],
    });
    app.save(votes);

    // --- push subscriptions: one per browser, web app or Android app with notifications on ----
    // Only the account itself sees and manages them. pb_hooks/push.pb.js and reminders.pb.js send
    // to them; the push container (server/push) encrypts and delivers.
    // - endpoint: the browser maker's push address (only known push services are accepted), or
    //   "fcm:" and the Firebase token of the Android app
    // - p256dh, auth: the browser's keys, so only that browser can read the message (empty for Android)
    // - lang: language of the notification texts
    // - alle: also notify for the open chat "Alle" (off by default: it can be busy)
    // - events: a reminder 30 minutes before every programme item with a start time
    // - news: a notification for every new announcement
    const subs = new Collection({
      type: "base",
      name: "push_subscriptions",
      listRule: OWN,
      viewRule: OWN,
      createRule: `${LOGGED_IN} && @request.body.user = @request.auth.id`,
      updateRule: `${OWN} && ${KEEP_OWN_USER} && @request.body.endpoint:isset = false`,
      deleteRule: OWN,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "endpoint", type: "text", required: true, max: 1000 },
        { name: "p256dh", type: "text", max: 200 },
        { name: "auth", type: "text", max: 100 },
        { name: "lang", type: "select", values: ["de", "en"], maxSelect: 1 },
        { name: "alle", type: "bool" },
        CREATED,
        UPDATED,
        { name: "events", type: "bool" },
        { name: "news", type: "bool" },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_push_endpoint ON push_subscriptions (endpoint)"],
    });
    app.save(subs);

    // --- ophase: one record with the O-Phase's start date ------------------------------------
    // Set by an admin in the dashboard each semester (the Monday, e.g. "2027-04-12"). The week plan
    // only knows weekdays; this turns them into dates. Readable by everyone, so the app shows dates.
    const ophase = new Collection({
      type: "base",
      name: "ophase",
      listRule: "",
      viewRule: "",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        // The O-Phase's Monday as YYYY-MM-DD; empty = no reminders
        { name: "start", type: "text", max: 10, pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$" },
        UPDATED,
      ],
    });
    app.save(ophase);
    app.save(new Record(ophase));

    // --- live locations: tutors share where they are (campus tour, Stadtführung) ------------
    // One record per tutor with only the latest point, nothing is kept as a track. Sharing stops
    // by itself at `until` (at most 3 hours): expired records are hidden by the rules at once and
    // deleted by a job every minute (pb_hooks/live.pb.js); stopping in the app deletes the record.
    const live = new Collection({
      type: "base",
      name: "live_locations",
      listRule: `${LOGGED_IN} && until > @now`,
      viewRule: `${LOGGED_IN} && until > @now`,
      createRule: `${STAFF} && @request.body.user = @request.auth.id`,
      updateRule: `${STAFF} && ${OWN} && ${KEEP_OWN_USER}`,
      deleteRule: OWN,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        // Set by the server from the account, so Erstis see who it is
        { name: "name", type: "text", max: 100 },
        // What the group is doing, e.g. "Campus-Tour Gruppe A"
        { name: "label", type: "text", max: 60 },
        { name: "lat", type: "number", required: true, min: -90, max: 90 },
        { name: "lng", type: "number", required: true, min: -180, max: 180 },
        // Metres, as the phone reports it
        { name: "accuracy", type: "number", min: 0 },
        { name: "until", type: "date", required: true },
        UPDATED,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_live_user ON live_locations (user)"],
    });
    app.save(live);

    // --- settings ----------------------------------------------------------------------------
    // PocketBase is only reachable through the reverse proxy (Caddy, or nginx/Traefik with
    // docker-compose.proxy.yml), so the client IP comes from the X-Forwarded-For header the proxy
    // sets. The rightmost entry is the one the proxy added, which a client can't forge.
    const settings = app.settings();
    settings.rateLimits.enabled = true;
    settings.rateLimits.rules = RATE_LIMITS;
    settings.trustedProxy.headers = ["X-Forwarded-For"];
    settings.trustedProxy.useLeftmostIP = false;
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.rateLimits.enabled = false;
    settings.trustedProxy.headers = [];
    app.save(settings);

    // The users rules point at chats, so reset them first
    const users = app.findCollectionByNameOrId("users");
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    app.save(users);

    for (const name of [...COLLECTIONS].reverse()) app.delete(app.findCollectionByNameOrId(name));

    users.fields.removeByName("role");
    users.fields.removeByName("qrCode");
    users.createRule = "";
    users.updateRule = "id = @request.auth.id";
    users.deleteRule = "id = @request.auth.id";
    app.save(users);
  },
);
