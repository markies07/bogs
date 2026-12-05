/* =========================================================
   SETTINGS: this is the only file you need to edit.
   ========================================================= */
window.APP_CONFIG = {
  BABY_NAME: "Zach Iverson",
  EVENT_TITLE: "Holy Baptism",
  EVENT_DATE: "",            // e.g. "December 20, 2026"  (blank = hidden)
  EVENT_PLACE: "",           // e.g. "St. Joseph Parish, Quezon City"

  MAX_SHOTS: 10,             // must match MAX_SHOTS in Code.gs

  // Google Apps Script web app URL (ends with /exec).
  // While blank, the site runs in DEMO MODE (saved in the browser only).
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbw-zVn224kuKPku66KtCGpwHcwbBirCYQVjf5GUOd1wco-5rNUKkSpsyY74PpqXO0SC/exec",

  // Google Drive folder link (shared as "Anyone with the link → Viewer").
  DRIVE_FOLDER_URL: "https://drive.google.com/drive/folders/1AMpXBi70_9wSvXjjnSqTXTL2i2-VCCcF",

  REDIRECT_SECONDS: 6,       // seconds before redirecting to Drive after the last shot
  POLL_MS: 4000              // how often the Mommy page checks for new photos
};
