/**
 * =========================================================
 *  Baby Zach's Christening — Photo Booth backend
 *  Google Apps Script (free, runs under Mommy's Google account)
 *
 *  What it does:
 *   - Receives photos from guests and saves them to the Drive folder
 *   - Counts shots per phone (server-side limit)
 *   - Gives the Mommy dashboard the list of photos
 *   - Logs everything to a Google Sheet (who took it, when)
 *
 *  See SETUP.md for step-by-step instructions.
 * =========================================================
 */

const SETTINGS = {
  FOLDER_ID: '1AMpXBi70_9wSvXjjnSqTXTL2i2-VCCcF',   // Google Drive folder ID (it's in the folder's URL)
  ADMIN_KEY: 'change-this-to-your-own-secret', // password for the Mommy page (the real key is NOT stored in git)
  MAX_SHOTS: 10,                             // must match config.js
  TIMEZONE: 'Asia/Manila',
  MAX_IMAGE_BYTES: 10 * 1024 * 1024
};

const HEADERS = ['photoId', 'uploadedAt', 'deviceId', 'role', 'name', 'fileId', 'fileName', 'takenAt', 'shotNo'];
const COL = { photoId: 1, uploadedAt: 2, deviceId: 3, role: 4, name: 5, fileId: 6, fileName: 7, takenAt: 8, shotNo: 9 };
const ID_RE = /^[\w-]{6,64}$/;

/* ---------------------------------------------------------
 * RUN THIS ONCE (Run ▶ setup) before deploying.
 * It asks for permission, creates the log sheet, and
 * shares the folder as "Anyone with the link → Viewer".
 * --------------------------------------------------------- */
function setup() {
  const folder = DriveApp.getFolderById(SETTINGS.FOLDER_ID);
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    Logger.log('WARNING: Could not share the folder automatically. Share it manually: Share → General access → Anyone with the link → Viewer. (' + e + ')');
  }
  const sheet = getSheet_();
  Logger.log('All set!');
  Logger.log('Folder: ' + folder.getName() + ' → ' + folder.getUrl());
  Logger.log('Log sheet: ' + sheet.getParent().getUrl());
}

/* ---------------------------- HTTP ---------------------------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'status') return json_(status_(p));
    if (p.action === 'list') return json_(list_(p));
    return json_({ ok: true, service: 'christening-photo-booth', max: SETTINGS.MAX_SHOTS });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server', message: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '';
    let body;
    try { body = JSON.parse(raw); } catch (x) { return json_({ ok: false, error: 'bad_request', message: 'invalid json' }); }
    if (body && body.action === 'upload') return json_(upload_(body));
    return json_({ ok: false, error: 'bad_request' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server', message: String(err) });
  }
}

/* --------------------------- actions --------------------------- */
function status_(p) {
  const deviceId = String(p.deviceId || '');
  if (!ID_RE.test(deviceId)) return { ok: false, error: 'bad_request' };
  const sheet = getSheet_();
  return { ok: true, used: countRows_(sheet, COL.deviceId, deviceId), max: SETTINGS.MAX_SHOTS };
}

function upload_(b) {
  const max = SETTINGS.MAX_SHOTS;
  const photoId = String(b.id || '');
  const deviceId = String(b.deviceId || '');
  const role = cleanText_(b.role, 20);
  const name = cleanText_(b.name, 30);
  if (!ID_RE.test(photoId) || !ID_RE.test(deviceId) || !name || typeof b.image !== 'string') {
    return { ok: false, error: 'bad_request', message: 'missing fields' };
  }

  const sheet = getSheet_();

  // 1) Quick check (no lock): was this photo already uploaded? (a retry of the same photo)
  let existing = findRow_(sheet, COL.photoId, photoId);
  let used = countRows_(sheet, COL.deviceId, deviceId);
  if (existing) {
    return { ok: true, duplicate: true, fileId: String(sheet.getRange(existing, COL.fileId).getValue()), used: used, max: max };
  }
  if (used >= max) return { ok: false, error: 'limit', used: used, max: max };

  // 2) Decode and validate the image
  let bytes;
  try {
    bytes = Utilities.base64Decode(b.image.replace(/^data:image\/[\w.+-]+;base64,/, ''));
  } catch (x) {
    return { ok: false, error: 'bad_request', message: 'invalid image data' };
  }
  const isJpeg = bytes.length > 3 && (bytes[0] & 0xff) === 0xff && (bytes[1] & 0xff) === 0xd8;
  if (!isJpeg || bytes.length < 1000 || bytes.length > SETTINGS.MAX_IMAGE_BYTES) {
    return { ok: false, error: 'bad_request', message: 'not a valid jpeg' };
  }

  // 3) Save to Drive (slow, so it's outside the lock and many guests can upload at once)
  const now = new Date();
  const shotNo = clampInt_(b.shotNo, 1, max, used + 1);
  const who = formatWho_(role, name);
  const fileName = Utilities.formatDate(now, SETTINGS.TIMEZONE, 'yyyy-MM-dd_HH-mm-ss') + '_' + safeFile_(who) + '_' + shotNo + '.jpg';
  const folder = DriveApp.getFolderById(SETTINGS.FOLDER_ID);
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', fileName));
  try { file.setDescription('Taken by ' + who); } catch (x) { /* not critical */ }
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (x) { /* inherited from the folder anyway */ }

  // 4) Record it in the sheet (locked, so there are no duplicates and the limit holds)
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    trash_(file);
    return { ok: false, error: 'busy' }; // the phone will retry
  }
  try {
    existing = findRow_(sheet, COL.photoId, photoId);
    if (existing) {
      trash_(file);
      return { ok: true, duplicate: true, fileId: String(sheet.getRange(existing, COL.fileId).getValue()), used: countRows_(sheet, COL.deviceId, deviceId), max: max };
    }
    used = countRows_(sheet, COL.deviceId, deviceId);
    if (used >= max) {
      trash_(file);
      return { ok: false, error: 'limit', used: used, max: max };
    }
    sheet.appendRow([photoId, now.getTime(), deviceId, role, name, file.getId(), fileName, Number(b.takenAt) || '', shotNo]);
    SpreadsheetApp.flush();
    used += 1;
  } finally {
    lock.releaseLock();
  }
  return { ok: true, fileId: file.getId(), used: used, max: max };
}

function list_(p) {
  if (String(p.key || '') !== SETTINGS.ADMIN_KEY) return { ok: false, error: 'unauthorized' };
  const sheet = getSheet_();
  const total = Math.max(0, sheet.getLastRow() - 1);
  const after = clampInt_(p.after, 0, total, 0);
  const n = Math.min(300, total - after);
  let items = [];
  if (n > 0) {
    const values = sheet.getRange(after + 2, 1, n, HEADERS.length).getValues();
    items = values
      .map(function (r, i) {
        return {
          row: after + i + 1,
          id: String(r[COL.photoId - 1]),
          ts: Number(r[COL.uploadedAt - 1]) || 0,
          role: String(r[COL.role - 1] || ''),
          name: String(r[COL.name - 1] || ''),
          fileId: String(r[COL.fileId - 1] || ''),
          shotNo: Number(r[COL.shotNo - 1]) || null
        };
      })
      .filter(function (it) { return it.id && it.fileId; });
  }
  return { ok: true, items: items, cursor: after + n, total: total, hasMore: after + n < total, max: SETTINGS.MAX_SHOTS };
}

/* --------------------------- helpers --------------------------- */
function getSheet_() {
  const props = PropertiesService.getScriptProperties();
  let ss = openSheet_(props.getProperty('SHEET_ID'));
  if (!ss) {
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      ss = openSheet_(props.getProperty('SHEET_ID'));
      if (!ss) {
        // NOTE: deliberately NOT placed in the shared photo folder, so guests can't see it
        ss = SpreadsheetApp.create('Zach Christening – Photo Log');
        const sh = ss.getSheets()[0];
        sh.setName('Photos');
        sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
        sh.getRangeList(['A:A', 'C:G']).setNumberFormat('@'); // plain text, so nothing gets auto-formatted
        sh.setFrozenRows(1);
        props.setProperty('SHEET_ID', ss.getId());
      }
    } finally {
      lock.releaseLock();
    }
  }
  return ss.getSheetByName('Photos') || ss.getSheets()[0];
}

function openSheet_(id) {
  if (!id) return null;
  try { return SpreadsheetApp.openById(id); } catch (e) { return null; }
}

function findRow_(sheet, col, value) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, col, last - 1, 1).createTextFinder(value).matchEntireCell(true).matchCase(true).findNext();
  return hit ? hit.getRow() : 0;
}

function countRows_(sheet, col, value) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  return sheet.getRange(2, col, last - 1, 1).createTextFinder(value).matchEntireCell(true).matchCase(true).findAll().length;
}

function cleanText_(s, max) {
  return String(s || '')
    .replace(/[\u0000-\u001F\u007F<>{}\[\]"`\\|]/g, '')
    .replace(/^[=+\-@\s]+/, '')          // prevents formula injection in Google Sheets
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function formatWho_(role, name) {
  if (!role) return name;
  if (role === 'Friend') return name + ' (Friend)';
  return role + ' ' + name;
}

function safeFile_(s) {
  const out = String(s || '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40);
  return out || 'Guest';
}

function clampInt_(v, lo, hi, dflt) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return dflt;
  return Math.max(lo, Math.min(hi, n));
}

function trash_(file) {
  try { file.setTrashed(true); } catch (e) { /* ignore */ }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* =========================================================
   TESTING ONLY: delete every photo and start fresh.
   Pick "resetAllPhotos" at the top of the editor → Run.
   Photos go to Drive's Trash (you can still restore them for 30 days),
   and the Photo Log sheet is emptied so every phone gets 10 shots again.
   Don't run this during the event!
   ========================================================= */
function resetAllPhotos() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = getSheet_();
    const last = sheet.getLastRow();
    let trashed = 0;
    if (last >= 2) {
      const ids = sheet.getRange(2, COL.fileId, last - 1, 1).getValues();
      ids.forEach(function (r) {
        const id = String(r[0] || '');
        if (!id) return;
        try { DriveApp.getFileById(id).setTrashed(true); trashed++; } catch (e) { /* already gone */ }
      });
      sheet.getRange(2, 1, last - 1, HEADERS.length).clearContent();
    }
    Logger.log('Done! Moved ' + trashed + ' photo(s) to Trash and cleared the Photo Log.');
  } finally {
    lock.releaseLock();
  }
}
