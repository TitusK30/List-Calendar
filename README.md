# Ours

A shared calendar, dinner plan and lists for two. It opens from a link, lives on the iPhone Home Screen, and links two phones with a six character join code. There are no accounts.

## Put it on a phone

1. Open https://titusk30.github.io/List-Calendar/ in Safari.
2. Tap Share, then Add to Home Screen.
3. Open the new app. One person taps **Start ours** and gets a code. The other taps **I have a code**.

Set it up inside the Home Screen app, not in Safari, because the two keep separate storage.

## How it works

- Plain HTML, CSS and JavaScript with no build step. GitHub Pages serves the `main` branch as is.
- Everything is saved on the phone first, so it works offline. Changes sync when the app opens, and every few seconds while it is open.
- `worker/` is the sync service: a Cloudflare Worker with a D1 database bound as `DB`, set up from `schema.sql`. Its address goes in `js/config.js`. It runs on the schedule `*/5 * * * *`, shares `js/dates.js` with the app, and needs a secret named `VAPID_KEY`, a P-256 key as JWK. The matching public key is `PUSH_KEY` in `js/config.js`.
- Each field of each item keeps the time it was changed, and the newest change wins.

## Where things live

- **Calendar:** day, week and month views, plus a month with dots (`js/calendar.js`). Plans, countdowns, photos. `js/parse.js` reads days and times out of a plan's title.
- **Style:** each phone picks its own colors, background, buttons, lettering and shapes (`js/looks.js`, `js/papers.js`, `js/style.js`). Text colors are worked out so every mix stays readable.
- **Weather:** high, low and a picture for each day, from Open-Meteo, for a rounded location kept on the phone (`js/weather.js`). Off until asked for.
- **To do:** things to do by day, with a time, a person, a category or a repeat (`js/todos.js`). They also show on their day in the calendar. A to-do can hold steps, and dragging it under another heading changes its day.
- **Categories:** shared names and colors for plans and to-dos (`js/cats.js`).
- **Notifications:** a switch for each kind (`js/notify.js`). The service sends them itself (`worker/push.js`): right away for what the other person adds, and from a check every five minutes for reminders.
- **Backup:** one file with everything on the phone, its photos and its link to the other phone, and the way back (`js/backup.js`). Whoever has the file can open the shared space.
- **Dinners:** the next two weeks, one record per night (`js/dinners.js`).
- **Lists:** the buy list and any extra lists (`js/lists.js`). The buy list is one plain list until an item is given a store. Then it is split by store. Items can be marked urgent. Items can have an amount, a note and photos (remembered by name for next time), and each list has its own picture and color. Swipe right to check off, swipe left to delete, hold to move. Shop opens a full-screen shopping view. The small food pictures come from words in `js/pics.js`.
- **Search:** one box for plans, to-dos, list items, dinners, love notes, date ideas and photos (`js/search.js`). It forgives one wrong letter and understands a day such as "Dec 25".
- **The faces in the corner:** love notes, date night jar, memories, colors, linking (`js/us.js`).

Record ids start with a letter for their kind: `e` plan, `i` buy list item, `t` item on another list, `g` list, `s` store, `d` dinner, `u` what we know about an item by name, `l` love note, `j` date idea, `c` category, `k` to-do, `m` person, `p` shared setting, `b` photo. Photos live in their own table, not in the synced records.

## Releasing

Raise `VERSION` in `sw.js` with every change, so phones fetch the new files. They show up the next time the app is opened.

The service is published as one file: `esbuild worker/worker.js --bundle --format=esm`, uploaded to the Worker `ours` with its `DB` binding, keeping the `VAPID_KEY` secret. Publish it before the app when both change.
