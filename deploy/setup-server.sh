#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04/24.04 server for Tilawa. Run as root:
#     curl -fsSL https://raw.githubusercontent.com/AhmedAlaa8100/tilawa-quran-checker/main/deploy/setup-server.sh | sudo bash
# Installs Docker, opens the firewall for SSH and HTTPS, adds swap, creates the `deploy` user that GitHub Actions
# logs in as, and puts the stack files in /opt/tilawa. It does not write any secret: you fill in /opt/tilawa/.env.
set -euo pipefail
REPO_RAW=https://raw.githubusercontent.com/AhmedAlaa8100/tilawa-quran-checker/main

echo "== Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "== Firewall (SSH, HTTP, HTTPS)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

echo "== Swap (4 GB), so loading a second model never runs out of memory"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== deploy user (GitHub Actions logs in as this user)"
if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
fi
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh

echo "== Stack files in /opt/tilawa"
mkdir -p /opt/tilawa
curl -fsSL "$REPO_RAW/deploy/docker-compose.yml" -o /opt/tilawa/docker-compose.yml
curl -fsSL "$REPO_RAW/deploy/Caddyfile" -o /opt/tilawa/Caddyfile
[ -f /opt/tilawa/.env ] || curl -fsSL "$REPO_RAW/deploy/.env.example" -o /opt/tilawa/.env
chmod 600 /opt/tilawa/.env
chown -R deploy:deploy /opt/tilawa

echo
echo "Done. Next: edit /opt/tilawa/.env (nano /opt/tilawa/.env), add the deploy key to"
echo "/home/deploy/.ssh/authorized_keys, then follow DEPLOY.md step 5."
