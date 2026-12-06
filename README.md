# WebDent

Web application for a private dental clinic: patient appointments, electronic dental records with X-ray images, and billing for provided services.

Roles: clinic owner, administrator, doctor.

## Stack

- Backend: NestJS, TypeScript, PostgreSQL, Prisma
- Frontend: Next.js, React
- Deployment: Docker Compose, nginx

## Local development

```sh
docker compose up -d
cp .env.example apps/api/.env
npm ci
npm exec -w @webdent/api -- prisma migrate deploy
npm run seed -w @webdent/api   # demo clinic: owner@demo.webdent / demo-password
```
