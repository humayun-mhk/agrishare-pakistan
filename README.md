<div align="center">

# 🌾 AgriShare

### Rent the right equipment. Grow with confidence.

An agricultural equipment rental marketplace connecting farmers with machinery owners across Pakistan.

<p>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white">
  <img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white">
  <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white">
  <img alt="Live on AWS" src="https://img.shields.io/badge/status-live%20on%20AWS-green">
</p>

[Features](#features) · [Architecture](#architecture) · [Run locally](#run-locally) · [Testing](#testing) · [Documentation](#documentation)

</div>

---

## About

Farmers often need tractors, harvesters, pumps and other machinery for only part of a season. AgriShare helps them find nearby equipment to rent, while giving owners a way to earn from machinery between jobs.

This repository contains a responsive React marketplace and a FastAPI backend. Development defaults to a local JSON data store. A DynamoDB adapter, local DynamoDB setup, S3 image storage, and AWS deployment assets are included for continued development.

> **Deployment status:** AgriShare is live on AWS at https://d3481yav5clerh.cloudfront.net
> (Amazon CloudFront edge with HTTPS in front of an EC2 instance running Nginx and the
> FastAPI backend, Amazon DynamoDB for data, a private Amazon S3 bucket for images, an IAM
> instance role, Amazon CloudWatch logs/metrics and an Amazon SNS topic, in a dedicated VPC
> in us-east-1 with no SSH open).

## Locations and demo owner accounts

Equipment is listed in five locations: **Mardan, Swabi, Katlang, Peshawar and Buner**.
Four seeded owner accounts each list the full eight-item catalog (32 listings), every item
with a real photo of that item from `public/assets/equipment/`:

| Owner | Email | City |
| --- | --- | --- |
| Ahmed Khan | ahmed.khan@agrishare.pk | Mardan |
| Bilal Ahmad | bilal.ahmad@agrishare.pk | Swabi |
| Usman Ali | usman.ali@agrishare.pk | Peshawar |
| Hamza Khan | hamza.khan@agrishare.pk | Buner |

The shared account password is shared separately and is never committed to this repository.
Seed or refresh the accounts and listings (idempotent, safe to re-run) with:

```
SEED_DEMO_PASSWORD='<password>' python backend/scripts/seed_accounts.py
```

## Features

### Marketplace

- Browse equipment by keyword, category, location, price and dates.
- View listing details, availability, specifications and ratings.
- Save favorite equipment to a signed-in account.
- Create and manage owner listings, including validated image uploads.

### Rentals and communication

- Request equipment for inclusive rental dates; the API calculates the rental duration and total.
- Approve, reject, cancel, start and complete rentals through validated status transitions.
- Reserve equipment by rental day to prevent conflicting approvals.
- Message the other rental participant through persistent chat with WebSocket updates.

### Account and payments

- Register as a farmer or equipment owner, sign in, update a profile and change a password.
- Use role-based authorization and resource ownership checks on backend routes.
- Try simulated Easypaisa or JazzCash outcomes, or select Cash on Pickup.
- Confirm cash receipt as the equipment owner; review equipment after a completed rental.
- Track in-app booking, payment, message and review notifications.

All payment flows are demonstrations. They do not connect to payment providers or transfer money, and they never request wallet PINs, OTPs or card details.

## Architecture

```mermaid
flowchart LR
  Browser[React app] -->|HTTPS / REST / WSS| Nginx[Nginx reverse proxy]
  Nginx --> Web[Vite production build]
  Nginx --> API[FastAPI]
  API --> Store[(Local JSON or DynamoDB)]
  API --> Images[(Local uploads or private S3)]
  API -. optional authorized endpoint .-> SNS[Amazon SNS]
  API --> Logs[Structured application logs]
  Logs -. optional agent .-> CW[CloudWatch Logs]
```

The React feature services call FastAPI when `VITE_API_BASE_URL` is configured. With that setting enabled, API failures are shown to the user; the app does not silently switch to mock storage. If the variable is blank, the original browser-based Phase 1 demo adapter is used.

The backend defaults to a persistent JSON repository. It can use DynamoDB Local or AWS DynamoDB through the same repository interface. DynamoDB list/search paths currently use bounded scans in places; the prepared GSIs are intended for a small semester-project dataset, not large-scale full-text search. WebSocket fan-out is single-process, so production runs one Uvicorn worker.

## Technology

| Area | Stack |
|---|---|
| Frontend | React 19, Vite 6, JavaScript, React Router, Tailwind CSS 3, Lucide |
| API | Python 3.12, FastAPI, Pydantic, Uvicorn, Boto3 |
| Authentication | JWT access tokens, rotated HttpOnly refresh cookie, PBKDF2 password hashes |
| Local persistence | Atomic JSON repository; optional DynamoDB Local |
| AWS deployment assets | EC2, DynamoDB, private S3, IAM, SNS, CloudWatch, EBS, VPC and Budgets |
| Web serving | Nginx, systemd, HTTPS configuration |

## Run locally

Requirements: Node.js 20+, npm, Python 3.12+, and PowerShell on Windows. For the optional DynamoDB Local setup, Docker Compose is also required.

### 1. Start the API

Open a terminal in the project folder:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

The default configuration stores records in `backend/data/agrishare.json` and uploaded files in `backend/data/uploads/`. The interactive API reference is at [http://localhost:8000/docs](http://localhost:8000/docs); the health endpoint is [http://localhost:8000/health](http://localhost:8000/health).

### 2. Start the frontend

Open a second terminal in the project folder:

```powershell
Copy-Item .env.example .env
npm ci
npm run dev
```

Open the Vite URL shown in the terminal, usually [http://localhost:5173](http://localhost:5173). The supplied `.env.example` enables API mode with `http://localhost:8000/api/v1`. Register separate farmer and owner accounts to try both sides of the rental flow.

**Frontend demo mode:** set `VITE_API_BASE_URL=` in the root `.env` file and restart Vite. Demo mode uses browser `localStorage`; its login buttons and data are not secure authentication or shared across browsers.

### Optional: DynamoDB Local

With Docker Compose installed, start the local database from the `backend` folder:

```powershell
docker compose up -d dynamodb-local
```

In `backend/.env`, set:

```dotenv
DATA_BACKEND=dynamodb
DYNAMODB_ENDPOINT_URL=http://localhost:8001
```

Then create any missing tables and indexes:

```powershell
python scripts/init_dynamodb.py --local
```

The initializer is idempotent and does not delete existing tables. To return to JSON storage, set `DATA_BACKEND=json` and restart the API.

## Testing

Run the frontend checks from the project folder:

```powershell
npm test
npm run build
```

Run the backend workflow tests from the `backend` folder:

```powershell
python -m pytest tests -q -p no:cacheprovider
```

The backend tests cover registration, authorization, equipment search, booking conflicts, payment retries, chat access, reviews, cash confirmation, notifications and JSON persistence. See [TEST_RESULTS.md](TEST_RESULTS.md) for the latest recorded results and untested areas.

## Project layout

```text
src/
  components/     Shared navigation, cards, forms, modal and status UI
  data/           Phase 1 demo equipment data
  hooks/          Authentication and favorites state
  layouts/        Public and signed-in page shells
  pages/          Marketplace, account, listing, booking and dashboard pages
  services/       Feature services and API/mock adapters
backend/
  app/            FastAPI config, security, repositories and routers
  deploy/         Nginx, systemd, IAM and CloudWatch configuration
  infrastructure/ CloudFormation template
  scripts/        DynamoDB setup, seed, health check and deployment helpers
  tests/          API and workflow tests
```

## Security and known limits

- Use a new, randomly generated `JWT_SECRET` for any non-local deployment. Never put private credentials in Vite variables or commit `.env` files.
- AWS image buckets are configured to remain private; uploads are size- and file-signature-validated. The EC2 design uses an instance role instead of long-lived AWS keys.
- SNS sends are disabled unless an administrator maps a user ID to an authorized endpoint ARN. External delivery and CloudWatch usage may incur charges.
- Registration email verification and password-reset email are not implemented. Passwords can be changed by an authenticated user.
- DynamoDB GSIs are provisioned, but some repository queries still scan tables. Use this version only for bounded demo data until those queries are moved to indexed access patterns.
- WebSocket connections are managed in memory and need one backend worker. Multi-instance scaling requires shared pub/sub.
- No real payments, production domain, TLS certificate or AWS deployment is configured.

## Documentation

- [API contract](API_CONTRACT.md)
- [AWS architecture](AWS_ARCHITECTURE.md)
- [Deployment guide and prerequisites](DEPLOYMENT.md)
- [Test results](TEST_RESULTS.md)

---

<div align="center">
Built for farmers and equipment owners in Pakistan · AgriShare
</div>
