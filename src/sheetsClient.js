// sheetsClient.js
// Handles auth + appending rows to Google Sheets using a Service Account.

const { google } = require("googleapis");
const path = require("path");

const SPREADSHEET_ID = process.env.SPREADSHEET_ID;
const KEY_FILE = path.join(__dirname, "..", "credentials", "service-account.json");

let sheetsApi = null;

// 1-indexed column count -> spreadsheet column letter (5 -> "E").
function columnLetter(n) {
  let letter = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

async function getSheetsClient() {
  if (sheetsApi) return sheetsApi;

  const auth = new google.auth.GoogleAuth({
    keyFile: KEY_FILE,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const client = await auth.getClient();
  sheetsApi = google.sheets({ version: "v4", auth: client });
  return sheetsApi;
}

/**
 * Appends a single row to the given sheet tab.
 * Creates the header row automatically if the tab is empty.
 */
async function appendRow(sheetName, rowValues, headerColumns) {
  const sheets = await getSheetsClient();

  // Ensure the tab exists; if not, create it with a header row.
  await ensureSheetExists(sheets, sheetName, headerColumns);

  // Scope the range to exactly this table's columns. A blanket "A:Z" range
  // lets Sheets' table auto-detection latch onto unrelated data elsewhere on
  // the tab (e.g. a Summary box in columns G:H) and append there instead.
  const lastColumn = columnLetter(headerColumns.length);

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: `${sheetName}!A:${lastColumn}`,
    // RAW: keeps real JS numbers as numbers (so SUM formulas still work) but
    // stops Sheets from auto-converting date-like/formula-like strings.
    valueInputOption: "RAW",
    // OVERWRITE: writes into the next blank row after the table without
    // inserting a physical row — INSERT_ROWS shifts every row below down
    // (including a Summary box elsewhere on the tab) and makes the new row
    // inherit the formatting of the row above it (e.g. a bold header).
    insertDataOption: "OVERWRITE",
    requestBody: {
      values: [rowValues],
    },
  });
}

async function ensureSheetExists(sheets, sheetName, headerColumns) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const exists = meta.data.sheets.some(
    (s) => s.properties.title === sheetName
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{ addSheet: { properties: { title: sheetName } } }],
      },
    });
    // Write header row
    const lastColumn = columnLetter(headerColumns.length);
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${sheetName}!A:${lastColumn}`,
      valueInputOption: "RAW",
      insertDataOption: "OVERWRITE",
      requestBody: { values: [headerColumns] },
    });
  }
}

/**
 * Reads back a vertical range of cells (e.g. the Total Amount / Total Used /
 * Total Remaining summary formulas) as plain numbers.
 */
async function readSummary(sheetName, range) {
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${sheetName}!${range}`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  return (res.data.values || []).map((row) => Number(row[0]) || 0);
}

/**
 * Reads back every populated row in a range (e.g. all logged Ledger entries),
 * as raw cell values — one array per row.
 */
async function getRows(sheetName, range) {
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${sheetName}!${range}`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  return res.data.values || [];
}

module.exports = { appendRow, readSummary, getRows };
