'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useSession } from 'next-auth/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import AuthModal from '@/components/AuthModal';
import Loader from '@/components/Loader';
import ChatbotComponent from '@/components/ChatbotComponent';
import GoldDefs from '@/components/GoldDefs';
import PlainSummaryCard from '@/components/PlainSummaryCard';
import useLiveTranslation from '@/hooks/useLiveTranslation';
import { useToast } from '@/context/ToastContext';
import type { PlainSummaryCardData } from '@/lib/plainSummary';
import styles from './page.module.css';

import {
  Aries, Taurus, Gemini, Cancer,
  Leo, Virgo, Libra, Scorpio,
  Sagittarius, Capricorn, Aquarius, Pisces,
} from '@/components/ZodiacIcons';

const RASHI_LIST = [
  { id: 'Aries', letters: 'Chu, Che, Cho, La', icon: Aries },
  { id: 'Taurus', letters: 'I, U, E, O, Va', icon: Taurus },
  { id: 'Gemini', letters: 'Ka, Ki, Ku, Gha', icon: Gemini },
  { id: 'Cancer', letters: 'Hi, Hu, He, Ho, Da', icon: Cancer },
  { id: 'Leo', letters: 'Ma, Mi, Mu, Me, Ta', icon: Leo },
  { id: 'Virgo', letters: 'To, Pa, Pi, Pu, Sha', icon: Virgo },
  { id: 'Libra', letters: 'Ra, Ri, Ru, Re, Ta', icon: Libra },
  { id: 'Scorpio', letters: 'To, Na, Ni, Nu, Ne', icon: Scorpio },
  { id: 'Sagittarius', letters: 'Ye, Yo, Bha, Bhi, Dha', icon: Sagittarius },
  { id: 'Capricorn', letters: 'Bho, Ja, Ji, Khi, Ga', icon: Capricorn },
  { id: 'Aquarius', letters: 'Gu, Ge, Go, Sa, Si', icon: Aquarius },
  { id: 'Pisces', letters: 'Di, Du, Tha, Jha, De', icon: Pisces },
];

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export default function HoroscopePrediction() {
  const { t, i18n } = useTranslation();
  const { data: session } = useSession();
  const { showToast } = useToast();

  const [selectedRashi, setSelectedRashi] = useState<string | null>(null);
  const [rashiFromChart, setRashiFromChart] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<Timeframe>('daily');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const selectedCardRef = useRef<HTMLDivElement | null>(null);
  const loaderRef = useRef<HTMLDivElement | null>(null);

  const [result, setResult] = useState<string | null>(null);
  const [plainSummary, setPlainSummary] = useState<PlainSummaryCardData | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState<number | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const langMap: Record<string, string> = { en: 'English', hi: 'Hindi', bn: 'Bengali' };
  const selectedLang = langMap[i18n.language] || 'English';

  useEffect(() => {
    if (!session) return;
    fetch('/api/user/rashi')
      .then((r) => r.json())
      .then((data) => {
        if (data.rashi) {
          setSelectedRashi(data.rashi);
          setRashiFromChart(data.rashi);
        }
      })
      .catch(() => {});
  }, [session]);

  useEffect(() => {
    if (rashiFromChart && selectedCardRef.current) {
      selectedCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [rashiFromChart]);

  const isTranslating = useLiveTranslation(result, setResult, () => {
    if (!plainSummary) return null;
    const texts: string[] = [];
    const take = (s?: string) => {
      if (s && s.trim()) {
        texts.push(s);
        return texts.length - 1;
      }
      return -1;
    };
    const h = take(plainSummary.headline);
    const sub = take(plainSummary.subline);
    const rem = take(plainSummary.freeRemedy);
    const sp = take(plainSummary.spokenScript);
    const dos = plainSummary.doList.map((d) => take(d));
    const avoids = plainSummary.avoidList.map((a) => take(a));
    if (texts.length === 0) return null;
    return {
      texts,
      apply: (translations) => {
        setPlainSummary((prev) =>
          prev
            ? {
                ...prev,
                headline: h >= 0 ? translations[h] : prev.headline,
                subline: sub >= 0 ? translations[sub] : prev.subline,
                freeRemedy: rem >= 0 ? translations[rem] : prev.freeRemedy,
                spokenScript: sp >= 0 ? translations[sp] : prev.spokenScript,
                doList: prev.doList.map((v, i) => (dos[i] >= 0 ? translations[dos[i]] : v)),
                avoidList: prev.avoidList.map((v, i) => (avoids[i] >= 0 ? translations[avoids[i]] : v)),
              }
            : prev,
        );
      },
    };
  });

  const fetchPrediction = async () => {
    if (!session) {
      showToast(t('auth_required', 'Please sign in first'), 'warning', 'Authentication Required');
      setIsAuthModalOpen(true);
      return;
    }
    if (!selectedRashi) {
      showToast(t('select_rashi_req', 'Please select your Zodiac sign'), 'info', 'Required');
      return;
    }
    if (timeframe === 'custom' && (!dateRange.start || !dateRange.end)) {
      showToast(t('horoscope_custom_req', 'Please choose start and end dates'), 'info', 'Required');
      return;
    }

    setLoading(true);
    setResult(null);
    setPlainSummary(null);
    setReadingId(null);

    try {
      const res = await fetch('/api/horoscope', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rashi: selectedRashi,
          language: selectedLang,
          timeframe,
          dateRange: timeframe === 'custom' ? dateRange : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch prediction');
      }

      setResult(data.result);
      if (data.plainSummary) setPlainSummary(data.plainSummary);
      if (data.readingId) setReadingId(data.readingId);
      if (data.quotaStatus?.remaining !== undefined) setRemainingQuota(data.quotaStatus.remaining);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch prediction';
      showToast(message, 'error', 'Error');
    } finally {
      setLoading(false);
    }
  };

  const timeframeTabs: Array<{ id: Timeframe; label: string }> = [
    { id: 'daily', label: t('timeframe_daily', 'Daily') },
    { id: 'weekly', label: t('timeframe_weekly', 'Weekly') },
    { id: 'monthly', label: t('timeframe_monthly', 'Monthly') },
    { id: 'yearly', label: t('timeframe_yearly', 'Yearly') },
    { id: 'custom', label: t('timeframe_custom', 'Custom Dates') },
  ];

  return (
    <div className={styles.container}>
      <GoldDefs />
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      <motion.div className={styles.header} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="glow-text">{t('horoscope_title', "Today's Horoscope")}</h1>
        <p className="subtitle" style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>
          {t('horoscope_subtitle', 'Select your Zodiac sign (or name starting letters) to get clear guidance.')}
        </p>

        {rashiFromChart && (() => {
          const chartHintMap: Record<string, string> = {
            en: 'Your Moon Sign from your last birth chart is pre-selected',
            hi: 'आपकी आखिरी कुंडली से चंद्र राशि पहले से चुनी गई है',
            bn: 'আপনার শেষ জন্ম কুণ্ডলী থেকে চন্দ্র রাশি আগে থেকে নির্বাচিত হয়েছে',
          };
          return (
            <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className={styles.chartHint}>
              ✦ {chartHintMap[i18n.language] ?? chartHintMap.en}
            </motion.p>
          );
        })()}

        {remainingQuota !== null && (
          <p className={styles.quotaInfo}>
            {t('horoscope_remaining_today', "Remaining today's predictions: {{count}}", { count: remainingQuota })}
          </p>
        )}
      </motion.div>

      <div className={styles.contentWrapper}>
        {/* Timeframe Selector */}
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.5rem' }}>
          {timeframeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTimeframe(tab.id)}
              style={{
                padding: '0.5rem 1.05rem',
                borderRadius: '999px',
                fontWeight: 600,
                fontSize: '0.86rem',
                cursor: 'pointer',
                background: timeframe === tab.id ? 'linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%)' : 'var(--glass-bg)',
                border: timeframe === tab.id ? '1px solid #a78bfa' : '1px solid var(--glass-border)',
                color: timeframe === tab.id ? '#ffffff' : 'var(--text-color)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {timeframe === 'custom' && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange((p) => ({ ...p, start: e.target.value }))}
              style={{ maxWidth: '180px' }}
              aria-label="Start date"
            />
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange((p) => ({ ...p, end: e.target.value }))}
              style={{ maxWidth: '180px' }}
              aria-label="End date"
            />
          </div>
        )}

        <div className={styles.rashiGrid}>
          {RASHI_LIST.map((rashi, index) => {
            const isSelected = selectedRashi === rashi.id;
            const isFromChart = rashiFromChart === rashi.id;
            const signSlug = rashi.id.toLowerCase();
            const localeName = t(`signs.${rashi.id}`, rashi.id);
            return (
              <motion.div
                key={rashi.id}
                ref={isFromChart ? selectedCardRef : null}
                className={styles.rashiItem}
                initial={{ opacity: 0, scale: isFromChart ? 0.7 : 0.9, y: isFromChart ? 20 : 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={
                  isFromChart
                    ? { type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }
                    : { duration: 0.35, delay: index * 0.04, ease: 'easeOut' }
                }
                whileHover={{ scale: 1.07, transition: { type: 'spring', stiffness: 400, damping: 20 } }}
                whileTap={{ scale: 0.93 }}
                onClick={() => setSelectedRashi(rashi.id)}
              >
                <div
                  className={`${styles.rashiCard} ${isSelected ? styles.selected : ''} ${isFromChart ? styles.fromChart : ''}`}
                  style={{
                    backgroundImage: `url(/zodiacs/${signSlug}.png)`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center top',
                  }}
                >
                  {isFromChart && (
                    <motion.span
                      className={styles.chartBadge}
                      initial={{ y: -16, opacity: 0, scale: 0.5 }}
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.35 }}
                    >
                      🌙
                    </motion.span>
                  )}
                </div>
                <span className={styles.rashiLabel}>
                  {localeName}
                  <span className={styles.rashiLetters}>
                    {rashi.letters}
                  </span>
                </span>
              </motion.div>
            );
          })}
        </div>

        <motion.button
          className="btn-primary"
          style={{ width: '100%', maxWidth: '400px', margin: '2.5rem auto 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem' }}
          onClick={() => {
            fetchPrediction();
            setTimeout(() => {
              loaderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 100);
          }}
          disabled={loading || !selectedRashi}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          {loading && <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⏳</span>}
          <span>
            {loading ? t('loader_default', 'Consulting the stars...') : t('horoscope_btn_reveal_today', "Reveal Today's Prediction")}
          </span>
        </motion.button>

        <div ref={loaderRef}>
          <AnimatePresence>
            {(loading || isTranslating) && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={styles.loaderContainer}
              >
                <Loader text={isTranslating ? t('translating_report', 'Translating...') : t('loader_default', 'Consulting the stars...')} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {result && !loading && !isTranslating && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`glass-panel markdown-body ${styles.resultContainer}`}
            >
              {plainSummary && <PlainSummaryCard summary={plainSummary} language={i18n.language} />}
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
              {readingId && (
                <div style={{ marginTop: '2.5rem' }}>
                  <ChatbotComponent readingId={readingId} language={selectedLang} />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
