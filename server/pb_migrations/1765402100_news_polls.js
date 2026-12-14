/// <reference path="../pb_data/types.d.ts" />

/**
 * Polls in the news: a poll belongs either to a chat (as before) or to an announcement.
 * - News polls are visible to everyone, like the news itself; voting needs an account.
 * - Only tutors and admins start them (create rule unchanged); deleting the announcement deletes
 *   its poll and votes.
 * pb_hooks/polls.pb.js checks that a poll has exactly one of the two and who may vote.
 */

const LOGGED_IN = '@request.auth.id != ""';
const MESSAGE_VISIBLE = 'chat.kind = "broadcast" || chat.kind = "open" || chat.members.id ?= @request.auth.id';
const OLD_VISIBLE = `${LOGGED_IN} && (${MESSAGE_VISIBLE})`;
const NEW_VISIBLE = `announcement != "" || (${OLD_VISIBLE})`;

migrate(
  (app) => {
    const announcements = app.findCollectionByNameOrId("announcements");
    const polls = app.findCollectionByNameOrId("polls");
    polls.fields.add(
      new RelationField({ name: "announcement", collectionId: announcements.id, maxSelect: 1, cascadeDelete: true }),
    );
    polls.fields.getByName("chat").required = false;
    polls.listRule = NEW_VISIBLE;
    polls.viewRule = NEW_VISIBLE;
    app.save(polls);
  },
  (app) => {
    app.db().newQuery("DELETE FROM polls WHERE announcement != ''").execute();
    const polls = app.findCollectionByNameOrId("polls");
    polls.fields.removeByName("announcement");
    polls.fields.getByName("chat").required = true;
    polls.listRule = OLD_VISIBLE;
    polls.viewRule = OLD_VISIBLE;
    app.save(polls);
  },
);
