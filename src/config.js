// config.js
// Central place to define your keywords and where each one should log to.
// Add as many keywords as you like — each maps to a sheet "tab" (sheetName)
// inside the SAME Google Sheet (identified by SPREADSHEET_ID in .env).

module.exports = {
  // The group(s) the bot should listen in. Leave empty [] to listen to ALL chats
  // (including DMs) — useful for testing. Once confirmed, restrict to your group.
  allowedChatNames: [], // e.g. ["Family Group", "Work Squad"]

  // keyword => sheet tab name + column mapping
  commands: {
    todo: {
      sheetName: "Todos",
      columns: ["timestamp", "sender", "text"],
    },
    expense: {
      sheetName: "Expenses",
      columns: ["timestamp", "sender", "amount", "note"],
      // custom parser since expense has structured fields: "/expense 500 lunch with team"
      parse: (rawText) => {
        const parts = rawText.trim().split(" ");
        const amount = parts[0];
        const note = parts.slice(1).join(" ");
        return { amount, note };
      },
    },
    note: {
      sheetName: "Notes",
      columns: ["timestamp", "sender", "text"],
    },
  },
};
