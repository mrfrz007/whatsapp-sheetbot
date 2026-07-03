// config.js
// Central place to define your keywords and where each one should log to.
// Add as many keywords as you like — each maps to a sheet "tab" (sheetName)
// inside the SAME Google Sheet (identified by SPREADSHEET_ID in .env).

module.exports = {
  // The group(s) the bot should listen in. Leave empty [] to listen to ALL chats
  // (including DMs) — useful for testing. Once confirmed, restrict to your group.
  allowedChatNames: ["Kolhuwa Dargah Khidmat Group"],

  // Every message from an allowed chat gets appended here (recognized command
  // or not) — a running activity log with who sent what, and from where.
  messageLog: {
    sheetName: "MessageLog",
    columns: [
      "Timestamp",
      "Message Sent At",
      "Group",
      "Sender Name",
      "Saved Contact Name",
      "Pushname",
      "Sender Number",
      "WhatsApp ID",
      "From Me",
      "Is Saved Contact",
      "Is Business Account",
      "Is Enterprise Account",
      "About / Status",
      "Profile Pic URL",
      "Device Type",
      "Message Type",
      "Has Media",
      "Is Forwarded",
      "Location",
      "Message",
    ],
  },

  // Fund tracker: "deposit-5000, name-sayed" adds funds, "spent-4000, reason-water leak"
  // logs an expense. Both write into the same tab, whose Summary box (Total Amount /
  // Total Used / Total Remaining) already has live SUM formulas.
  ledger: {
    sheetName: "Ledger",
    columns: ["Name", "Amount", "Date", "Used Amount", "Purpose / Remarks"],
    summaryRange: "H2:H4", // Total Amount, Total Used, Total Remaining, in that order
    // Only messages starting with this (case-insensitive) are treated as ledger
    // entries — e.g. "/kdExp deposit-5000, name-sayed". Prevents ordinary chat
    // messages that happen to contain "deposit-" from being logged by mistake.
    triggerPrefix: "/kdExp",
    // Phone numbers (matching contact.number, no "+", e.g. "9002301788401")
    // allowed to use /kdExp. Empty [] = everyone allowed. You (fromMe) can
    // always use it regardless of what's in this list.
    allowedSenders: [],
  },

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
