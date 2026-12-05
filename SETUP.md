# Baby Zach's Christening · Photo Booth Setup

Files:

| File | What it's for |
|---|---|
| `index.html` | The guest page (the QR code points here) |
| `mommy.html` | Mommy's live album: real-time photos, Drive button, slideshow |
| `qr.html` | Printable QR cards for the tables |
| `assets/config.js` | **Settings** (names, date, links) |
| `apps-script/Code.gs` | Backend that saves photos to Google Drive |

> While `APPS_SCRIPT_URL` in config.js is blank, the site runs in **DEMO MODE**.
> Everything works, but photos are only saved in that browser. It's just for previewing.

---

## STEP 1: Create a Google Drive folder (using Mommy's Google account)

1. In Google Drive → **New → Folder** → e.g. `Zach's Christening – Photos`
2. Open the folder and copy the **Folder ID** from the URL:
   `https://drive.google.com/drive/folders/`**`1AbCdEfGhIjKlMnOp`** ← this is the ID
3. Also copy the whole link. This is your `DRIVE_FOLDER_URL`.

## STEP 2: Set up Google Apps Script

1. Go to <https://script.google.com> → **New project**
2. Delete everything in `Code.gs` and paste in the full contents of `apps-script/Code.gs`
3. At the top, change:
   - `FOLDER_ID` → the ID from Step 1
   - `ADMIN_KEY` → make up your own password (e.g. `zach-baptism-2026-xyz`)
4. **Project Settings** (gear icon) → Time zone → `(GMT+08:00) Manila`
5. At the top, choose the **`setup`** function → **Run**
   - It asks for permission → **Review permissions** → pick Mommy's account
   - If you see "Google hasn't verified this app" → **Advanced → Go to (project name)** → **Allow**.
     This is normal because it's your own script.
   - The log should show `All set!`
6. **Deploy → New deployment** → **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** *(not "Anyone with Google account")*
   - **Deploy** → copy the **Web app URL** (ends with `/exec`)

> **Whenever you change Code.gs again**, you must update the deployment:
> Deploy → Manage deployments → Edit → Version: **New version** → Deploy.
> Otherwise the old code keeps running. *(This is the most common mistake!)*

## STEP 3: Edit `assets/config.js`

```js
EVENT_DATE: "December 20, 2026",
EVENT_PLACE: "St. Joseph Parish",
APPS_SCRIPT_URL: "https://script.google.com/macros/s/XXXX/exec",
DRIVE_FOLDER_URL: "https://drive.google.com/drive/folders/XXXX",
```

## STEP 4: Host the website (free)

The camera needs **HTTPS**. The easiest option is **Netlify Drop**:

1. Go to <https://app.netlify.com/drop>
2. Drag in the whole `zach-christening` folder
3. You'll get a link like `https://zach-baptism.netlify.app`
   *(You can rename it in Site settings)*

Alternatives: GitHub Pages, Vercel, or Cloudflare Pages.

## STEP 5: QR code and Mommy page

- **QR cards:** open `https://your-site/qr.html` → **Print**
- **Mommy page:** `https://your-site/mommy.html?key=YOUR_ADMIN_KEY`
  - You only need `?key=` once. The browser remembers it and removes it from the address bar.
  - **Slideshow** button: for a TV or projector at the reception. New photos appear on their own.
  - Don't share the Mommy link with guests.

## STEP 6: TEST BEFORE THE EVENT

1. Scan the QR with an **iPhone** and an **Android**. Take 2–3 photos.
2. Check that they show up in the Drive folder and on the Mommy page.
3. Refresh the phone and check that the shot count did not reset.
4. In the Google Sheet *"Zach Christening – Photo Log"* (in Mommy's My Drive), **delete the test rows**,
   and delete the test photos in Drive, so everything is clean for the event.
   *(Deleting rows is only for testing. During the event itself, leave the sheet alone.)*

---

## Problems already handled

| Situation | What happens |
|---|---|
| Page refreshed or closed | Shot count never resets (saved on the phone + server) |
| Refreshed while uploading | The photo is queued on the phone and the upload resumes when reopened |
| Weak or no signal at the venue | Photos are queued and retried automatically until they upload |
| Duplicate upload (retry) | No duplicates in Drive, since every photo has a unique ID |
| Opened in 2 tabs | Only one tab uploads; never more than 10 (the server enforces it) |
| Double-tap on the shutter | No double photo |
| Blurry shot | **Retake** button; retakes don't use up a shot |
| Camera permission denied | Instructions + "Use my phone's camera app" fallback |
| Opened in Messenger/FB/IG in-app browser | Tip to open in Safari/Chrome + fallback camera |
| Switched apps and came back | The camera restarts automatically |
| Pressed Back from Drive | No second redirect (it only happens once) |
| 10 shots done but still uploading | No redirect until every upload is finished |
| New upload has no Drive thumbnail yet | The Mommy page keeps retrying the image |
| Name containing HTML or `=` (formula) | Cleaned so it can't break the page or the Sheet |
| Many guests at once | Drive saves run in parallel; only the quick log write is locked |

### Limitations to know about
- If a guest uses **Incognito** or clears their browser data, they get a fresh 10 shots.
  This can't be blocked 100% without a login, but it's rare at a christening.
- The Drive folder is "Anyone with the link → Viewer" because guests are redirected there.
  Anyone with the link can see the photos (but can't edit or delete them).
- **Don't delete rows** in the Photo Log sheet during the event. If needed, delete the photo in Drive instead.
- A free Google account easily handles a typical christening (dozens of guests, hundreds of photos).
