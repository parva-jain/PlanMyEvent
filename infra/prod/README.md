# Production on one server

The whole app runs on one Oracle Cloud Always Free ARM server with Docker Compose (decision 012). Caddy serves `https://<domain>` (web app, API under `/v1` and `/socket.io`) and `https://s3.<domain>` (storage), and fetches the certificates itself.

The free services this setup needs:

| What | Where | Used for |
| --- | --- | --- |
| Server | Oracle Cloud Always Free, `VM.Standard.A1.Flex` (ARM) | Everything |
| Domain | DNSExit free domain (`planmyevent.run.place`) | The address and HTTPS |
| Email | Gmail with an app password (about 500 a day) | Sign-in codes, invitations |
| Bot check | Cloudflare Turnstile (free account, no card) | The public registration form |

## 1. Create the server (Oracle console)

1. **Create the instance:** Compute → Instances → Create instance.
   - **Image:** Canonical Ubuntu 24.04 (the aarch64 build is picked automatically for the shape).
   - **Shape:** Ampere `VM.Standard.A1.Flex`, 2 OCPUs, 12 GB. That leaves room inside the free 4 OCPU / 24 GB.
   - **Networking:** keep the new public subnet, and keep "Assign a public IPv4 address" on.
   - **SSH keys:** upload your public key (`~/.ssh/id_ed25519.pub`; make one with `ssh-keygen -t ed25519` if needed).
   - **Boot volume:** 100 GB (the free tier allows 200 GB in total).
2. **If you get "Out of host capacity" or "not available in this availability domain":**
   - Ask for 1 OCPU / 6 GB instead. That's enough; resize later.
   - Retry at another time of day. Mumbai and Hyderabad have a single availability domain, so there's nowhere else to pick.
   - Or upgrade the account to Pay As You Go. ARM capacity is far easier to get, and Always Free resources stay free. Set a small budget alert first (Billing → Budgets).
   - The free `VM.Standard.E2.1.Micro` has only 1 GB of memory. It can run a demo for a few people with the settings in "On a 1 GB server" below, not the normal setup.
3. **Note the public IP address.** If it shows `-`, the instance has no public address.
   - Fix it: instance → Networking (or Attached VNICs) → primary VNIC → IP administration (or IPv4 Addresses) → ⋮ Edit → Public IP type **Ephemeral public IP**.
   - If that option is greyed out, the subnet is private. Recreate the instance with "Create new virtual cloud network" and a public subnet, or add an Internet Gateway, a `0.0.0.0/0` route and a public subnet.
   - Check it from your laptop with `ssh ubuntu@<ip>`. If it hangs, allow TCP 22 in the Security List.
4. **Open ports 80 and 443 in Oracle's firewall:** instance → subnet → Security List → Add Ingress Rules.
   - Source `0.0.0.0/0`, TCP, destination port `80`.
   - Again for `443`.
   - Again for UDP `443` (optional, for HTTP/3).

## 2. Point the domain at it (DNSExit)

Add two A records:

- `planmyevent.run.place` → the server's public IP
- `s3.planmyevent.run.place` → the same IP

Check from your laptop with `dig +short planmyevent.run.place`. It must print the IP before Caddy can get a certificate.

## 3. Prepare the server

```sh
ssh ubuntu@<ip>

# Updates, and security updates from now on without asking.
sudo apt update && sudo apt -y full-upgrade
sudo apt -y install unattended-upgrades git
sudo dpkg-reconfigure -plow unattended-upgrades

# Oracle's Ubuntu image has its own iptables rules that reject everything except SSH, even
# after the Security List allows it. Let web traffic in and keep the rule across reboots.
# Position 1 puts them before the REJECT rule; after it they would do nothing.
sudo iptables -I INPUT 1 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 1 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 1 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# SSH by key only.
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo systemctl restart ssh

# Docker from Docker's own repository (includes the compose plugin).
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit   # sign in again so the docker group applies
```

## 4. Get the code and the settings

```sh
ssh ubuntu@<ip>
git clone https://github.com/parva-jain/PlanMyEvent.git
cd PlanMyEvent/infra/prod
cp .env.example .env
nano .env    # fill in every value; random ones from `openssl rand -hex 32`
chmod 600 .env
```

Notes for some of the values:

- **`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`:** Cloudflare dashboard → Turnstile → Add widget, with hostname = your domain, mode Managed.
- **`SMTP_URL`:** turn on 2-Step Verification on the Google account, then make an app password at <https://myaccount.google.com/apppasswords>. Write the `@` in the user name as `%40`: `smtps://you%40gmail.com:abcdefghijklmnop@smtp.gmail.com:465`. Gmail sends up to about 500 emails a day, and `EMAIL_FROM` must be that Gmail address.
- **Resend** refuses free domains. With a paid domain later, verify it in Resend and set `EMAIL_TRANSPORT=resend`, `RESEND_API_KEY` and an `EMAIL_FROM` at that domain.

## 5. Start it

```sh
docker compose up -d --build --wait   # first build takes ~10 minutes on the ARM server
docker compose ps
curl -fsS https://planmyevent.run.place/v1/health/ready
```

Load the demo (demo users get `you+priya@gmail.com` and so on, from `DEMO_EMAIL_BASE`):

```sh
docker compose run --rm tools pnpm db:seed
```

## On a 1 GB server

`compose.small.yml` makes the stack fit Oracle's `VM.Standard.E2.1.Micro` (x86, 1 GB): lower memory settings, light health checks and prebuilt images. In a local test at about that server's speed, the containers used 560 MB plus 75 MB of swap, and 5 people clicking around got answers in about 0.2 s (2.1 s at worst). Use it for a demo, not for real events.

What's different from the steps above:

1. **Swap:** add 2 GB before starting anything.

   ```sh
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
   sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

2. **Files:** the server needs only `compose.yml`, `compose.small.yml`, `Caddyfile` and `.env`, in `~/pme`. Add this line to `.env`:

   ```sh
   COMPOSE_FILE=compose.yml:compose.small.yml
   ```

3. **Images:** build them on a laptop, from the repository root, and copy them over SSH. Never build on the server.

   ```sh
   for t in api worker migrate; do
     docker build --platform linux/amd64 -f infra/Dockerfile --target $t -t pme-prod-$t .
   done
   docker build --platform linux/amd64 -f infra/Dockerfile --target web -t pme-prod-web \
     --build-arg NEXT_PUBLIC_API_URL=https://planmyevent.run.place \
     --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=<site key> .
   docker save pme-prod-api pme-prod-worker pme-prod-migrate pme-prod-web \
     | gzip | ssh ubuntu@<ip> 'gunzip | docker load'
   ```

4. **Start:** `docker compose up -d --wait`, without `--build`.
5. **Demo data:** don't use the `tools` service here. Run the seed on the laptop through an SSH tunnel (`ssh -N -L`) to the Postgres and SeaweedFS containers, with the server's `POSTGRES_PASSWORD`, `S3_*`, `INVITATION_LINK_KEY` and `DEMO_EMAIL_BASE`.

## Day to day

| Task | Command (in `infra/prod`) |
| --- | --- |
| Deploy the latest `main` | `git pull && docker compose up -d --build --wait` |
| Logs | `docker compose logs -f api worker` (Ctrl-C stops following) |
| Restart one app | `docker compose restart worker` |
| Database shell | `docker compose exec postgres psql -U pme` |
| Reset the demo | `docker compose run --rm tools pnpm db:seed` |
| Free disk from old images | `docker image prune -f` |

## What's not here yet

These come after go-live:

- images built by GitHub Actions instead of on the server;
- nightly database backups off the server;
- an uptime monitor;
- Sentry.

Until backups exist, the server's disk is the only copy of the data.
