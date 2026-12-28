# FixLoop

A small PWA for reporting something that is broken: take or pick a photo, say what is broken, where it is and how urgent it is, then hand the photo and the notes to the people who fix it.

**The app does not assess anything.** There is no diagnosis on the device. The assessment is done by the people you send the report to, from the photo and the notes. The app says this on its first screen and again at the end of every report.

## What is real

- Camera capture through `<input type="file" accept="image/*" capture="environment">`, with a plain gallery picker next to it for phones or browsers that will not open the camera.
- Photos are shrunk on the device before they are kept: longest edge 1600 px, JPEG quality 0.82, drawn through a canvas so a 12 MP photo does not sit in memory at full size.
- The three fields the brief asks for: what is broken, where it is, how urgent (Can wait / Normal / Urgent).
- A handoff step that prepares `fixloop-photo.jpg` and `fixloop-report.txt` and passes them to the phone's own share sheet through the Web Share API. Where a browser cannot share files, it saves both files instead and says so.
- A copy button for the report text, for pasting into a chat.
- The report text opens with `#fix` on its own first line, on purpose: it tags the message as a repair report for whoever receives it. The text file and the copied text both carry it.
- A case number, generated on the device, and a status that goes from queued to sent to report ready. The case, its status and any returned report text are kept in `localStorage` until the clear button is pressed, so a reload no longer loses the report. The photo is not kept anywhere.
- An upload path that posts the photo and the three fields to a receiving endpoint. It is wired and tested but dormant, because no endpoint is configured. With no endpoint the app falls back to the share-sheet handoff and says so.
- A distinct state for each failure: no signal, upload refused (4xx), endpoint down (5xx or unreachable), and a reply the app cannot read. Each one says which happened instead of a generic error, and the ones that can be retried offer a try-again button.
- An app shell service worker, so once the page has opened it opens again with no signal. It is cache-first, so bump the `CACHE` constant in `sw.js` with every change, or phones that already opened the app keep the old version.
- No account, no sign-in, no backend, no database, no analytics, no third-party requests of any kind.

## What is a stub, or simply not here

- **Nothing is uploaded today.** The upload path exists and is tested against a mock receiver, but no endpoint is configured, so in the live app the last step still hands the files to the share sheet or saves them and the person sends them. The wording in the app says exactly that and does not pretend otherwise.
- **The photo and the fields are not stored between visits.** Only the case number, its status and a returned report survive a reload. Reload before sending and the photo and the fields are gone.
- **The report is text plus a photo.** There is no case number, no queue, no status, no reply channel inside the app.
- **Location is not captured.** "Where it is" is a typed field. The canvas re-encode also strips the photo's EXIF, so no GPS from the camera survives; that is good for privacy and means the place has to be described in words.
- **No tests.** There is no test harness in this repository.

## The receiving end

The endpoint lives in exactly one place, `config.js`:

```js
window.FIXLOOP_CONFIG = { endpoint: '' };
```

It is empty on purpose: there is no receiver yet, so the app does not upload anything and hands the files to the share sheet instead. Setting that string is the only change needed to switch the upload path on.

What the app sends, when an endpoint is set: a `POST` with `multipart/form-data`, fields `case`, `what`, `where`, `urgency`, `sent_at`, and `photo` (a JPEG, 1600 px long edge). What it expects back: JSON. A `case` string becomes the reference shown to him, and a `report` string fills the report screen and moves the status to report ready. Any 2xx without a `report` leaves it at sent; 4xx shows upload refused, 5xx shows endpoint down.

The receiver has to allow this origin with CORS (`Access-Control-Allow-Origin`), or the browser will refuse the request and the app will report that it could not reach the receiving end.

## Hosting

Served as a static site from this repository through GitHub Pages, so the whole thing is public: the source, the icons, this readme. There is nothing else in it. The only requirement for running it elsewhere is HTTPS, because the service worker and the camera both need a secure origin.

Because it is public, the repository must stay a plain static shell: no keys, no sample photos, no analytics, no third-party scripts, nothing that phones home. That is what it contains today.

## Running it locally

Any static server works. The service worker needs `http://localhost` or HTTPS, not `file://`:

```
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

## Files

- `index.html` – the page
- `styles.css` – the styles
- `config.js` – the one place the receiving endpoint is set
- `app.js` – photo handling, the fields, the report, the case and status, the upload path and the handoff
- `sw.js` – offline app shell
- `manifest.webmanifest` – installable name, colours and icons
- `icon.svg`, `icon-192.png`, `icon-512.png` – the icon
