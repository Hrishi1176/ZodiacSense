---
name: plain-language-accessibility
description: Standards for making ZodiacSense reports, UI, voice narration, and chatbots effortless to understand for everyday, non-technical, and low-literacy users in English, Hindi, and Bengali.
---

# Skill: Plain-Language & Low-Literacy Accessibility

## Target User Standard
Assume the user may have **zero knowledge of astrology** and limited reading fluency. Every primary screen must make sense in **under 30 seconds** without looking up any technical term.

## Mandatory Rules

1. **3-Layer Progressive Clarity UI:**
   - **Layer 1 (Default Visible):** 2-sentence headline + Traffic-Light indicator (🟢 Strong, 🟡 Average, 🔴 Careful) + plain life-area cards (Work, Money, Family/Marriage, Health, Study) + max 3 everyday action bullets.
   - **Layer 2 (Visual + Audio):** Free 1-tap **Listen / सुनें / শুনুন** (`window.speechSynthesis` in `en-IN`, `hi-IN`, `bn-IN`), interactive wheel/palm line guides, and simple localized chat quick chips.
   - **Layer 3 (Collapsed Accordion + PDF):** Full classical Jyotish terms, D1/D9/D10 degrees, Shadbala Rupas, and Ashtakoot 8-row tables.
2. **Writing Style (Prompts, UI & Translations):**
   - Use Grade 4–5 everyday language (`<= 15–18` words per sentence).
   - Never display raw jargon alone (`Exalted`, `Debilitated`, `Retrograde`, `Mahadasha`, `Manglik`). Always pair with everyday meaning (e.g., *"Very Strong"*, *"Needs Extra Patience"*, *"High Energy — Balanced"*).
   - Keep `spokenScript` free of Markdown symbols (`#`, `*`, `|`, URLs) so text-to-speech reads cleanly.
3. **Anti-Fear & Ethical Remedies Policy:**
   - **Never** use frightening phrasing (*"curse"*, *"doom"*, *"ruined marriage"*, *"life threat"*).
   - **Always** recommend **free, safe, practical remedies first** (daily habits, kindness/charity, simple prayer, calm communication, savings/health discipline). Mark gemstones explicitly as optional traditional belief.
4. **Natural EN / HI / BN Localization (`src/locales/*`):**
   - Maintain 100% key parity across `en/common.json`, `hi/common.json`, and `bn/common.json`.
   - Use natural spoken Hindi and Bengali words (avoid stiff literary typos like `ভব` for `ঘর/ভাব` or `আत्मविश्वास` for `सटीकता/নির্ভরযোগ্যতা`).
   - Show Indian Rashi name-letter hints on `/horoscope` cards and offer an *"I don't know exact birth time"* option on birth-data forms.
