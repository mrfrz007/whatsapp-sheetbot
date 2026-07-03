// ecosystem.config.js
// PM2 process manager config — keeps the bot running 24/7, restarts on crash,
// and manages logs. Used on the EC2 instance (or any server with PM2).
//
// Usage:
//   pm2 start ecosystem.config.js
//   pm2 logs whatsapp-sheets-bot
//   pm2 restart whatsapp-sheets-bot
//   pm2 stop whatsapp-sheets-bot

module.exports = {
  apps: [
    {
      name: "whatsapp-sheets-bot",
      script: "src/index.js",
      instances: 1,
      autorestart: true,
      watch: false, // keep false; watching node_modules/session churn causes restart loops
      max_memory_restart: "500M",
      env: {
        NODE_ENV: "production",
      },
      error_file: "./logs/error.log",
      out_file: "./logs/out.log",
      time: true,
    },
  ],
};
