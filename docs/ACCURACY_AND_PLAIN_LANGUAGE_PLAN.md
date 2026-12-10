# Deep End-to-End Plan: Top Accuracy & Everyday Plain-Language Comprehension

> **Goal:** Make ZodiacSense deliver **verified, astrologically authentic answers** at **$0 user cost** while making every screen, chart, compatibility match, palm scan, and advice card **immediately understandable to an everyday or uneducated user** in **English, Hindi, and Bengali**.

---

## Part A — End-to-End Plan for Top Astrological & Palmistry Accuracy

### A.1 Why Deterministic Compute + Grounded AI Beats Pure LLM Astrology
Large Language Models hallucinate planetary signs, reverse house counts, miscalculate Ashtakoot scores, and fail basic calendar math. ZodiacSense achieves top accuracy **without paid expensive frontier models** by strictly enforcing:
1. **100% CPU-Computed Ground Truth (`$0.00`):** Timezone/DST → Swiss Ephemeris (`sweph`) → Vedic Rule Engines / Gochara / MediaPipe 21-Landmark Metrics.
2. **Explanation-Only Prompts:** The AI never computes signs, houses, yogas, doshas, dates, or scores—it only explains pre-computed JSON.
3. **Real Two-Stage Verification:** Every generated output is checked both programmatically (numeric/sign consistency) and via a valid AI verifier tier before display.

---

### A.2 Exact Accuracy Fixes Across Every Pipeline Stage

#### 1. Input Capture & Birth Time Sensitivity
- **Unknown / Approximate Time Flag:** Add an optional *"I don't know exact birth time"* checkbox on `/birth-chart` and `/marriage-bichar` (and `/profile`).
  - When checked, set `timeAssumed: true`, compute Moon/Sun/Nakshatra at `12:00` local, lower Ascendant/House-dependent confidence scores (`~55%` vs `90%+`), and clearly tell the user in plain language: *"Because birth time is approximate, your Rising Sign (Lagna) is not fixed—your Moon Sign and life periods are still shown."*
- **Cuspal Ascendant Guard:** When computed Ascendant lies within `±1.0°` of a sign boundary (e.g., `29°15'` Aries or `0°40'` Taurus), automatically warn that even a 4-minute birth-time difference shifts the Rising Sign.

#### 2. Geolocation, Political Timezones & Historical DST (`src/lib/geocode.ts`)
- **Current Defect:** `getTimezoneForCoords` uses a rectangular bounding box (`lat 6..38, lng 68..98`) that misclassifies Nepal (`+5:45`), Bangladesh (`+6:00`), Bhutan (`+6:00`), and parts of Pakistan (`+5:00`) as `Asia/Kolkata` (`+5:30`), and uses `(lng / 15) * 60` + `rawOffsetInMinutes` outside India—completely ignoring **Daylight Saving Time (DST)** and historical offset shifts.
- **Target Solution:**
  1. Use an offline polygon lookup package (`tz-lookup` or `geo-tz`, 0 network calls) to map `(lat, lng)` → exact IANA timezone ID (e.g., `Asia/Kathmandu`, `Asia/Dhaka`, `America/Los_Angeles`).
  2. Compute the **historical UTC offset on `(date, time)`** using `Intl.DateTimeFormat` (`timeZoneName: 'shortOffset'`) or `luxon` so 1955 PST vs PDT, UK BST, or US EDT/EST are exact to the minute.
  3. Surface the resolved timezone badge in the UI (`UTC+05:30 IST`, `UTC+06:00 BDT`, `UTC-07:00 PDT`) so users see the exact clock basis used.

#### 3. Swiss Ephemeris & Sunrise Panchang (`src/lib/ephemeris.ts`)
- **True Astronomical Sunrise & Sunset (`sw.rise_trans`):**
  - Replace hardcoded `hour >= 6 && hour < 18` (`isDayBirth`) with exact sunrise/sunset calculation for `(lat, lng, jd)`.
  - Compute **Vedic Vara (weekday)** from **local sunrise to next local sunrise** instead of `utcDate.getUTCDay()`.
- **Dual House Awareness (Whole Sign + Bhava Chalit):**
  - Retain Whole-Sign houses for Parashari lordship & Yoga rules, and compute **Sripathi/Placidus Bhava Chalit house** (`bhavaHouse`) for every planet using `bhavaCusps`. Flag planets in **Rashi Sandhi** (`< 1°` or `> 29°`) or shifting Bhava houses.
- **Vimshottari Dasha Precision & Historical Guard:**
  - Support Sidereal year (`365.256363` days) cleanly, remove unused `antarYears`, and handle historical births `> 120` years ago without falling back to `timeline[0]?.endDate`.
- **Location-Aware Daily Panchang (`computeDailyPanchang`):**
  - Compute daily Muhurta panchang at **local sunrise** for the couple's location instead of fixed `00:30 UTC`.

#### 4. Calibrated & Unified Vedic Engines (`src/lib/vedic/*`)
- **Single Source of Truth for Manglik Analysis:** Merge `analyzeManglik` (`chart-analysis.ts`) and `detectManglikDosha` (`doshas.ts`) into one canonical analyzer evaluating Lagna, Moon, and Venus with consistent severity (`None | Mild | Moderate | Severe`) and full classical cancellations (own sign, exaltation, benefic conjunction, Jupiter 1/5/7/9 aspect).
- **Calibrated Shadbala + Drik Bala + Graha Yuddha (`planet-strength.ts`):**
  - Implement **Drik Bala** (planetary aspect strength) and **Graha Yuddha** (planetary war within `1°` among Mars–Saturn).
  - Remove the `* 0.8` scaling bug so Virupas (`0–600`) convert cleanly to Rupas (`virupas / 60`) aligned with BPHS minimums (`Exalted Mercury in 1st` passes `>= 7.0 Rupas`).
  - Apply tighter retrograde combustion orbs (`Mercury 12°`, `Venus 8°`).
- **Accurate Yoga Detection & Dynamic Ratings (`chart-analysis.ts`):**
  - Filter **Budhaditya Yoga** against severe combustion (`< 4°`).
  - Require dignity/strength for **Saraswati Yoga** (`>= 2` of Jupiter/Venus/Mercury dignified).
  - Require true Sambandha (conjunction, mutual 7th aspect, or exchange) or **Yogakaraka** for **Dharma-Karmadhipati Raja Yoga**.
  - Add **Parivartana Yogas** (Maha, Khala, Dainya), multi-condition **Neechabhanga**, and full **Dhana Yogas** (1st/2nd/5th/9th/11th lord links).
  - Compute **all 6 life ratings** (`career`, `wealth`, `marriage`, `health`, `intellect`, `spirituality`) dynamically using D1 house lords + Shadbala + D9/D10 strengths + active yogas/doshas, and derive `confidenceScores` from birth-time certainty and cuspal proximity.
- **Complete Doshas, Ashtakoot & Muhurta (`doshas.ts`, `ashtakoot.ts`, `muhurta.ts`):**
  - Fix `detectGandmool` to emit `cancellation: []` when `present === false`; implement **Sade Sati & Dhaiya** transit checks; expand `detectPitraDosha` to check 9th-lord affliction.
  - Add partner role option (Groom/Bride or gender-neutral) in Marriage Bichar and implement **Nadi Dosha Bhanga** & **Bhakoot Dosha Bhanga** (showing raw score, cancellation rule, and effective compatibility).
  - Filter out **Kharmas** (Sun in Sagittarius/Pisces), **Chaturmas**, and **Guru/Shukra Tara Asta** (Jupiter/Venus combustion) in `computeMarriageMuhurtas`.

#### 5. Deterministic Horoscope Gochara (`src/app/api/horoscope/route.ts`)
- Add `computeGocharaAnalysis(rashi, birthDetails?)`:
  - Deterministically maps all 9 current sky planets into **houses `1..12` from the user's Rashi (Moon sign)** (flagging auspicious transits vs **Chandrashtama**, **Sade Sati**, **Ashtama Shani**).
  - When `User.birthDetails` is saved, runs `computeBirthChart` to inject actual natal Moon, Lagna, and running **Mahadasha / Antardasha**.
- Replace the hardcoded Bengali daily-only prompt template (`horoscope.prompt.json`) with timeframe-aware (`daily | weekly | monthly | yearly | custom`) English canonical templates grounded in `{{gocharaSummary}}`, localized cleanly into EN/HI/BN.

#### 6. Quantitative + Multimodal Palm Reading (`CameraCapture.tsx` + `analyze-palm/route.ts`)
- **Resolution & Quality Gate:** Upgrade capture from `480px @ 0.6` → `1024px @ 0.82` WebP/JPEG (~180–300 KB/image, <10% of Vercel's 4.5 MB cap). Run a fast client-side **Laplacian sharpness & luminance check** before auto-capture.
- **MediaPipe Handedness + 21-Landmark Metrics:**
  - Verify `results.multiHandedness` matches the Left/Right slot (accounting for front-camera mirroring) and verify open palm posture.
  - Extract quantitative ratios from the 21 landmarks (`palmAspectRatio`, `fingerToPalmRatio`, `2D:4D` index-to-ring ratio, `pinkyRatio`, `thumbAngle`) → deterministic **Elemental Hand Type (Earth/Air/Fire/Water)** passed as ground truth `handMetrics`.
- **Labeled Multimodal Request & Non-Palm Rejection:** Send explicit `[Text("Image 1: LEFT PALM"), Image, Text("Image 2: RIGHT PALM"), Image]` blocks and require a strict validity gate that rejects non-palm/blurry images with HTTP `422` **without consuming quota**.

#### 7. Grounded AI Verification & Clean RAG (`verify.ts`, `ai.ts`, `rag.ts`)
- Replace `'verification-model'` with a real provider tier (`verification`), parse strict JSON `{ verified, issues }` (removing `text.includes('VERIFIED')`), inspect the full report (no 3,000-char cutoff), and never display `"✓ Verified"` when verification was skipped.
- Fix broken sentence-length tag and `"1th/2th/3th"` typos in `src/data/vedicKnowledge.json`; normalize RAG matching to lowercase with Jaccard diversity deduplication; expand entries for Nakshatra Padas, Dasha pairs, Gochara, and Palmistry.

---

## Part B — Making Top Accuracy Effortless for Uneducated & Everyday Users

> **Design Principle:** *High-precision astronomy in the engine; Grade-4 everyday clarity on the screen and in the speaker.* Never force a user to know what "Lagna", "Shadbala", "Navamsa", or "Ashtakoot" means in order to understand their own life guidance.

### B.1 The 3-Layer Progressive Clarity UI (Applied to All 4 Features)

Every reading screen (`/birth-chart`, `/horoscope`, `/marriage-bichar`, `/palm-reading`) should present results in **three clean layers**, top-to-bottom:

#### Layer 1: "30-Second Easy Summary" (Always Visible First)
1. **Traffic-Light Headline Banner (🟢 / 🟡 / 🔴):**
   - Instead of leading with *"Vrishabha Lagna, Shadbala 6.1, Gaja Kesari Yoga"*, lead with a warm 2-sentence plain summary:
     - *Birth Chart example:* **"Your strongest gift is clear thinking and steady work. Right now, patience in family talk helps you most."**
     - *Marriage Bichar example:* **🟢 Good Match (26 out of 36) — Strong love and long-term support. Talk openly about money habits.**
     - *Horoscope example:* **🟡 Steady Day — Good for routine work; avoid lending money or arguing after 4 PM.**
2. **Free 1-Tap Voice Read-Aloud Button (`🔊 Listen / सुनें / শুনুন`):**
   - **Critical for low-literacy / uneducated users:** A prominent pill button at the top of every result reads the Layer 1 Plain Summary (and optionally Layer 2 advice) aloud using **free browser-native `window.speechSynthesis`** mapped to `en-IN`, `hi-IN`, and `bn-IN` voices, with Play / Pause / Replay / Speed (`0.9x` clear pace) controls (`$0.00` API cost).
   - Provide graceful fallback messaging if a device lacks a language voice pack, plus large visual playback progress.
3. **Plain Life-Area Cards (5 Simple Icons + Stars + 1 Sentence):**
   - **💼 Work & Income**, **💰 Money & Savings**, **❤️ Family & Marriage**, **🏥 Health & Energy**, **📚 Study & Decisions**.
   - Show visual star bars (`⭐⭐⭐⭐☆`) with color-coded status words (**"Very Strong"**, **"Normal"**, **"Be Careful"**) and **one plain everyday sentence** per card.
4. **3 Actionable Bullets Only:**
   - ✅ **What helps you right now** (1–2 concrete everyday actions)
   - ⚠️ **What to avoid** (1–2 clear cautions)
   - 🙏 **1 Free & Simple Daily Habit / Remedy** (never fear-based)

#### Layer 2: Interactive Visual Guides (Understand Without Reading Heavy Prose)
1. **Zodiac Wheel with Plain Tap Cards (`ZodiacWheelChart.tsx`):**
   - Tapping any planet or house opens a clean bottom sheet/tooltip in everyday language:
     - *Current:* `Jupiter — Cancer (4th House) — Exalted`
     - *Upgraded Plain Card:* **"Jupiter (Luck & Wisdom) is Very Strong in your Home & Peace Area — brings support from family and good judgment."**
2. **Everyday Translations for Technical Badges (`locales/{en,hi,bn}/common.json`):**
   - Fix existing awkward translations (`bn`: `"ভব"` → `"ঘর"`, `"আত্মবিশ্বাস"` → `"সঠিকতার মাত্রা"`; `hi`: `"विश्वास"` → `"सटीकता"`).
   - Render friendly dual labels or plain tooltips:
     - `Exalted` → **Very Strong / बहुत शुभ / খুব শক্তিশালী**
     - `Debilitated` → **Weak / ध्यान दें / দুর্বল**
     - `Retrograde (R)` → **Slow & Review / धीमी गति / ধীর গতি**
     - `Manglik (Mitigated)` → **High Energy — Safe & Balanced / संतुलित मंगल**
3. **Rashi Picker with Name-Letter & Month Hints (`/horoscope`):**
   - Many everyday users in India & Bangladesh know their **Rashi by their first name syllable** (e.g., *Aries / मेष / মেষ: अ, ल, ई / অ, ল, আ*) even if they don't know English sign names. Display both the Rashi icon, local script name, and starting name letters right on each Rashi card!
4. **Guided Visual Palm Capture + Interactive Palm Map (`/palm-reading`):**
   - Before camera starts, show an illustrated palm guide showing good lighting vs dark/blurry examples.
   - During camera stream, display large voice/visual hints (**"Show Left Palm Open"**, **"Hold Still: 3… 2… 1"**).
   - Alongside the reading result, show a **clean SVG Palm Guide** linking plain-language labels (**Life Line = Energy & Health**, **Heart Line = Love & Peace**, **Head Line = Thinking**, **Fate Line = Career**) directly to what the AI observed on their Left vs Right hand.

#### Layer 3: "Full Jyotish & Ephemeris Details" (Collapsed by Default + PDF Export)
- Keep all authentic Swiss Ephemeris degrees, D1/D9/D10 tables, Shadbala Rupas, Ashtakoot 8-row tables, Panchanga Tithi/Yoga/Karana, and Sanskrit terms inside an expandable **"📜 Show Detailed Vedic Chart (For Astrologers)"** accordion and a **1-Tap Download PDF Report** button.

---

### B.2 Plain-Language Prompt Engineering Rules (EN / HI / BN)
Update all prompts (`birth-chart`, `marriage-bichar`, `horoscope`, `palm-reading`, `birth-chart-chat`, `dashboard-analytics`) to enforce:
1. **Reading Level Target:** Grade 4–5 readability. Short sentences (`<= 15–18` words). Active voice. Zero unexplained Sanskrit/Latin jargon. Whenever a classical term appears (e.g., *Mahadasha*, *Sade Sati*, *Mangal Dosha*), immediately include a 4–6 word everyday meaning in parentheses.
2. **Anti-Fear & Ethical Remedy Standard:**
   - **Prohibited:** *"severe curse"*, *"ruined marriage"*, *"life danger"*, *"must buy expensive gemstone"*.
   - **Required:** Calm, constructive framing + **free remedies first** (drinking water mindfully, morning sunlight, feeding animals/birds, helping elders/workers, honest speech, simple 1-line prayer, practical health/finance habits). Mark gemstones strictly as *"Optional traditional belief"*.
3. **Localized Conversational Chatbot (`ChatbotComponent.tsx`):**
   - Localize all suggested quick-question chips into everyday EN / HI / BN:
     - *"When will my job or income get better?"* / *"मेरी नौकरी और कमाई कब सुधरेगी?"* / *"আমার কাজ ও আয় কবে ভালো হবে?"*
     - *"How will my marriage and family life be?"*
     - *"What free daily habit can remove my worries?"*
   - Cap chat replies to concise bullet blocks (4 short points: **Direct Answer**, **Why (Simple Chart Reason)**, **Practical Step**, **Free Remedy**).

---

### B.3 Target User Journey Map (End-to-End Simplicity Check)

```text
[1] Open App (EN / HI / BN auto-detected or 1-tap toggle)
     └─► Big, clear feature cards: "Today's Rashi" | "Check Your Palm" | "Birth Kundali" | "Marriage Match"
[2] Enter Simple Details (Auto-loaded from Profile; "Time unknown?" checkbox; City search or "Use My Location")
     └─► Or snap/upload 2 palm photos with live "Too Dark / Hold Still / Wrong Hand" guidance
[3] Deterministic Engine Runs ($0 CPU: Timezone/DST + Swiss Ephemeris + Vedic Rules / MediaPipe Ratios)
     └─► Zero math left to AI; invalid/non-palm inputs rejected cleanly without burning quota
[4] Free-Tier AI Explains Ground Truth + Verified Twice (Numeric Sanity + Real Model Check)
     └─► Fallback deterministic plain-language report if AI provider is down
[5] User Sees Layer 1 ("30-Second Easy Summary" + 🟢/🟡/🔴 Traffic Lights + 🔊 "Listen" Button)
     └─► Can tap Layer 2 (Visual Wheel / Palm Map / Simple Chat Questions) or Layer 3 (Full Vedic Details / PDF)
```

---

## Part C — Immediate Locale & Copy Fixes Required

1. Add missing keys `auth_required` and `select_rashi_req` to [src/locales/en/common.json](file:///d:/Operations/Personal/ZodiacSense/src/locales/en/common.json) so `en`, `hi`, and `bn` have 100% key parity.
2. Replace stiff/incorrect Hindi & Bengali UI labels in [hi/common.json](file:///d:/Operations/Personal/ZodiacSense/src/locales/hi/common.json) and [bn/common.json](file:///d:/Operations/Personal/ZodiacSense/src/locales/bn/common.json) (e.g., `report_house`, `report_confidence`, `dignity_*`, `strength_*`) with everyday conversational wording + plain helper tooltips.
3. Localize hardcoded strings currently untranslated in components (`ChatbotComponent.tsx`, `dashboard/page.tsx`, `horoscope/page.tsx`).
