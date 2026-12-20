# Deploying Tilawa to a cloud server with your own domain

The result is the site at `https://<your-domain>` running on your own cloud VM, with an HTTPS certificate that
renews itself. Every push to `main` rebuilds the image and updates the server automatically.

```
GitHub push ──► GitHub Actions: check ─► build image ─► push to ghcr.io ─► SSH to server: pull + restart
                                                                              │
visitor ──► https://tilawa.me ──► Caddy (HTTPS, ports 80/443) ──► app container (Flask + models, port 7860)
```

Everything here is covered by the GitHub Student Pack: a free domain (Namecheap `.me` or name.com) and cloud credit
(DigitalOcean $200 or Azure for Students $100). Check the current offers at https://education.github.com/pack.

Time: about 45 minutes, most of it waiting for DNS and the first image build.

## 1. Get a domain

1. In the Student Pack, open the **Namecheap** offer (free `.me` domain for a year) and claim a name, for example
   `tilawa.me` or `tilawa-quran.me`. name.com's offer works the same way.
2. Leave its DNS on the registrar's default nameservers. You add the records in step 3.

## 2. Create the server

**DigitalOcean** (Student Pack: $200 credit):

1. Activate the credit from the Student Pack page, then **Create → Droplets**.
2. Region: **Frankfurt** (closest to Egypt). Image: **Ubuntu 24.04 LTS**.
3. Size: **Basic → Regular, 8 GB RAM / 4 vCPU** (about $48 a month, so the credit lasts about four months). A
   4 GB droplet also works if you set `MAX_LOADED=1` in step 4. Each check then takes a little longer when you switch
   models.
4. Authentication: **SSH key**. If you have none, run `ssh-keygen -t ed25519` in PowerShell and paste the contents of
   `~\.ssh\id_ed25519.pub`.
5. Create it and copy its **public IPv4 address**.

**Azure for Students** instead: create a VM with Ubuntu 24.04, size **B2ms** (8 GB), SSH key login. In its
**Networking** tab, add inbound rules for ports **80** and **443**.

## 3. Point the domain at the server

In Namecheap: **Domain List → Manage → Advanced DNS**. Delete the default parking records and add:

| Type | Host | Value |
|---|---|---|
| A Record | `@` | the server's IP |
| A Record | `www` | the server's IP |

DNS usually updates within 5-30 minutes. Check with `nslookup tilawa.me`: it must return the server's IP before
step 6, or Caddy cannot get the certificate.

## 4. Set up the server (once)

```powershell
ssh root@<server-ip>
```

On the server:

```bash
curl -fsSL https://raw.githubusercontent.com/AhmedAlaa8100/tilawa-quran-checker/main/deploy/setup-server.sh | bash
nano /opt/tilawa/.env
```

The script installs Docker, opens ports 22/80/443, adds 4 GB of swap, creates a `deploy` user for GitHub Actions and
puts `docker-compose.yml`, `Caddyfile` and `.env` in `/opt/tilawa`. In `.env`, set:

- `DOMAIN`: your domain, without `https://` or `www.`.
- `HF_TOKEN`: a Hugging Face read token from an account with access to `Mihos/arabic-asr-arabestrq` (Paper 3). Leave it
  empty and the Paper 3 model shows as unavailable, while the Paper 2 models still work.
- Optional `OPENAI_API_KEY` or `GEMINI_API_KEY` for the AI explanation.

Save with Ctrl+O, Enter, Ctrl+X. The file is readable only by root and `deploy`, and it never leaves the server.

## 5. Let GitHub Actions deploy

On your own PC, make a key that only GitHub uses to log in to the server:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\tilawa_deploy -N '""' -C github-actions
Get-Content $HOME\.ssh\tilawa_deploy.pub
```

Copy the printed line, then on the server:

```bash
echo "<paste the line here>" >> /home/deploy/.ssh/authorized_keys
```

Add the three repository secrets: on GitHub, open **Settings → Secrets and variables → Actions → New repository
secret**, or use the CLI from the repository folder:

```powershell
gh secret set SSH_HOST --body "<server-ip>"
gh secret set SSH_USER --body "deploy"
Get-Content $HOME\.ssh\tilawa_deploy -Raw | gh secret set SSH_KEY
```

## 6. Deploy

Open **Actions → build-and-deploy → Run workflow**, or push any commit to `main`. The first run takes 10-15 minutes
(torch and the other packages go into the image); later runs reuse the cache. When it is green:

- open `https://<your-domain>`. The first check loads the Whisper small model, which takes about a minute the first
  time. Models are kept in a volume, so later restarts are fast.
- `https://<your-domain>/api/health` lists the enabled and loaded models.

## Day to day

| Task | Command (on the server, in `/opt/tilawa`) |
|---|---|
| See logs | `docker compose logs -f app` (or `caddy`) |
| Restart after editing `.env` | `docker compose up -d` |
| Status | `docker compose ps` |
| Stop the site | `docker compose down` |

To redeploy, push to `main`. After grading, destroy the droplet in DigitalOcean (**Destroy**) to stop using credit;
the domain stays yours for the year.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| Browser shows a certificate error | DNS did not point at the server when Caddy started. Check `nslookup`, then `docker compose restart caddy`. |
| Deploy job says "Server secrets not set" | Add `SSH_HOST`, `SSH_USER`, `SSH_KEY` (step 5), then re-run the workflow. |
| Deploy fails with "Permission denied (publickey)" | The public key is not in `/home/deploy/.ssh/authorized_keys`, or `SSH_KEY` is not the whole private key file. |
| Paper 3 shows "Could not load the model" | `HF_TOKEN` is empty or the account cannot read `Mihos/arabic-asr-arabestrq`. Fix `.env`, then `docker compose up -d`. |
| The app restarts while loading a model | Out of memory: set `MAX_LOADED=1` in `.env`, or use an 8 GB server. |
| Microphone does not work | Browsers allow the microphone only over HTTPS; use the `https://` address. |

The Hugging Face Space route (`deploy_space.py`) still works if you have a Hugging Face PRO subscription.
