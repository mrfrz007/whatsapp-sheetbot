# WhatsApp → Google Sheets Bot

Listens in a WhatsApp chat/group for messages like `/todo buy milk` and
appends them as rows to a Google Sheet — separate tab per keyword.

## How it works
- `whatsapp-web.js` logs into WhatsApp Web using a QR code (your real number,
  no Meta approval needed) and stays connected in the background.
- Every incoming message is checked: if it starts with `/keyword`, it's parsed
  and pushed to Google Sheets via a Service Account (no OAuth login flow, no
  token refresh headaches).

## Setup

### 1. Install dependencies
```bash
npm install whatsapp-web.js qrcode-terminal googleapis dotenv
```

### 2. Create a Google Cloud Service Account
1. Go to https://console.cloud.google.com/ → create/select a project.
2. Enable the **Google Sheets API** (APIs & Services → Library → search "Google Sheets API" → Enable).
3. Go to **APIs & Services → Credentials → Create Credentials → Service Account**.
4. Give it any name (e.g. `whatsapp-bot`), no special roles needed.
5. Once created, open it → **Keys** tab → **Add Key → Create new key → JSON**.
6. This downloads a `.json` file. Rename it `service-account.json` and place
   it in `credentials/service-account.json` in this project.

### 3. Share your Google Sheet with the bot
1. Create a new Google Sheet (any name).
2. Copy the Service Account's email — it looks like
   `whatsapp-bot@your-project.iam.gserviceaccount.com` (found in the JSON file
   under `client_email`, or in the Cloud Console).
3. In your Google Sheet, click **Share** and add that email as an **Editor**.
4. Copy the Sheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/THIS_PART/edit`

### 4. Configure environment
```bash
cp .env.example .env
# then edit .env and paste your SPREADSHEET_ID
```

### 5. Customize keywords (optional)
Edit `src/config.js` to add/remove commands. Each command becomes its own
sheet tab, auto-created on first use. Example already included:
- `/todo <text>` → "Todos" tab
- `/expense <amount> <note>` → "Expenses" tab
- `/note <text>` → "Notes" tab

### 6. Run it
```bash
npm start
```
A QR code prints in your terminal. Open WhatsApp on your phone →
**Settings → Linked Devices → Link a Device** → scan it.

Once you see `✅ WhatsApp bot is ready`, send a test message in any chat:
```
/todo buy milk
```
Check your Google Sheet — a "Todos" tab should appear with the row.

### 7. Restrict to your specific group (recommended)
By default the bot listens to ALL chats (for easy testing). Once confirmed
working, open `src/config.js` and set:
```js
allowedChatNames: ["Your Group Name Exactly As It Appears"],
```

## Deploying to AWS EC2 (recommended for 24/7 uptime)

This repo includes `setup-ec2.sh` and `ecosystem.config.js` to make deployment
straightforward.

### 1. Launch an EC2 instance
- Ubuntu 22.04 or 24.04, `t2.micro` or `t3.micro` is enough (free-tier eligible).
- Open port 22 (SSH) in the security group. No other inbound ports are needed —
  this bot doesn't run a web server, it just connects out to WhatsApp and Google.

### 2. Connect and run the setup script
```bash
ssh -i your-key.pem ubuntu@your-ec2-public-ip

# On the instance:
git clone https://github.com/YOUR_USERNAME/whatsapp-sheets-bot.git
cd whatsapp-sheets-bot
chmod +x setup-ec2.sh
./setup-ec2.sh
```
This installs Node.js, the Chromium libraries `whatsapp-web.js` needs, and PM2.

### 3. Install dependencies and configure
```bash
npm install
cp .env.example .env
nano .env   # paste your SPREADSHEET_ID
```

### 4. Upload your service account credentials
From your **local machine** (not the EC2 instance), copy the JSON key up:
```bash
scp -i your-key.pem service-account.json ubuntu@your-ec2-public-ip:~/whatsapp-sheets-bot/credentials/
```

### 5. Start the bot with PM2
```bash
pm2 start ecosystem.config.js
pm2 logs whatsapp-sheets-bot   # watch for the QR code here
```
Scan the QR code shown in the logs with WhatsApp (Linked Devices).

### 6. Keep it running across reboots
```bash
pm2 save
pm2 startup   # then run the command it prints (it registers PM2 as a system service)
```

### Useful PM2 commands
```bash
pm2 status                        # check if it's running
pm2 logs whatsapp-sheets-bot      # tail logs
pm2 restart whatsapp-sheets-bot   # restart after a code update
pm2 stop whatsapp-sheets-bot      # stop it
```

### Updating the bot later
```bash
cd whatsapp-sheets-bot
git pull
npm install          # only if package.json changed
pm2 restart whatsapp-sheets-bot
```

## Important notes
- **This uses an unofficial WhatsApp Web client.** It works well for personal/
  small-group automation but technically isn't sanctioned by WhatsApp's ToS.
  Keep volume low (personal group use) and avoid mass-messaging behavior to
  minimize any risk to your number.
- The `session/` folder holds your login session — it's created automatically
  on first run and persists across restarts as long as the EC2 disk isn't wiped.
- `credentials/service-account.json` is a secret — never commit it. The
  `.gitignore` in this repo already excludes it.

## Next steps you could add
- Add a `/help` command that lists available keywords
- Add validation (e.g. reject `/expense` if amount isn't a number)
- Add a daily summary message back to the group (e.g. "3 expenses logged today")
- Swap in the official WhatsApp Cloud API later if you outgrow this
