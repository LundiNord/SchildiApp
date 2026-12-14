/// <reference path="../pb_data/types.d.ts" />

/**
 * News in two languages: `text` stays the German (required) text, `textEn` is an optional English
 * version. The app shows `textEn` to people using it in English, and the German text otherwise;
 * the news push picks the text by the device's language the same way.
 */
migrate(
  (app) => {
    const announcements = app.findCollectionByNameOrId("announcements");
    announcements.fields.add(new TextField({ name: "textEn", max: 4000 }));
    app.save(announcements);
  },
  (app) => {
    const announcements = app.findCollectionByNameOrId("announcements");
    announcements.fields.removeByName("textEn");
    app.save(announcements);
  },
);
