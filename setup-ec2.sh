#!/bin/bash
# setup-ec2.sh
# Run this ONCE on a fresh EC2 instance (Ubuntu 22.04/24.04) to install
# everything needed: Node.js, Chrome dependencies (for whatsapp-web.js), and PM2.
#
# Usage:
#   chmod +x setup-ec2.sh
#   ./setup-ec2.sh

set -e

echo "Updating system packages..."
sudo apt-get update -y

echo "Installing Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

echo "Installing Chromium dependencies for whatsapp-web.js (Puppeteer)..."
sudo apt-get install -y \
  ca-certificates fonts-liberation libasound2t64 libatk-bridge2.0-0 \
  libatk1.0-0 libc6 libcairo2 libcups2 libdbus-1-3 libexpat1 libfontconfig1 \
  libgbm1 libgcc1 libglib2.0-0 libgtk-3-0 libnspr4 libnss3 libpango-1.0-0 \
  libpangocairo-1.0-0 libstdc++6 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 \
  libxcursor1 libxdamage1 libxext6 libxfixes3 libxi6 libxrandr2 libxrender1 \
  libxss1 libxtst6 lsb-release wget xdg-utils

echo "Installing PM2 (process manager to keep the bot running 24/7)..."
sudo npm install -g pm2

echo "Done. Next steps:"
echo "  1. Clone your repo: git clone <your-repo-url>"
echo "  2. cd into it, run: npm install"
echo "  3. Add credentials/service-account.json (upload via scp, don't commit it)"
echo "  4. Copy .env.example to .env and fill in SPREADSHEET_ID"
echo "  5. Run: pm2 start ecosystem.config.js"
echo "  6. Run: pm2 save && pm2 startup   (so it survives reboots)"
