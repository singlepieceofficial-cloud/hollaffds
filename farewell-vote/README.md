# 🎉 Farewell Party Voting Website

A lightweight, beautiful, anonymous voting website for farewell parties.

## Features

- **Modern dark UI** with party vibes
- **Two modes**: Vote or Get Nominated
- **Gender-based voting**: Boys vote for girls, girls vote for boys
- **Anonymous**: Voters only select gender (no name required)
- **IP protection**: One vote per category per IP
- **Categories**:
  - Girls: Miss Farewell, Mrs Farewell
  - Boys: Mr Farewell, Best Gentleman
- **Live results** page
- **Zero external dependencies** (pure Node.js) → perfect for 1GB RAM VPS
- Data stored in simple JSON file

## Quick Start (on your VPS)

```bash
# 1. Upload the farewell-vote folder to your VPS

# 2. Run it
cd farewell-vote
node server.js

# Or with a custom port
PORT=8080 node server.js
```

Open `http://YOUR_VPS_IP:3000` in the browser.

### Keep it running (recommended)

Install PM2 (very light):

```bash
npm install -g pm2
pm2 start server.js --name farewell
pm2 save
pm2 startup
```

### Or use systemd

Create `/etc/systemd/system/farewell.service`:

```ini
[Unit]
Description=Farewell Vote
After=network.target

[Service]
Type=simple
User=YOUR_USER
WorkingDirectory=/path/to/farewell-vote
ExecStart=/usr/bin/node server.js
Restart=on-failure
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
```

Then:

```bash
sudo systemctl enable farewell
sudo systemctl start farewell
```

## Nginx reverse proxy (optional but recommended)

```nginx
server {
    listen 80;
    server_name farewell.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

The `X-Forwarded-For` / `X-Real-IP` headers are important so the real visitor IP is used for vote limiting.

## Changing Categories

Edit `public/app.js` → look for the `CATEGORIES` object.

Also update the `validCategories` array in `server.js`.

## Resetting Votes / Candidates

Just delete the file:

```bash
rm data/store.json
```

It will be recreated automatically.

## Resource Usage

- Extremely light (pure Node + JSON file)
- Easily runs on 1GB RAM VPS with plenty of headroom
- No database server needed

Enjoy the party! 🥳
