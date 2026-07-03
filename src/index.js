// index.js
require("dotenv").config();

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const { parseMessage } = require("./commandParser");
const { appendRow } = require("./sheetsClient");
const config = require("./config");

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: "./session" }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  },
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

client.on("message", async (msg) => {
  try {
    const chat = await msg.getChat();

    // If allowedChatNames is set, restrict to those chats only.
    if (
      config.allowedChatNames.length > 0 &&
      !config.allowedChatNames.includes(chat.name)
    ) {
      return;
    }

    const parsed = parseMessage(msg.body, msg._data.notifyName || "Unknown");
    if (!parsed) return; // not a recognized command

    await appendRow(parsed.sheetName, parsed.rowValues, parsed.columns);

    // Optional: react/reply to confirm it was logged
    await msg.reply(`✅ Logged to "${parsed.sheetName}"`);
    console.log(`Logged /${parsed.keyword} from ${msg._data.notifyName}`);
  } catch (err) {
    console.error("Error handling message:", err);
  }
});

client.initialize();
