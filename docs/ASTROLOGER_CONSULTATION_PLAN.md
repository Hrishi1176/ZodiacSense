# Astrologer Subscriptions, Flexible-Duration Consultations (15m–2h), Live Chat & Video Plan

> **Core Strategy:** Keep all AI features (**Birth Chart, Marriage Bichar, Palm Reading, Horoscope, AI Chat**) **100% free forever** to attract a large user base at near-zero CAC. Keep **base subscription plans minimal** for both Users and Astrologers so onboarding volume is high, let **Users choose exact consultation duration (`15 min` to `2 hours`)**, cap **Astrologer plans by Daily/Monthly User count** (with **Daily User Top-Ups**), and run a **smooth LiveKit Video + Ably Chat MVP** that migrates seamlessly to your own **VPS** at scale.

---

## 1. Dual Minimal-Base Subscription & Top-Up Model

### 1.1 User Plans & Duration Top-Ups (Low Entry Price → High Volume)
Users select **how much time they want** before every session (`15`, `30`, `45`, `60`, `90`, or `120` minutes — **minimum `15 min`, maximum `2 hours`**):

| User Plan | Monthly Price | Included Monthly Benefit | After Limit Exceeded |
|---|---|---|---|
| **Free AI Seeker** | `₹0` | Unlimited/daily-quota AI readings + `0` human mins | Pay per chosen duration (`15m–120m` Top-Up anytime) |
| **Basic Seeker** | **`₹49/mo`** | **`15 mins` Live Chat** + 10% off extra Top-Ups | Buy **Time Top-Up** (`15m`, `30m`, `60m`, `120m`) |
| **Seeker Plus** | **`₹149/mo`** | **`30 mins` Chat + `15 mins` Video** + 15% off Top-Ups | Buy **Time Top-Up** (`15m`, `30m`, `60m`, `120m`) |

**Minimal User Time Top-Up Menu (When Subscription Minutes Are Used Up):**
- **Live Chat (`~₹4.5–5/min`):** `15 min = ₹79` | `30 min = ₹149` | `45 min = ₹219` | `60 min = ₹279` | `90 min = ₹399` | `120 min = ₹499`
- **Live Video (`~₹7.5–8.5/min`):** `15 min = ₹129` | `30 min = ₹249` | `45 min = ₹349` | `60 min = ₹449` | `90 min = ₹649` | `120 min = ₹849`
*(Subscribers get 10%–15% off Top-Up prices, making the `₹49/mo` minimal base plan an easy impulse upgrade.)*

---

### 1.2 Astrologer Plans & Daily User Top-Ups (User-Count Based, NOT Time-Based)
- **User sets the consultation duration (`15m–120m`), NOT the astrologer.**
- Astrologer subscriptions strictly control **how many Users (consultations) they can accept per day and per month**.
- **Astrologer Top-Up adds extra Daily Users ONLY** when today's daily quota is reached.

| Astrologer Plan | Monthly SaaS Fee | Daily User Limit | Monthly User Cap | When Daily Limit Is Reached |
|---|---|---|---|---|
| **Starter Acharya** | **`₹99/mo`** *(Minimal Base)* | **`3` Users / day** | `45` Users / month | Buy **Daily User Top-Up** (`+2 users = ₹29`, `+5 = ₹59`, `+10 = ₹99`) |
| **Growth Pro** | **`₹299/mo`** | **`8` Users / day** | `150` Users / month | Buy **Daily User Top-Up** (`+2 users = ₹29`, `+5 = ₹59`, `+10 = ₹99`) |
| **Master Studio** | **`₹699/mo`** | **`18` Users / day** | `400` Users / month | Buy **Daily User Top-Up** (`+2 users = ₹29`, `+5 = ₹59`, `+10 = ₹99`) |

> **Why this scales cleanly:** Low `₹99/mo` entry removes friction so 100+ verified astrologers join quickly. High-performing astrologers happily buy `₹29–₹99` Daily User Top-Ups on busy days (festivals, Mondays/Fridays, marriage season), generating high-margin SaaS + Top-Up profit on top of session commissions.

---

## 2. Revenue Split & Daily / Monthly Income Calculations

### 2.1 Per-Session Unit Economics (`75% Astrologer / 25% Platform` Commission)
Assumptions:
- Razorpay / Stripe payment gateway fee: **2%** of gross booking.
- Video infra cost: **LiveKit Cloud MVP `~₹0.40/min`** (2 participants total) → drops to **`~₹0.05/min` on Self-Hosted VPS**. Chat infra cost: **`< ₹1/session`**.

| Consultation Choice | User Pays (Gross) | Gateway (2%) | Video/Chat Infra (MVP) | **Astrologer Earns (75%)** | **Platform Net Profit (after costs)** |
|---|---:|---:|---:|---:|---:|
| **15 min Chat** | `₹180` | `₹3.6` | `₹0.5` | **`₹135.0`** | **`₹40.9`** (~22.7%) |
| **30 min Chat** | `₹349` | `₹7.0` | `₹0.5` | **`₹261.8`** | **`₹79.7`** (~22.8%) |
| **60 min Chat** | `₹649` | `₹13.0` | `₹1.0` | **`₹486.8`** | **`₹148.2`** (~22.8%) |
| **15 min Video** | `₹270` | `₹5.4` | `₹6.0` | **`₹202.5`** | **`₹56.1`** (~20.8%) |
| **30 min Video** | `₹499` | `₹10.0` | `₹12.0` | **`₹374.3`** | **`₹102.7`** (~20.6%) |
| **60 min Video** | `₹949` | `₹19.0` | `₹24.0` | **`₹711.8`** | **`₹194.2`** (~20.5%) |
| **120 min (2h) Video** | `₹1,799` | `₹36.0` | `₹48.0` | **`₹1,349.3`** | **`₹365.7`** (~20.3%) |

*(On VPS later, `60 min Video` infra drops from `₹24` to `~₹3`, raising platform net profit from `₹194.2` to `~₹215.2` per session.)*

---

### 2.2 Single Astrologer Daily & Monthly Income Projection
Assume an average user picks **~30 min blend** (60% Chat @ `₹349`, 40% Video @ `₹499` → blended average `₹409` gross, **`₹307` astrologer earning per user**, **`₹89` platform net profit per user**):

| Astrologer Tier | Users / Day | Active Days / Mo | Monthly Users | **Astrologer Gross / Day** | **Astrologer Monthly Net** *(after plan fee)* | **Platform Commission / Mo** | **Plan + Top-Ups / Mo** | **Total Platform Profit / Astrologer / Mo** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Starter (`₹199/mo`)** | `2.5` avg | `20` | `50` *(uses 1 top-up)* | `₹768 / day` | **`₹15,102 / mo`** | `₹4,450` | `₹248` (`₹199` + 1 top-up) | **`₹4,698 / mo`** |
| **Growth Pro (`₹599/mo`)** | `6` avg | `24` | `144` | `₹1,842 / day` | **`₹43,609 / mo`** | `₹12,816` | `₹737` (`₹599` + 2 top-ups) | **`₹13,553 / mo`** |
| **Master (`₹1,299/mo`)** | `14` avg | `26` | `364` | `₹4,298 / day` | **`₹1,10,449 / mo`** | `₹32,396` | `₹1,695` (`₹1,299` + 4 top-ups) | **`₹34,091 / mo`** |

---

### 2.3 Platform Daily & Monthly Profit Scenarios (All 4 Revenue Engines Combined)

#### Scenario A — Early MVP (`30 Active Astrologers`: 20 Starter + 8 Pro + 2 Master + `1,000` Paid Basic/Plus Users)
- **Consultation Net Profit:** `20×₹4,450 + 8×₹12,816 + 2×₹32,396` = **`₹2,56,320 / mo`**
- **Astrologer Subscriptions + Daily Top-Ups:** `20×₹248 + 8×₹737 + 2×₹1,695` = **`₹14,246 / mo`**
- **User Subscriptions (`700 Basic @ ₹99` + `300 Plus @ ₹299`, net ~35% after included-min payouts):** **`~₹55,650 / mo`**
- **Total MVP Monthly Net Profit:** **`~₹3,26,216 / month`** (**`~₹10,874 / day`**)

#### Scenario B — Growth Scale (`150 Active Astrologers` on Self-Hosted VPS + `6,000` Paid Subscribers)
- **Consultation Net Profit (with VPS lower media cost ~₹96/user):** `~5×` volume → **`~₹13,80,000 / mo`**
- **Astrologer Subscriptions + Daily User Top-Ups:** **`~₹75,000 / mo`**
- **User Subscriptions (`4,200 Basic` + `1,800 Plus` net margin):** **`~₹3,34,000 / mo`**
- **Total Growth Monthly Net Profit:** **`~₹17,89,000 / month`** (**`~₹59,630 / day`**)

---

## 3. Smooth Video Call & Live Chat Architecture (MVP → VPS Scale)

### 3.1 Why **LiveKit Cloud (MVP)** → **LiveKit Self-Hosted on VPS (Scale)**
The biggest architectural risk in video apps is rebuilding media code when moving off cloud SaaS. **LiveKit** solves this cleanly because **LiveKit Cloud and LiveKit Open-Source Server share the exact same SDK, token format, and webhook API**:

| Phase | Infrastructure | Migration Effort |
|---|---|---|
| **MVP (Vercel + LiveKit Cloud)** | Next.js API route mints JWT via `livekit-server-sdk`; frontend uses `@livekit/components-react`; `wss://*.livekit.cloud` handles SFU, TURN/STUN, and adaptive simulcast. | Zero server ops; generous free tier to launch immediately. |
| **Scale (Your Own VPS)** | Spin up **LiveKit Server (`livekit/livekit-server`) + Redis + Coturn** via Docker on a 4–8 vCPU VPS (Hetzner/DigitalOcean/AWS). | **Change 3 `.env` variables only** (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`) — **0 UI or API code rewrites**. |

### 3.2 Smooth Video Experience Design (15m–120m Sessions)
1. **Pre-Call Device & Network Check (10 seconds before room opens):** Auto-verify mic/camera permissions + signal strength so session time isn't wasted debugging hardware.
2. **Adaptive Video + Simulcast:** Automatically steps down from `720p` → `360p` on congested Indian 4G networks instead of freezing.
3. **1-Tap Audio-Only Toggle:** If bandwidth drops severely, either side toggles camera off without ending the session.
4. **Collapsible Shared Chart / Palm Drawer:** Video sits Picture-in-Picture while user & astrologer view the same Zodiac Wheel, Ashtakoot table, or Palm lines.
5. **Exact Duration Timer + 5-Min Grace Buffer:** Room token TTL = `selectedMinutes + 5 min`. Soft alerts appear at **5 min remaining** and **1 min remaining**, with an optional **"+15m / +30m Extension Top-Up"** if both confirm.

### 3.3 Live Chat MVP Approach (**Ably + MongoDB**)
- **Real-Time Transport:** **Ably** (or Pusher) handles instant message push, typing indicators, online/busy presence, and incoming consultation request ringtones (essential on Vercel Serverless).
- **Persistence & Safety:** Every message passes through `POST /api/consultations/[id]/messages`:
  1. Verifies session is `active` and within booked window.
  2. Strips phone numbers, WhatsApp links, emails, and personal UPI IDs (anti-bypass filter).
  3. Saves to MongoDB `ConsultationMessage` (so mobile reconnects never lose history).
  4. Publishes to Ably channel `consultation:{sessionId}`.
- **Voice Notes for Low-Literacy Accessibility:** Built-in mic button lets users send 30-second audio messages instead of typing.

---

## 4. Core Technical Flows & MongoDB Models

### 4.1 Atomic Reservation Flow (Zero Race Conditions)
1. **User Picks Duration (`15 | 30 | 45 | 60 | 90 | 120` min) & Mode (`chat | video`).**
2. **Pre-Flight Check:**
   - Verify User has `>= durationMinutes` in `UserSubscription` / `topupMinutesBalance` (or complete Razorpay/Stripe checkout for that duration).
   - Atomically check & increment Astrologer daily + monthly user counts:
     `AstrologerSubscription.findOneAndUpdate({ astrologerId, dailyUsersUsed < (dailyLimit + dailyTopupUsers), monthlyUsersUsed < (monthlyLimit + dailyTopupUsers) }, { $inc: { dailyUsersUsed: 1, monthlyUsersUsed: 1 } })`.
3. **20-Second Astrologer Accept Window:**
   - If accepted → room opens (`status: 'active'`, `endsAt = now + durationMinutes`).
   - If declined/missed OR astrologer doesn't join within 5 minutes → atomic refund (`dailyUsersUsed - 1` for astrologer, full minutes/amount refunded to user).

### 4.2 Proposed MongoDB Collections
- `UserPlanSubscription`: `userId`, `planCode` (`free | basic_99 | plus_299`), `includedMinutesRemaining`, `topupMinutesBalance`, `renewsAt`.
- `AstrologerProfile`: `userId`, `languages[]`, `specialties[]`, `kycStatus`, `isOnline`, `ratingAvg`.
- `AstrologerPlanQuota`: `astrologerId`, `planCode` (`starter_199 | pro_599 | master_1299`), `dayKey` (`YYYY-MM-DD` IST), `dailyUsersLimit`, `dailyUsersUsed`, `dailyTopupUsersAdded`, `monthKey` (`YYYY-MM`), `monthlyUsersLimit`, `monthlyUsersUsed`.
- `ConsultationSession`: `userId`, `astrologerId`, `mode` (`chat | video`), `durationMinutes` (`15..120`), `readingId`, `grossAmountPaise`, `platformFeePaise`, `astrologerEarningPaise`, `livekitRoomName`, `status`, `startedAt`, `endsAt`.
- `ConsultationMessage`: `sessionId`, `senderId`, `type` (`text | audio | chart_ref`), `body`, `mediaUrl`, `createdAt`.
- `BillingLedger`: idempotent Razorpay/Stripe records (`user_sub`, `user_time_topup`, `astro_sub`, `astro_daily_topup`, `payout`, `refund`).

---

## 5. Phased Implementation Roadmap

- **Phase 1A — Minimal Subscriptions + Hourly/Daily Quotas + Live Chat MVP:**
  - User (`₹0 / ₹99 / ₹299`) & Astrologer (`₹199 / ₹599 / ₹1,299`) plans + User Time Top-Ups (`15m–120m`) + Astrologer Daily User Top-Ups (`+2 / +5` users/day).
  - Razorpay/Stripe checkout & webhooks + **Ably + MongoDB Live Chat** (with voice notes & auto-attached Kundali/Palm reading).
- **Phase 1B — Smooth LiveKit Video Consultation MVP:**
  - `livekit-server-sdk` token endpoint + `@livekit/components-react` mobile room, pre-call device check, 1-tap Audio-Only fallback, collapsible chart drawer, and `5m / 1m` extension prompt.
- **Phase 2 — VPS Migration & Scale:**
  - Deploy open-source **LiveKit Server + Redis + Coturn** on dedicated VPS and switch env vars to cut video bandwidth costs by `~80%+`, plus scheduled booking slots and automated `T+7` astrologer payouts.
