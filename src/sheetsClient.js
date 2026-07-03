// sheetsClient.js
// Handles auth + appending rows to Google Sheets using a Service Account.

const { google } = require("googleapis");
const path = require("path");

const SPREADSHEET_ID = process.env.SPREADSHEET_ID;
const KEY_FILE = path.join(__dirname, "..", "credentials", "service-account.json");

let sheetsApi = null;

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

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: `${sheetName}!A:Z`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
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
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${sheetName}!A:Z`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [headerColumns] },
    });
  }
}

module.exports = { appendRow };
