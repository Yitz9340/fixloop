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
- An app shell service worker, so once the page has opened it opens again with no signal. It is cache-first, so bump the `CACHE` constant in `sw.js` with every change, or phones that already opened the app keep the old version.
- No account, no sign-in, no backend, no database, no analytics, no third-party requests of any kind.

## What is a stub, or simply not here

- **Nothing is uploaded.** There is no server, so the app cannot send anything by itself. The last step hands the files to the share sheet or saves them; the person sends them. The wording in the app says exactly that and does not pretend otherwise.
- **Nothing is stored between visits.** Reload the page and the photo and the fields are gone. Deliberate: no storage means nothing left behind on the phone.
- **The report is text plus a photo.** There is no case number, no queue, no status, no reply channel inside the app.
- **Location is not captured.** "Where it is" is a typed field. The canvas re-encode also strips the photo's EXIF, so no GPS from the camera survives; that is good for privacy and means the place has to be described in words.
- **No tests.** There is no test harness in this repository.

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
- `app.js` – photo handling, the fields, the report and the handoff
- `sw.js` – offline app shell
- `manifest.webmanifest` – installable name, colours and icons
- `icon.svg`, `icon-192.png`, `icon-512.png` – the icon
