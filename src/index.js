// index.js
require("dotenv").config();

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const { parseMessage } = require("./commandParser");
const { parseLedgerMessage } = require("./ledgerParser");
const { appendRow, readSummary, getRows } = require("./sheetsClient");
const config = require("./config");

function formatMoney(n) {
  return `₹${Number(n).toLocaleString("en-IN")}`;
}

function formatSummary([totalAmount, totalUsed, totalRemaining]) {
  return (
    `📊 *Fund Summary*\n` +
    `💰 Total Amount: ${formatMoney(totalAmount)}\n` +
    `💸 Total Used: ${formatMoney(totalUsed)}\n` +
    `🟢 Remaining: ${formatMoney(totalRemaining)}`
  );
}

// Ledger row shape: [Name, Amount, Date, Used Amount, Purpose / Remarks]
function formatLedgerEntry([name, amount, date, used, purpose]) {
  if (amount) return `➕ ${name || "Someone"} deposited ${formatMoney(amount)} (${date})`;
  if (used) return `➖ Spent ${formatMoney(used)}${purpose ? ` - ${purpose}` : ""} (${date})`;
  return null;
}

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: "./session" }),
  puppeteer: {
    headless: true,
    executablePath: "/home/ec2-user/.cache/puppeteer/chrome/linux-146.0.7680.31/chrome-linux64/chrome",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  },
  // Always fetch the live WhatsApp Web build instead of reusing a locally
  // cached one — a stale cache falling out of sync with what WhatsApp
  // actually serves is what causes repeated page reloads and the
  // "already exists" page-binding crash.
  webVersionCache: { type: "none" },
});

client.on("qr", (qr) => {
  console.log("\nScan this QR code with WhatsApp (Linked Devices):\n");
  qrcode.generate(qr, { small: true });
});

client.on("ready", () => {
  console.log("✅ WhatsApp bot is ready and listening for commands.");
});

client.on("auth_failure", (msg) => {
  console.error("❌ Auth failure:", msg);
});

// whatsapp-web.js re-attaches its browser-side message listeners on every
// page navigation without removing the previous ones (a bug in the library,
// not fixable from here without patching its internals further). During a
// single connect, WhatsApp Web can navigate a few times, so the same real
// message can fire "message_create" 2-3x. Dedupe on the message's unique ID
// so each message is only ever processed once.
const seenMessageIds = new Set();
const MAX_SEEN_MESSAGE_IDS = 500;

function alreadyProcessed(msg) {
  const id = msg.id._serialized;
  if (seenMessageIds.has(id)) return true;

  seenMessageIds.add(id);
  if (seenMessageIds.size > MAX_SEEN_MESSAGE_IDS) {
    seenMessageIds.delete(seenMessageIds.values().next().value);
  }
  return false;
}

client.on("message_create", async (msg) => {
  try {
    if (alreadyProcessed(msg)) return;

    // message_create fires for BOTH incoming messages and messages you send
    // yourself (since this bot runs on your own linked WhatsApp number).
    // Guard against reacting to the bot's own confirmation replies.
    if (
      msg.body.startsWith("✅ Logged to") ||
      msg.body.startsWith("✅ Added") ||
      msg.body.startsWith("✅ Spent") ||
      msg.body.startsWith("⚠️")
    ) {
      return;
    }

    let chat;
    try {
      chat = await msg.getChat();
    } catch (err) {
      console.log(`[message_create] getChat() failed, falling back to msg.from: ${msg.from}`);
      chat = { name: msg.from, isGroup: msg.from.endsWith("@g.us") };
    }
    const contact = await msg.getContact();

    // Everything we can pull about the chat and the person who sent the message.
    console.log(
      `[message_create] chat="${chat.name}" isGroup=${chat.isGroup} ` +
        `author=${msg.author || msg.from} number="${contact.number}" ` +
        `pushname="${contact.pushname}" savedName="${contact.name}" ` +
        `fromMe=${msg.fromMe} body="${msg.body}"`
    );

    // If allowedChatNames is set, restrict to those chats only.
    // if (
    //   config.allowedChatNames.length > 0 &&
    //   !config.allowedChatNames.includes(chat.name)
    // ) {
    //   return;
    // }

    // Prefer your saved contact name, then WhatsApp's pushname, then the
    // notifyName WhatsApp sends with the message, in that order.
    const senderName = msg.fromMe
      ? "Me"
      : contact.name || contact.pushname || msg._data.notifyName || "Unknown";

    // Running activity log — every message from an allowed chat, regardless
    // of whether it turns out to be a recognized command. A log failure
    // shouldn't stop the actual command/ledger handling below.
    try {
      // Privacy settings can block these — never let them break logging.
      const [about, profilePicUrl] = await Promise.all([
        contact.getAbout().catch(() => ""),
        contact.getProfilePicUrl().catch(() => ""),
      ]);

      const location = msg.location
        ? `${msg.location.latitude}, ${msg.location.longitude}${
            msg.location.description ? ` (${msg.location.description})` : ""
          }`
        : "";

      const { sheetName, columns } = config.messageLog;
      await appendRow(
        sheetName,
        [
          new Date().toISOString(),
          new Date(msg.timestamp * 1000).toISOString(),
          chat.name,
          senderName,
          contact.name,
          contact.pushname,
          contact.number,
          msg.author || msg.from,
          msg.fromMe,
          contact.isMyContact,
          contact.isBusiness,
          contact.isEnterprise,
          about,
          profilePicUrl,
          msg.deviceType,
          msg.type,
          msg.hasMedia,
          msg.isForwarded,
          location,
          msg.body,
        ],
        columns
      );
    } catch (err) {
      console.error("Error writing to MessageLog:", err);
    }

    const parsed = parseMessage(msg.body, senderName);
    if (parsed) {
      await appendRow(parsed.sheetName, parsed.rowValues, parsed.columns);

      // Optional: reply to confirm it was logged
      await msg.reply(`✅ Logged to "${parsed.sheetName}"`);
      console.log(`Logged /${parsed.keyword} from ${senderName}`);
      return;
    }

    const ledgerPrefix = config.ledger.triggerPrefix.toLowerCase();
    const trimmedBody = msg.body.trim();

    if (trimmedBody.toLowerCase().startsWith(ledgerPrefix)) {
      const afterPrefix = trimmedBody.slice(ledgerPrefix.length).trim();

      if (afterPrefix.toLowerCase() === "view") {
        const { sheetName, columns, summaryRange } = config.ledger;
        const lastColumn = columns.length; // Name..Purpose/Remarks = 5 columns
        const [summary, rows] = await Promise.all([
          readSummary(sheetName, summaryRange),
          getRows(sheetName, `A2:${String.fromCharCode(64 + lastColumn)}`),
        ]);

        const entries = rows.map(formatLedgerEntry).filter(Boolean);
        const entriesText = entries.length
          ? entries.map((e, i) => `${i + 1}. ${e}`).join("\n")
          : "No entries yet.";

        await msg.reply(`${formatSummary(summary)}\n\n📜 *All Entries*\n${entriesText}`);
        console.log(`Sent ledger view to ${senderName}`);
        return;
      }

      const { allowedSenders } = config.ledger;
      const isAuthorized =
        msg.fromMe ||
        allowedSenders.length === 0 ||
        allowedSenders.includes(contact.number);

      if (!isAuthorized) {
        await msg.reply("⚠️ You're not authorized to log ledger entries.");
        console.log(
          `Rejected unauthorized /kdExp from ${senderName} (${contact.number})`
        );
        return;
      }

      const ledgerEntry = parseLedgerMessage(afterPrefix, senderName);

      if (ledgerEntry.type === "error") {
        await msg.reply(`⚠️ ${ledgerEntry.message}`);
        console.log(`Ledger entry from ${senderName} rejected: ${ledgerEntry.message}`);
        return;
      }

      const { sheetName, columns, summaryRange } = config.ledger;
      await appendRow(sheetName, ledgerEntry.row, columns);
      const summary = await readSummary(sheetName, summaryRange);

      const headline =
        ledgerEntry.type === "deposit"
          ? `✅ Added ${formatMoney(ledgerEntry.amount)} for ${ledgerEntry.name}`
          : `✅ Spent ${formatMoney(ledgerEntry.spent)}${
              ledgerEntry.reason ? ` (${ledgerEntry.reason})` : ""
            }`;

      await msg.reply(`${headline}\n\n${formatSummary(summary)}`);
      console.log(`Logged ${ledgerEntry.type} entry from ${senderName}`);
      return;
    }

    console.log(`[message_create] ignored (not a recognized command): "${msg.body}"`);
  } catch (err) {
    console.error("Error handling message:", err);
  }
});

client.initialize();