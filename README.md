# AFS Solutions Backend

Node.js + TypeScript API with **Clerk**, **Razorpay**, **Drizzle ORM**, and **PostgreSQL**.

## Stack

- Express 5
- Clerk (`@clerk/express`) — auth, roles & permissions via **publicMetadata** + session JWT
- Razorpay — orders, payment verify, webhooks
- Drizzle ORM + `pg`
- PostgreSQL

## Setup

```bash
cd backend
cp .env.example .env
# Edit DATABASE_URL, Clerk keys, Razorpay keys

npm install
npm run db:push    # create tables
npm run dev
```

Server: `http://localhost:3001`

## Clerk session claims (required once in Dashboard)

1. [Clerk Dashboard](https://dashboard.clerk.com) → **Sessions** → **Customize session token**
2. Add claims:

```json
{
  "metadata": {
    "public": "{{user.public_metadata}}"
  }
}
```

Or map `role` and `permissions` directly from `public_metadata`.

Default metadata keys: `role`, `permissions` (see `src/lib/constants.ts`).

### Roles

`SUPER_ADMIN` | `ADMIN` | `STUDENT` | `USER`

### Permissions

`UPLOAD_FILE` | `DOWNLOAD_FILE`

New users get role `USER` via webhook; admins assign roles with the API below.

## API

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/upload/file` | Clerk + `UPLOAD_FILE` | Multipart field `file` |
| GET | `/download/file/:fileId` | Clerk + `DOWNLOAD_FILE` | Download file |
| GET | `/download/file` | Clerk + `DOWNLOAD_FILE` | List user's files |
| POST | `/clerk/assign-role` | SUPER_ADMIN, ADMIN | Body: `{ userId, role }` |
| POST | `/clerk/assign-permission` | SUPER_ADMIN, ADMIN | Body: `{ userId, permissions: [] }` |
| GET | `/clerk/me` | Clerk | Current role & permissions |
| GET | `/clerk-fresh-user-store-db` | Optional `x-polling-secret` | Sync Clerk users → DB |
| GET | `/razorpay-payment-process-store` | Optional `x-polling-secret` | Process pending payments |
| POST | `/razorpay-payment-process-store` | — | Verify & store payment after checkout |
| POST | `/razorpay/create-order` | Clerk | Create Razorpay order |
| POST | `/webhooks/clerk` | Svix signature | `user.created` / `user.updated` |
| POST | `/webhooks/razorpay` | — | Razorpay payment events |

## Web polling

Call on an interval (e.g. every 30s) from a cron job or internal worker:

```bash
curl -H "x-polling-secret: $POLLING_SECRET" http://localhost:3001/clerk-fresh-user-store-db
curl -H "x-polling-secret: $POLLING_SECRET" http://localhost:3001/razorpay-payment-process-store
```

## First super admin

After your user exists in Clerk, set metadata in Clerk Dashboard or call (with a bootstrap secret / manual script):

```bash
# Use Clerk Dashboard → Users → Public metadata:
# { "role": "SUPER_ADMIN", "permissions": ["UPLOAD_FILE", "DOWNLOAD_FILE"] }
```

Then use `POST /clerk/assign-role` for other users.
