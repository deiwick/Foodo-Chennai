# 🍲 Foodo-Chennai: Zero-Cost Hyper-Local Surplus Food Rescue Platform

[![CI](https://github.com/deiwick/Foodo-Chennai/actions/workflows/ci.yml/badge.svg)](https://github.com/deiwick/Foodo-Chennai/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/Vitest-17%2F17%20Passed-brightgreen)](tests/)
[![Tech Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20TypeScript%20%7C%20Express-blue)]()
[![Database](https://img.shields.io/badge/Database-Supabase%20%7C%20PostGIS-orange)]()
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Hosting](https://img.shields.io/badge/Deployment-100%25%20Free%20Tier-success)]()

**Foodo-Chennai** (FeedChennai) is an automated, zero-cost, hyper-local surplus food rescue platform tailored specifically for **Chennai, Tamil Nadu**. It connects surplus food from wedding banquet halls (*kalyana mandapams*), caterers, corporate dining facilities, and restaurants to verified NGOs, orphanages, and community kitchens within a **5-kilometer PostGIS radius** via WhatsApp, enforcing strict Food Safety and Standards Authority of India (**FSSAI**) rules.

---

## 🏛️ System Architecture

```text
       [DONOR: Wedding / Caterer]               [NGO / Volunteer Shelter]
                  │                                         ▲
         WhatsApp (Meta Cloud API)                 WhatsApp (Meta Cloud API)
                  │                                         │
                  ▼                                         ▼
         ┌─────────────────────────────────────────────────────────┐
         │              Foodo-Chennai Express API / Webhook        │
         └──────────────────────────┬──────────────────────────────┘
                                    │
    ┌────────────────────┬──────────┴──────────┬────────────────────┐
    ▼                    ▼                     ▼                    ▼
┌──────────────────┐ ┌──────────────────┐ ┌───────────────────┐ ┌───────────────────┐
│ FSSAI Rule Engine│ │ PostGIS Matching │ │ Atomic Lock-In    │ │ Impact Calculator │
│ • 3-hr Lifespan  │ │ • ST_DWithin 5km │ │ • SELECT FOR      │ │ • CO2e Avoidance  │
│ • <60m Compost   │ │ • Top 5 Closest  │ │   UPDATE          │ │ • Water Conserved │
│   Rerouting      │ │ • GCC Bio Hubs   │ │ • 4-Digit OTP     │ │ • Food Diverted   │
└──────────────────┘ └──────────────────┘ └───────────────────┘ └───────────────────┘
                                    │
               ┌────────────────────┴────────────────────┐
               ▼                                         ▼
     ┌────────────────────────┐                ┌───────────────────┐
     │  Supabase (PostgreSQL) │                │  Interactive Web  │
     │  • PostGIS Spatials    │                │  Simulator & Map  │
     │  • Audits & Locks      │                │  (Leaflet View)   │
     └────────────────────────┘                └───────────────────┘
```

---

## ✨ Key Features & Technical Highlights

1. **FSSAI 2–3 Hour Safety Rule Engine**:
   - Cooked food must be distributed within **3 hours** of preparation:
     $$\text{Safety Expiry} = \text{prep\_timestamp} + 3\text{ hours}$$
   - Mandatory **60-Minute Transit Buffer**: If $(\text{Safety Expiry} - \text{Current Time}) < 60\text{ minutes}$, the platform automatically rejects the listing for human consumption.
   - **Zero-Waste Composting & Bio-Gas Reroute**: Automatically routes rejected food to the nearest Greater Chennai Corporation (GCC) facility:
     - 📍 **Koyambedu Wholesale Market Bio-Methanation Plant** (West Chennai)
     - 📍 **Madhavaram Bio-CNG Resource Recovery Facility** (North Chennai)
     - 📍 **Perungudi Decentralized Composting & Bio-Energy Plant** (South / OMR)
     - 📍 **Kodungaiyur Solid Waste Processing Plant** (North-East Chennai)

2. **PostGIS Spatial Radius Matching (5 km)**:
   - Evaluates spherical geography distance using PostGIS `ST_DWithin(ngo.location, donation.location, 5000)`.
   - Broadcasts WhatsApp alert messages to the **Top 5 closest verified NGOs**, sorted by distance ascending.

3. **Atomic Double-Booking Prevention**:
   - Multiple NGOs might click `[ACCEPT]` or reply `1` simultaneously.
   - Solved using PostgreSQL row-level locks (`SELECT FOR UPDATE`). The first responder wins; subsequent claims receive an instant notification that the food has already been claimed.

4. **Secure 4-Digit OTP Verification**:
   - Upon donation creation, a unique 4-digit OTP is generated.
   - NGO volunteers quote or enter this OTP upon physical handoff at the venue to transition the status to `DELIVERED`.

5. **Turn-by-Turn Routing & Directions**:
   - Generates Google Maps and OpenStreetMap deep links for collection drivers, estimating travel time through Chennai urban traffic.

6. **Environmental Impact & Carbon Offset Metrics**:
   - Quantifies meals rescued, food weight diverted (kg), $CO_2$ equivalent emissions prevented ($2.5\text{ kg } CO_2e / \text{ kg food}$), and agricultural freshwater conserved.

7. **Production Rate Limiting & Zero-Cost Architecture**:
   - Built-in token-bucket rate limiter protecting public webhook and API endpoints from spam and DDoS.
   - 100% compatible with free tiers: Supabase, Render, GitHub Actions, Meta WhatsApp Cloud API (1,000 free service conversations/month).

---

## 📍 Pre-Seeded Chennai Localities & NGOs

The platform includes seed data for 10 prominent Chennai localities:

| # | Locality | Coordinates | Seeded NGO / Donor |
|---|---|---|---|
| 1 | **T. Nagar** (Thyagaraya Nagar) | `13.0418, 80.2341` | Annam Hunger Relief / Murugan Caterers |
| 2 | **Saidapet** | `13.0213, 80.2231` | Karunai Shelter Foundation |
| 3 | **Kodambakkam** | `13.0519, 80.2227` | Chennai Food Rescue Squad |
| 4 | **Guindy** | `13.0067, 80.2026` | Youth Brigade Food Runners |
| 5 | **Velachery** | `12.9815, 80.2180` | Akshaya Patram Velachery Trust |
| 6 | **Adyar** | `13.0064, 80.2575` | Adyar Child & Community Care |
| 7 | **Anna Nagar** | `13.0850, 80.2101` | Uthavum Karangal Anna Nagar |
| 8 | **Koyambedu** | `13.0732, 80.1937` | Koyambedu Daily Bread Mission |
| 9 | **OMR Sholinganallur** | `12.9010, 80.2279` | OMR Tech Corridor Food Network |
| 10 | **ECR Neelankarai** | `12.9492, 80.2547` | Coastal Hope Mission ECR |

---

## 💬 WhatsApp Bot Flow

```text
DONOR CONVERSATION:
  1. Trigger: Texts "SURPLUS" or taps [Share Food]
  2. Step 1: "Enter food details" (e.g., "75 plates Veg Biryani")
  3. Step 2: "When was the food prepared?" [1: Just Now | 2: 1h Ago | 3: 2h Ago | 4: >2.5h Ago]
  4. Step 3: Shares WhatsApp Live Location or types "T. Nagar"
  5. Step 4: FSSAI hygiene self-declaration -> Replies "YES"
  6. Action: 4-digit OTP generated, batch stored, broadcasted to closest 5 verified NGOs

NGO CONVERSATION:
  1. Alert: "🚨 75 Servings Veg Biryani within 1.6km (T. Nagar). Expires in 2h 30m. Reply 1 or ACCEPT to claim."
  2. Reply "ACCEPT" -> Atomic lock claims batch
  3. Receives donor phone number, address, and Google Maps navigation link
  4. On arrival: Enters "OTP <code >" -> Status marked as DELIVERED
```

---

## 📡 REST API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Server health check and city metadata |
| `GET` | `/api/ready` | Readiness probe (DB status, cache size) |
| `GET` | `/api/donations` | List active food rescue listings |
| `POST` | `/api/donations` | Create new donation listing with FSSAI verification |
| `POST` | `/api/donations/:id/claim` | Atomic claim endpoint (`SELECT FOR UPDATE`) |
| `POST` | `/api/donations/:id/verify-otp` | Verify 4-digit handoff OTP |
| `GET` | `/api/analytics/impact` | Real-time carbon, food, and water impact metrics |
| `POST` | `/api/routing/estimate` | Driving distance, ETA, and turn-by-turn links |
| `GET` | `/api/compost-hubs` | List Chennai bio-methanation and composting facilities |
| `GET` | `/webhooks/whatsapp` | Meta Cloud API webhook verification challenge |
| `POST` | `/webhooks/whatsapp` | Meta Cloud API incoming message handler |
| `POST` | `/webhooks/simulator` | Testing simulator webhook endpoint |
| `POST` | `/api/cron/safety-timeout` | Automated FSSAI sweep rerouting expired food |

---

## 🚀 Quick Start (Local Development)

### 1. Clone & Install
```bash
git clone https://github.com/deiwick/Foodo-Chennai.git
cd Foodo-Chennai
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(No database credentials required for local testing — built-in in-memory PostGIS simulator runs out-of-the-box!)*

### 3. Start Development Server
```bash
npm run dev
```

Visit the interactive dashboard at **`http://localhost:8080`** (or configured `PORT`).

---

## 🧪 Automated Test Suite (100% Passed)

Run the test suite:
```bash
npm test
```

Test Results:
```text
 ✓ tests/impact.test.ts (1 test)
 ✓ tests/routing.test.ts (2 tests)
 ✓ tests/fssai.test.ts (6 tests)
 ✓ tests/matching.test.ts (3 tests)
 ✓ tests/concurrency.test.ts (3 tests)
 ✓ tests/whatsapp_bot.test.ts (2 tests)

 Test Files  6 passed (6)
      Tests  17 passed (17)
```

---

## 🌐 100% Free-Tier Deployment Guide

### 1. Database (Supabase PostgreSQL + PostGIS)
1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase SQL Editor, run [`src/db/migrations/001_initial_schema.sql`](src/db/migrations/001_initial_schema.sql).
3. Copy your project connection string into `DATABASE_URL` in `.env`.

### 2. Webhook Hosting (Render.com)
1. Push your repository to GitHub.
2. Link your repo to [Render](https://render.com) as a **Free Web Service**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variables**: Add `DATABASE_URL`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`.

### 3. WhatsApp Meta Cloud API
1. In the [Meta App Dashboard](https://developers.facebook.com):
   - **Callback URL**: `https://your-app.onrender.com/webhooks/whatsapp`
   - **Verify Token**: `feedchennai_verify_token_2026`
   - **Webhook Fields**: Check `messages`.

### 4. Automated Safety Cron
- The included [`.github/workflows/safety_timeout.yml`](.github/workflows/safety_timeout.yml) runs every 15 minutes, pinging `/api/cron/safety-timeout` to automatically transition expired listings to composting.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

Developed with 💚 for **Chennai, Tamil Nadu**.
