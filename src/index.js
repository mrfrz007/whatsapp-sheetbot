// index.js
require("dotenv").config();

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const { parseMessage } = require("./commandParser");
const { parseLedgerMessage } = require("./ledgerParser");
const { appendRow, readSummary } = require("./sheetsClient");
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

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: "./session" }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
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

client.on("message_create", async (msg) => {
  try {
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

    const chat = await msg.getChat();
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

      const ledgerEntry = parseLedgerMessage(
        trimmedBody.slice(ledgerPrefix.length).trim(),
        senderName
      );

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