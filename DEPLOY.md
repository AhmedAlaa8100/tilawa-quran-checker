# Deploying Tilawa to Azure with your own domain

This is how the live site, [tilawa-quran.live](https://tilawa-quran.live), runs: an Azure virtual machine with Docker,
Caddy for HTTPS (a certificate that renews itself), and a domain from the GitHub Student Pack. Every push to `main`
rebuilds the image and updates the server automatically.

```
GitHub push ──► GitHub Actions: check ─► build image ─► push to ghcr.io ─► SSH to server: pull + restart
                                                                              │
visitor ──► https://tilawa-quran.live ──► Caddy (HTTPS, ports 80/443) ──► app container (Flask + models, port 7860)
```

What it costs: **Azure for Students** gives $100 of credit with no card. The VM below costs about $0.04 an hour
(about $31 a month), so the credit lasts about three months, less if you resize. The domain is free for a year from the
Student Pack (name.com or Namecheap).

Time: about an hour, most of it waiting for DNS and the first image build.

## 1. Get a domain

1. In the [Student Pack](https://education.github.com/pack), open the **name.com** offer (or Namecheap's) and claim a
   name. Ours is `tilawa-quran.live`.
2. Leave DNS on the registrar's own nameservers. You add the records in step 3, once the server has an IP.

## 2. Create the server on Azure

1. Activate **Azure for Students** at https://azure.microsoft.com/free/students (sign in with the university account).
2. In the portal: **Virtual machines → Create → Azure virtual machine**.
   - **Region:** student subscriptions allow only a few regions, set by an Azure Policy. If creation fails with
     `RequestDisallowedByAzure`, pick another region. Belgium Central worked for us; South Africa North did not. To see
     the allowed list: **Policy → Assignments → Allowed resource deployment regions**.
   - **Image:** Ubuntu Server 24.04 LTS (x64).
   - **Size:**
     - **B2als_v2** (2 vCPU, 4 GB, about $31 a month) runs the live site. It needs `MAX_LOADED=1` (step 4) and runs
       Whisper small in 6-9 s per check. Turbo works but takes 35-45 s, because 4 GB is tight for it.
     - **B2as_v2** (2 vCPU, 8 GB) or **B4als_v2** (4 vCPU, 8 GB) keep two models in memory and make turbo usable, at
       about twice the price. You can resize later: stop the VM, then **Size** in its menu.
     - GPU sizes are not realistic: the cheapest costs about $380 a month, and student subscriptions usually have no
       GPU quota.
   - **Authentication:** SSH public key, username `azureuser`. Let Azure generate a new key pair and **download the
     `.pem` file** when asked (for example to `Downloads\speech_key.pem`). Azure shows it only once.
   - **Inbound ports:** allow **SSH (22), HTTP (80), HTTPS (443)**.
   - **Disks:** the default 30 GB Standard SSD is enough (the image and the model cache take about 10 GB).
3. **Review + create**, then copy the VM's **public IP address** from its overview page. To keep the same IP after a
   stop and start, set it to static: **Networking → the public IP → Configuration → Static**.

If you forgot the ports: **VM → Networking → Add inbound port rule** for 80 and 443 (TCP, any source).

## 3. Point the domain at the server

At name.com: **My Domains → your domain → Manage DNS Records**. Delete any parking records and add:

| Type | Host | Answer |
|---|---|---|
| A | *(empty: the domain itself)* | the VM's IP |
| A | `www` | the VM's IP |

DNS usually updates within 5-30 minutes. Check with `nslookup tilawa-quran.live`: it must return the VM's IP before
step 6, or Caddy cannot get the certificate.

## 4. Set up the server (once)

From PowerShell on your PC (Windows has SSH built in):

```powershell
ssh -i $HOME\Downloads\speech_key.pem azureuser@<vm-ip>
```

If SSH refuses the key because its permissions are "too open", make it private to you first:

```powershell
icacls $HOME\Downloads\speech_key.pem /inheritance:r /grant:r "$($env:USERNAME):R"
```

On the server (the script must run as root, hence `sudo`):

```bash
curl -fsSL https://raw.githubusercontent.com/AhmedAlaa8100/tilawa-quran-checker/main/deploy/setup-server.sh | sudo bash
sudo nano /opt/tilawa/.env
```

The script installs Docker, opens ports 22/80/443 in the firewall, adds 4 GB of swap, creates a `deploy` user for
GitHub Actions and puts `docker-compose.yml`, `Caddyfile` and `.env` in `/opt/tilawa`. In `.env`, set:

| Variable | Value |
|---|---|
| `DOMAIN` | your domain, without `https://` or `www.`, e.g. `tilawa-quran.live` |
| `MAX_LOADED` | `1` on a 4 GB VM (one model in memory at a time), `2` with 8 GB |
| `PRELOAD` | `p2-small`, so the first visitor does not wait for it to load |
| `ENABLED_MODELS` | `p2-small,p2-turbo,p3-arabestrq`; drop `p2-turbo` on a 4 GB VM if it is too slow for you |
| `HF_TOKEN` | a Hugging Face read token from an account with access to `Mihos/arabic-asr-arabestrq` (Paper 3). Left empty, Paper 3 shows as unavailable and the Paper 2 models still work |

Optional, for the AI explanation (one provider is enough; leave them all empty to turn the feature off):

| Provider | Variables |
|---|---|
| Any OpenAI-compatible API, e.g. SovereignEG's Qwen | `OPENAI_API_KEY`, `OPENAI_BASE_URL=https://backend.sovereigneg.com/v1`, `OPENAI_MODEL=<model name>`, `LLM_NAME=<name shown on the site>` |
| OpenAI (the paper's GPT-4o) | `OPENAI_API_KEY` |
| Google Gemini | `GEMINI_API_KEY` (a free key from aistudio.google.com) |

Save with Ctrl+O, Enter, Ctrl+X. The file is readable only by root and `deploy`, and it never leaves the server.

## 5. Let GitHub Actions deploy

On your PC, make a key that only GitHub uses to log in to the server:

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\tilawa_deploy -N '""' -C github-actions
Get-Content $HOME\.ssh\tilawa_deploy.pub
```

Copy the printed line, then on the server:

```bash
echo "<paste the line here>" | sudo tee -a /home/deploy/.ssh/authorized_keys
```

Add the three repository secrets, on GitHub under **Settings → Secrets and variables → Actions → New repository
secret**, or with the CLI from the repository folder:

```powershell
gh secret set SSH_HOST --body "<vm-ip>"
gh secret set SSH_USER --body "deploy"
Get-Content $HOME\.ssh\tilawa_deploy -Raw | gh secret set SSH_KEY
```

## 6. Deploy

Open **Actions → build-and-deploy → Run workflow**, or push any commit to `main`. The first run takes 10-15 minutes
(torch and the other packages go into the image); later runs reuse the cache. When it is green:

- open `https://<your-domain>`. The first check of each model loads it, which takes up to a minute. Models are kept
  in a Docker volume, so restarts do not download them again.
- `https://<your-domain>/api/health` lists the enabled and loaded models and the explanation model.

## Day to day

On the server, in `/opt/tilawa`:

| Task | Command |
|---|---|
| See logs | `sudo docker compose logs -f app` (or `caddy`) |
| Restart after editing `.env` | `sudo docker compose up -d` |
| Status | `sudo docker compose ps` |
| Memory | `free -h` |
| Stop the site | `sudo docker compose down` |

To redeploy, push to `main`.

To save credit while nobody needs the site, **Stop** the VM in the portal: a stopped (deallocated) VM costs only its
disk, a few cents a day. With a static IP (step 2) it comes back at the same address; otherwise update the DNS records
and `SSH_HOST`. After grading, **Delete** the VM and its resource group to stop all charges; the domain stays yours
for the year.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| VM creation fails with `RequestDisallowedByAzure` | The region is not allowed for student subscriptions. Pick another one (step 2). |
| `ssh` says "UNPROTECTED PRIVATE KEY FILE" | Run the `icacls` command in step 4. |
| Browser shows a certificate error | DNS did not point at the server when Caddy started. Check `nslookup`, then `sudo docker compose restart caddy`. |
| Site does not load at all | Ports 80/443 are closed in the VM's **Networking** rules (step 2). |
| Deploy job says "Server secrets not set" | Add `SSH_HOST`, `SSH_USER`, `SSH_KEY` (step 5), then re-run the workflow. |
| Deploy fails with "Permission denied (publickey)" | The public key is not in `/home/deploy/.ssh/authorized_keys`, or `SSH_KEY` is not the whole private key file. |
| Paper 3 shows "Could not load the model" | `HF_TOKEN` is empty or the account cannot read `Mihos/arabic-asr-arabestrq`. Fix `.env`, then `sudo docker compose up -d`. |
| The app restarts while loading a model | Out of memory: set `MAX_LOADED=1`, drop `p2-turbo`, or resize to an 8 GB VM. |
| Checks are slow | The VM has no GPU. Whisper small takes 6-9 s on 2 vCPU; turn off "alternative transcripts" (about twice as slow) or resize. |
| Microphone does not work | Browsers allow the microphone only over HTTPS; use the `https://` address. |

## Other hosts

The same stack runs on any Ubuntu VM with a public IP (DigitalOcean, Hetzner, Google Cloud): create the VM, then follow
steps 3-6 with that provider's login user instead of `azureuser`. The Hugging Face Space route (`deploy_space.py`) also
works, but Docker Spaces need a Hugging Face PRO subscription.
