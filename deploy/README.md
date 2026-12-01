# Production deployment

The production stack exposes only Caddy on ports 80/443. MySQL, Laravel,
Next.js and Evolution Go remain on the private Docker network. Evolution Go's
manager is bound to the VM loopback and is reachable only through an SSH
tunnel.

## First deployment

```bash
cp deploy/.env.prod.example deploy/.env.prod
chmod 600 deploy/.env.prod
# Fill every required secret before running any Compose command.
./deploy/check-env.sh --bootstrap-http
sudo docker compose --env-file deploy/.env.prod -f deploy/docker-compose.prod.yml up -d --build
sudo docker compose --env-file deploy/.env.prod -f deploy/docker-compose.prod.yml ps
```

The bootstrap flag is only for the temporary IP/HTTP setup. Once DNS points at
the server, update the URL values to HTTPS, set `SESSION_SECURE_COOKIE=true`,
and run `./deploy/check-env.sh` without the flag before rebuilding.

The `backend` container runs database migrations before PHP-FPM starts. Queue
and scheduler containers wait for the API health check.

## The first administrator

Roles are granted from the admin console at `/admin/utilisateurs`, and reaching
that console requires the `Administrator` role — so a fresh database needs a way
in that does not depend on already being in. Set it in `deploy/.env.prod`:

```dotenv
ADMIN_PHONES=0632594914          # comma-separated; "+212632594914" is the same
```

The entrypoint provisions those numbers as accounts on every deploy, and the API
grants the role on their first OTP request either way. Sign in at `/auth-phone`
with the number — the code arrives over WhatsApp, so the pairing below must be
working first.

The number is not a secret: it names the account, and the code sent to that
handset is what proves it is yours. Removing an entry does **not** revoke the
role; take it away in the console instead.

`ADMIN_EMAILS` does the same for "Continue with Google" (which needs
`GOOGLE_CLIENT_ID`): the address Google verified for the signing-in account
gets the role on its first sign-in, with no phone and no WhatsApp involved.
It takes effect on `up -d` — no rebuild needed.

## WhatsApp pairing

Evolution Go 0.7 requires one-time server activation and a paired WhatsApp
instance. Keep its manager private and tunnel it from the workstation:

```bash
ssh -i ~/.ssh/oracle-recruitment.key -L 4000:127.0.0.1:4000 ubuntu@51.170.131.162
```

Then open `http://localhost:4000`, activate the server, create the instance
using `EVOLUTION_GLOBAL_API_KEY`, and use `EVOLUTION_INSTANCE_TOKEN` as the
instance token. Scan the QR code from the sending WhatsApp account.

If sign-in codes stop arriving (the backend logs `Evolution Go unreachable`),
check the instance through the same tunnel with
`curl -H "apikey: $EVOLUTION_INSTANCE_TOKEN" localhost:4000/instance/status`.
On `Connected: false`, send `POST /instance/connect` with the same header and
`{"subscribe":["MESSAGE"]}`: while WhatsApp still knows the device, the stored
session reconnects with no QR. Restarting `evolution-go` alone does not
reconnect an instance it last saw disconnected. A QR in the answer means
WhatsApp logged the device out: scan it again.

The scheduler runs `php artisan otp:check-whatsapp` every five minutes. On a
dropped session it sends that same reconnect itself; if the pairing is still
down on the second check in a row it posts to `COMPLAINT_SLACK_WEBHOOK` (and
mails `COMPLAINT_ALERT_EMAIL`), repeats every six hours, and announces the
recovery. Neither variable set means the outage is only logged — set at least
one. Run the command by hand in the `backend` container to see the current
state.

## Enable the domain and HTTPS

After the DNS records resolve to the VM, update `deploy/.env.prod`:

```dotenv
SITE_ADDRESS=example.com, www.example.com
PUBLIC_URL=https://example.com
DOMAIN_HOSTS=example.com,www.example.com
SESSION_SECURE_COOKIE=true
```

Apply the change with:

```bash
sudo docker compose --env-file deploy/.env.prod -f deploy/docker-compose.prod.yml up -d --build
```

Caddy obtains and renews TLS certificates automatically. Keep inbound TCP 80
and TCP/UDP 443 open in both Oracle Cloud and the VM firewall.

## Operations

```bash
# Logs
sudo docker compose --env-file deploy/.env.prod -f deploy/docker-compose.prod.yml logs -f --tail=200

# Pull code and rebuild
git pull --ff-only
sudo docker compose --env-file deploy/.env.prod -f deploy/docker-compose.prod.yml up -d --build

# Database backup
./deploy/backup-mysql.sh
# Copy the verified archive to encrypted off-server storage and apply a
# retention policy. The local deploy/backups directory is git-ignored.
```

To restore, stop application writes first, then stream a chosen archive into
the database container only after confirming the target database and backup
timestamp. Test a restore on a separate database before treating a backup as
recoverable.

## December operations and client incidents

Deploy migrations before using the live attendance, teacher receipts, leads,
profile/site settings and personal training workspaces. The frontend container's
`INTERNAL_API_URL=http://backend-web:8080/api` reads published centre presentations
on the private Docker network; browsers continue using `/api`.

Administrators inspect rendering failures at `/admin/incidents`. The public
reporting endpoint accepts only event ids, platform, surface, error class and
build metadata, is rate-limited, and does not accept error messages, stacks or
form contents. Laravel logs each new event; normal log collection can alert on
`Client rendering failure`. The scheduler deletes stored events after 30 days.
This covers JavaScript rendering failures; native crash collection and external
uptime alerts still need deployment-specific monitoring.
