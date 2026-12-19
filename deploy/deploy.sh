#!/usr/bin/env bash
# Puts the committed code on a Linux server and (re)starts it there.
#
#   deploy/deploy.sh <ssh-host> <site-url>      e.g. deploy/deploy.sh my-server https://example.com
#
# The server needs root over SSH, systemd and outbound HTTPS; nothing else is assumed. Everything
# lives in /opt/airecap (code and its own Node), /var/lib/airecap (the database) and
# /etc/airecap.env. The app listens on 127.0.0.1:3210 only: put a reverse proxy or a tunnel in
# front of it. The new build is made beside the running one and swapped in when it is whole.
set -euo pipefail

host=${1:?usage: deploy.sh <ssh-host> <site-url>}
site=${2:?usage: deploy.sh <ssh-host> <site-url>}
[[ $site =~ ^https?://[A-Za-z0-9.:-]+$ ]] || { echo "site-url must look like https://example.com" >&2; exit 1; }
cd "$(dirname "$0")/.."
[[ -z $(git status --porcelain) ]] || echo "note: uncommitted changes are not deployed" >&2
revision=$(git rev-parse --short HEAD)

ssh "$host" 'rm -rf /opt/airecap/next && mkdir -p /opt/airecap/next'
git archive --format=tar.gz HEAD | ssh "$host" 'tar -xzf - -C /opt/airecap/next'

ssh "$host" SITE="$site" REVISION="$revision" NODE_MAJOR=22 bash -s <<'REMOTE'
set -euo pipefail
id airecap >/dev/null 2>&1 || useradd --system --home-dir /opt/airecap --shell /sbin/nologin airecap
mkdir -p /var/lib/airecap && chown airecap: /var/lib/airecap && chmod 700 /var/lib/airecap

# Node of its own, from nodejs.org, so the system's packages stay as they are.
if ! /opt/airecap/node/bin/node -v 2>/dev/null | grep -q "^v$NODE_MAJOR\."; then
  case $(uname -m) in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) echo "unsupported CPU" >&2; exit 1 ;; esac
  base=https://nodejs.org/dist/latest-v$NODE_MAJOR.x
  file=$(curl -fsSL "$base/SHASUMS256.txt" | awk -v a="linux-$arch.tar.xz" '$2 ~ a"$" {print $2}')
  curl -fsSL "$base/$file" -o "/tmp/$file"
  (cd /tmp && curl -fsSL "$base/SHASUMS256.txt" | grep " $file\$" | sha256sum -c -)
  rm -rf /opt/airecap/node && mkdir -p /opt/airecap/node
  tar -xJf "/tmp/$file" -C /opt/airecap/node --strip-components=1 && rm -f "/tmp/$file"
fi

[[ -f /etc/airecap.env ]] || printf 'SITE_URL=%s\nDATABASE_URL=file:/var/lib/airecap/reports.db\n' "$SITE" > /etc/airecap.env
# The key in the address of the page that shows the site's own counts; made once, kept here only.
grep -q '^STATS_KEY=' /etc/airecap.env || printf 'STATS_KEY=%s\n' "$(head -c 18 /dev/urandom | od -An -tx1 | tr -d ' \n')" >> /etc/airecap.env
chmod 600 /etc/airecap.env
mkdir -p /opt/airecap/cache
chown -R airecap: /opt/airecap/next /opt/airecap/cache
runuser -u airecap -- env PATH=/opt/airecap/node/bin:/usr/bin:/bin HOME=/opt/airecap/cache SITE_URL="$SITE" \
  NEXT_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 bash -c '
    set -euo pipefail
    cd /opt/airecap/next
    npm ci --no-audit --no-fund
    npm run build -w @xiaopiao/web
  '

install -m 644 /opt/airecap/next/deploy/airecap.service /etc/systemd/system/airecap.service
systemctl daemon-reload
systemctl stop airecap 2>/dev/null || true
rm -rf /opt/airecap/previous
[[ -d /opt/airecap/app ]] && mv /opt/airecap/app /opt/airecap/previous
mv /opt/airecap/next /opt/airecap/app
systemctl enable --now airecap >/dev/null
for _ in $(seq 20); do
  curl -fsS -o /dev/null http://127.0.0.1:3210/ && {
    echo "revision $REVISION is serving on 127.0.0.1:3210"
    echo "counts: $SITE/stats/$(sed -n 's/^STATS_KEY=//p' /etc/airecap.env)"
    exit 0
  }
  sleep 1
done
echo "the app did not answer; see: journalctl -u airecap -n 50" >&2
exit 1
REMOTE
