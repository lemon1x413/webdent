# WebDent

Web application for a private dental clinic: patient appointments, electronic dental records with X-ray images, and billing for provided services.

Roles: clinic owner, administrator, doctor.

## Stack

- Backend: NestJS, TypeScript, PostgreSQL, Prisma
- Frontend: Next.js, React, next-intl
- Deployment: Docker Compose, nginx, Let's Encrypt

```
apps/api      NestJS API (/api/...), Prisma schema and migrations, e2e tests
apps/web      Next.js pages; interface texts in apps/web/messages/uk.json
deploy/       nginx config, certificate and backup scripts for the server
postman/      Postman collection of the main scenarios
```

## Local development

Needs Node.js 24 and Docker.

```sh
docker compose up -d                            # PostgreSQL on :5434, Mailpit on :8025
cp .env.example apps/api/.env
npm ci
npm exec -w @webdent/api -- prisma migrate deploy
npm run seed -w @webdent/api                    # demo clinic, see below
npm run start:dev -w @webdent/api               # API on http://localhost:3001
npm run dev -w @webdent/web                     # pages on http://localhost:3000
```

Open http://localhost:3000. Demo accounts, all with the password `demo-password`:

| Email                 | Role          |
| --------------------- | ------------- |
| `owner@demo.webdent`  | clinic owner  |
| `admin@demo.webdent`  | administrator |
| `doctor@demo.webdent` | doctor        |

Emails (password reset, clinic deletion) do not leave the machine: read them in Mailpit at http://localhost:8025.

## Checks

```sh
npm run lint
npm run format:check
npm test                    # unit tests
npm run test:e2e            # API tests on the local PostgreSQL (docker compose up -d first)
npx newman run postman/WebDent.postman_collection.json   # main scenarios, API must be running
```

The same checks run on every push in GitHub Actions (`.github/workflows/ci.yml`).

## Usage

- **Owner** registers the clinic at `/register`, adds administrators and doctors, sets each doctor's working hours, keeps the price list and the settings (data export, clinic deletion).
- **Administrator** keeps patient cards, books visits from the doctors' free time, moves and cancels them, and takes payments for finished visits.
- **Doctor** sees their own schedule, starts a visit, fills in the tooth chart, diagnosis and services, attaches X-ray images and finishes the visit; the bill then goes to the administrator.

## Languages

All interface texts and translated API errors are in `apps/web/messages/uk.json`. A new language is a copy of that file with the texts translated, for example `en.json`, and `LOCALE=en` in the environment of the web app (`deploy/.env` in production; rebuild the web image so it contains the new file); the code does not change.

## Production

A Linux server with Docker, a domain pointing to it, ports 80 and 443 open.

```sh
cp deploy/.env.example deploy/.env      # fill in the domain, passwords and SMTP
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
sh deploy/letsencrypt.sh issue          # the first real HTTPS certificate
```

Until the certificate is issued, nginx serves a temporary self-signed one. Database migrations run on every start before the API.

Daily jobs (`crontab -e`, from the repository folder, here `/opt/webdent`):

```
0 3 * * * cd /opt/webdent && sh deploy/backup.sh >> backups/backup.log 2>&1
0 4 * * * cd /opt/webdent && sh deploy/letsencrypt.sh renew
```

`deploy/backup.sh` keeps 7 days of database dumps and one current archive of the images in `backups/`; the commands to restore them are at the top of the script.
