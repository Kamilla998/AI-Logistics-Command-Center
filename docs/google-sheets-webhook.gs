// Google Sheets receiver for the AI employees. Paste into Extensions > Apps Script.
// Set TOKEN to any long random text, and put the same text in the GitHub secret SHEETS_TOKEN.
const TOKEN = "CHANGE-ME-TO-A-LONG-RANDOM-TEXT";
const SHEET = "AI employees";

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.token !== TOKEN) return out({ ok: false, error: "bad token" });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
    if (sh.getLastRow() === 0) sh.appendRow(["Date", "Agent", "Tasks completed", "Status"]);
    const rows = (data.rows || []).slice(0, 50).map(r => r.slice(0, 4).map(v => String(v).slice(0, 500)));
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 4).setValues(rows);
    return out({ ok: true, added: rows.length });
  } catch (err) {
    return out({ ok: false, error: "error" });
  }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
