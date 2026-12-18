# Run MedFind on a new PC

Commands for Windows PowerShell. Everything below uses a **local** database with fake seed data. Never run `npm run seed` against the team's Atlas database: it deletes the collections first.

## 1. Install once

- Git
- Node.js 20 or newer
- MongoDB Community Server 7 or newer, plus `mongosh`

## 2. Get the code

```powershell
git clone https://github.com/azrafi/medFIND-showcase.git
cd medFIND-showcase\backend
npm install
Copy-Item .env.example .env
```

## 3. Start MongoDB as a replica set

Collecting a reservation, paying online and writing a review use MongoDB transactions, and transactions only work on a replica set. Start one in its own terminal and leave it open:

```powershell
New-Item -ItemType Directory -Force C:\data\rs0
mongod --replSet rs0 --port 27018 --bind_ip 127.0.0.1 --dbpath C:\data\rs0
```

If `mongod` is not found, use its full path, for example `& "C:\Program Files\MongoDB\Server\<version>\bin\mongod.exe"`.

The first time only, in another terminal:

```powershell
mongosh --port 27018 --eval "rs.initiate()"
```

## 4. Edit `backend/.env`

```
MONGODB_URI=mongodb://127.0.0.1:27018/medfind_showcase?replicaSet=rs0
JWT_SECRET=<a long random string>
```

Make a random secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Leave the Cloudinary values empty: uploaded images are then saved in `backend/uploads`.

Leave `EMAIL_MODE=log`: emails are then printed in the API console, including the links to verify an email or reset a password, and nothing is sent. To send real emails, see [docs/features/email_notifications.md](docs/features/email_notifications.md).

To try online payment, set `STRIPE_SECRET_KEY` to the secret key of a Stripe **test** account (`sk_test_...`). Without it everything else works. `FRONTEND_URL` and `APP_BASE_URL` must be the same value. See [docs/features/online_payment.md](docs/features/online_payment.md) for the setup and test cards.

## 5. Fill the database and start the API

```powershell
npm run seed
npm start
```

Check http://localhost:5000/api/health. It should say the database is connected and list 13 features.

## 6. Start the website (second terminal)

```powershell
cd medFIND-showcase\frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173.

## Demo accounts

All are fake and use the password `DemoPass-123`.

| Email | Role |
|---|---|
| admin@example.test | Admin |
| owner@example.test | Owner of Demo Pharmacy |
| patient@example.test | Patient |
| pending.owner@example.test | Owner with a Pending pharmacy |
| rejected.owner@example.test | Owner with a Rejected pharmacy |
| new.owner@example.test | Owner with no pharmacy yet |
| nearby.b.owner@example.test | Owner of Nearby Demo Pharmacy B (2 resolved complaints) |

To reset everything to the starting data, stop the API and run `npm run seed` again.

## Common problems

| Problem | Fix |
|---|---|
| `Transaction numbers are only allowed on a replica set` | MongoDB is not running as a replica set: redo step 3 and check `MONGODB_URI` ends with `?replicaSet=rs0` |
| `EADDRINUSE :5000` | Another API is already running; close it |
| `Online payment is not configured` or `Payment gateway error: Invalid API Key` | Set `STRIPE_SECRET_KEY` to a Stripe test key and restart the API |
| Website says it cannot reach the server | Start the API first (step 5) |
| `Cannot find module ...` | Run `npm install` in that folder again |
