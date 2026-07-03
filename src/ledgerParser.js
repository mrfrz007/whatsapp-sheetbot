// ledgerParser.js
// Detects "key-value" style messages (no leading slash) used to log fund
// deposits and expenses. Pairs may be separated by commas, spaces, or both:
//   "deposit-5000, name-sayed"
//   "spent - 4000 , reason - water leak repairing"
//   "deposit - 5000 name - Sayed"
//
// Called with the text AFTER the /kdExp prefix has already been stripped, so
// every call is expected to resolve to either a valid entry or an error
// describing what to fix — never a silent null.

const KEYS = ["deposit", "name", "spent", "reason"];
const KEY_ALTERNATION = KEYS.join("|");
const PAIR_RE = new RegExp(
  `(${KEY_ALTERNATION})\\s*-\\s*(.*?)(?=[,\\s]+(?:${KEY_ALTERNATION})\\s*-|$)`,
  "gis"
);

const USAGE = [
  "To add funds: /kdExp deposit-5000, name-Sayed",
  "To log an expense: /kdExp spent-4000, reason-water leak repairing",
].join("\n");

function parsePairs(messageBody) {
  const pairs = {};
  for (const match of messageBody.matchAll(PAIR_RE)) {
    const key = match[1].toLowerCase();
    const value = match[2].trim().replace(/[,\s]+$/, "");
    if (key) pairs[key] = value;
  }
  return pairs;
}

function today() {
  return new Date().toISOString().split("T")[0]; // YYYY-MM-DD
}

function parseLedgerMessage(messageBody, senderName) {
  const pairs = parsePairs(messageBody);
  const hasDeposit = pairs.deposit !== undefined;
  const hasSpent = pairs.spent !== undefined;

  if (hasDeposit && hasSpent) {
    return {
      type: "error",
      message: `A message can only be one or the other, not both.\n\n${USAGE}`,
    };
  }

  if (hasDeposit) {
    const amount = parseFloat(pairs.deposit);
    if (isNaN(amount)) {
      return {
        type: "error",
        message: `"${pairs.deposit}" isn't a valid number for deposit.\n\n${USAGE}`,
      };
    }
    return {
      type: "deposit",
      amount,
      name: pairs.name || senderName,
      row: [pairs.name || senderName, amount, today(), "", ""],
    };
  }

  if (hasSpent) {
    const spent = parseFloat(pairs.spent);
    if (isNaN(spent)) {
      return {
        type: "error",
        message: `"${pairs.spent}" isn't a valid number for spent.\n\n${USAGE}`,
      };
    }
    return {
      type: "spent",
      spent,
      reason: pairs.reason || "",
      row: [senderName, "", today(), spent, pairs.reason || ""],
    };
  }

  return {
    type: "error",
    message: `Didn't recognize that format.\n\n${USAGE}`,
  };
}

module.exports = { parseLedgerMessage };
