// commandParser.js
// Detects "/keyword rest of text" and returns the matched command + row data.

const config = require("./config");

function parseMessage(messageBody, senderName) {
  const trimmed = messageBody.trim();

  if (!trimmed.startsWith("/")) return null;

  const spaceIndex = trimmed.indexOf(" ");
  const keyword =
    spaceIndex === -1
      ? trimmed.slice(1)
      : trimmed.slice(1, spaceIndex);
  const rest = spaceIndex === -1 ? "" : trimmed.slice(spaceIndex + 1);

  const command = config.commands[keyword.toLowerCase()];
  if (!command) return null; // unknown keyword, ignore silently

  const timestamp = new Date().toISOString();

  let rowValues;
  if (command.parse) {
    const parsed = command.parse(rest);
    rowValues = command.columns.map((col) => {
      if (col === "timestamp") return timestamp;
      if (col === "sender") return senderName;
      return parsed[col] ?? "";
    });
  } else {
    // default: timestamp, sender, text
    rowValues = command.columns.map((col) => {
      if (col === "timestamp") return timestamp;
      if (col === "sender") return senderName;
      if (col === "text") return rest;
      return "";
    });
  }

  return {
    keyword,
    sheetName: command.sheetName,
    columns: command.columns,
    rowValues,
  };
}

module.exports = { parseMessage };
