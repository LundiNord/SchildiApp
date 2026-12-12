/// <reference path="../pb_data/types.d.ts" />

/** Helpers for pb_hooks/trust_chats.pb.js (not a hook file itself, loaded with require()). */

/** Adds an admin to every "Vertrauensperson" chat, or takes a former admin out of them. */
function syncAdmin(userId, isAdmin) {
  for (const chat of $app.findRecordsByFilter("chats", "kind = 'trust'", "", 0, 0)) {
    const members = (chat.get("members") || []).map((id) => String(id));
    const has = members.indexOf(userId) !== -1;
    // The Ersti who created the chat stays in it whatever happens
    if (isAdmin && !has) chat.set("members", members.concat([userId]));
    else if (!isAdmin && has && chat.getString("createdBy") !== userId) {
      chat.set("members", members.filter((id) => id !== userId));
    } else continue;
    $app.save(chat);
  }
}

module.exports = { syncAdmin };
