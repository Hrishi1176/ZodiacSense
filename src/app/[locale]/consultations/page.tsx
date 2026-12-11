'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useTranslation } from 'react-i18next';
import { Video, MessageSquare, Clock, Star, Sparkles, ShieldCheck } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import AuthModal from '@/components/AuthModal';
import consultationsConfig from '@/config/consultations.config.json';
import { useAppDispatch, useAppSelector } from '@/store';
import {
  fetchMarketplaceData,
  setBusyId,
  setDurationMinutes,
  setLanguageFilter,
  setMode,
  subscribeUserPlan,
  topupUserMinutes,
} from '@/store/slices/consultationSlice';
import styles from './page.module.css';

function ConsultationsContent() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const attachedReadingId = searchParams.get('readingId') || undefined;

  const dispatch = useAppDispatch();
  const { mode, durationMinutes, languageFilter, astrologers, subscription: sub, mySessions, busyId } =
    useAppSelector((state) => state.consultations);
  const isAstrologer = useAppSelector((state) => state.astrologer.registered);

  const [showPlans, setShowPlans] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const refreshAll = () => {
    void dispatch(
      fetchMarketplaceData({
        mode,
        language: languageFilter,
        isAuthenticated: Boolean(session),
      }),
    );
  };

  useEffect(() => {
    void dispatch(
      fetchMarketplaceData({
        mode,
        language: languageFilter,
        isAuthenticated: Boolean(session),
      }),
    );
  }, [mode, languageFilter, session, dispatch]);

  const currentPlanCode = sub?.planCode || 'free';
  const basePrice = (consultationsConfig.userDurationPricingInr[mode] as Record<string, number>)[String(durationMinutes)] || 349;
  const discountPct = consultationsConfig.userPlans[currentPlanCode]?.topupDiscountPercent || 0;
  const finalPrice = Math.round(basePrice * (1 - discountPct / 100));
  const availableMinutes = mode === 'chat' ? (sub?.totalChatMinutes ?? 0) : (sub?.totalVideoMinutes ?? 0);
  const hasEnoughMinutes = availableMinutes >= durationMinutes;

  const handleSubscribe = async (planCode: 'basic_99' | 'plus_299') => {
    if (!session) {
      setIsAuthOpen(true);
      return;
    }
    dispatch(setBusyId(`plan_${planCode}`));
    try {
      await dispatch(subscribeUserPlan(planCode)).unwrap();
      showToast('Plan activated! Minutes added to your balance.', 'success', 'Subscribed');
      refreshAll();
      setShowPlans(false);
    } catch (err: unknown) {
      showToast(typeof err === 'string' ? err : 'Subscription failed', 'error');
    } finally {
      dispatch(setBusyId(null));
    }
  };

  const handleTopUp = async () => {
    if (!session) {
      setIsAuthOpen(true);
      return;
    }
    dispatch(setBusyId('topup_now'));
    try {
      await dispatch(topupUserMinutes({ mode, durationMinutes })).unwrap();
      showToast(`Added ${durationMinutes} min ${mode} top-up!`, 'success', 'Top-Up Complete');
      refreshAll();
    } catch (err: unknown) {
      showToast(typeof err === 'string' ? err : 'Top-up failed', 'error');
    } finally {
      dispatch(setBusyId(null));
    }
  };

  const handleBook = async (astroId: string) => {
    if (!session) {
      setIsAuthOpen(true);
      return;
    }
    if (!hasEnoughMinutes) {
      setShowPlans(true);
      showToast(`Need ${durationMinutes} min ${mode} balance. Top up or subscribe below.`, 'info', 'Minutes Needed');
      return;
    }
    dispatch(setBusyId(astroId));
    try {
      const res = await fetch('/api/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          astrologerId: astroId,
          mode,
          durationMinutes,
          readingId: attachedReadingId,
        }),
      });
      const data = (await res.json()) as { error?: string; consultation?: { _id: string } };
      if (!res.ok) {
        if (res.status === 402) setShowPlans(true);
        throw new Error(data.error || 'Could not start consultation');
      }
      showToast('Consultation request sent! Entering room...', 'success', 'Booked');
      refreshAll();
      if (data.consultation?._id) {
        router.push(`/consultations/${data.consultation._id}`);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Booking failed', 'error');
    } finally {
      dispatch(setBusyId(null));
    }
  };

  return (
    <div className={styles.container}>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />

      <div className={styles.header}>
        <h1 className={styles.title}>{t('consult_title', 'Live Human Astrologer Consultation')}</h1>
        <p className={styles.subtitle}>
          {t(
            'consult_subtitle',
            'Pick your exact duration (15 min to 2 hours) for live chat or smooth video consultation with vetted English, Hindi & Bengali astrologers.',
          )}
        </p>
        <div style={{ marginTop: '0.75rem' }}>
          <Link href="/astrologer" style={{ color: 'var(--accent-cyan)', fontWeight: 600, fontSize: '0.9rem' }}>
            {t('consult_are_you_astrologer', 'Are you a Vedic Astrologer? Open Separate Astrologer Dashboard →')}
          </Link>
        </div>
      </div>

      {isAstrologer ? (
        <div className={`glass-panel ${styles.panel}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <strong style={{ color: 'var(--accent-emerald)' }}>You are signed in as a Verified Astrologer.</strong>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Manage incoming client requests, daily user limits, and your Astrologer Profile in your separate Astrologer Dashboard.
            </p>
          </div>
          <Link href="/astrologer" className={styles.secondaryBtn}>
            Open Astrologer Dashboard →
          </Link>
        </div>
      ) : (
        <div className={`glass-panel ${styles.panel}`}>
          <div className={styles.balanceBar}>
            <div className={styles.balancePills}>
              <span className={styles.pill}>
                <Sparkles size={14} style={{ display: 'inline', marginRight: '0.35rem' }} />
                Plan: {consultationsConfig.userPlans[currentPlanCode]?.name}
              </span>
              <span className={styles.pill}>💬 Chat: {sub?.totalChatMinutes ?? 0} min</span>
              <span className={styles.pill}>📹 Video: {sub?.totalVideoMinutes ?? 0} min</span>
            </div>
            <button type="button" className={styles.secondaryBtn} onClick={() => setShowPlans((p) => !p)}>
              {showPlans ? 'Hide Plans & Top-Ups' : 'Plans & Time Top-Ups'}
            </button>
          </div>

          {showPlans && (
            <div className={styles.planGrid}>
              <div className={styles.planCard}>
                <div>
                  <h3 style={{ margin: '0 0 0.25rem', color: 'var(--text-color-strong)' }}>
                    {consultationsConfig.userPlans.basic_99.name} — ₹{consultationsConfig.userPlans.basic_99.monthlyPriceInr}/mo
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Includes {consultationsConfig.userPlans.basic_99.includedChatMinutes} min Live Chat + {consultationsConfig.userPlans.basic_99.topupDiscountPercent}% off extra duration top-ups.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busyId === 'plan_basic_99'}
                  onClick={() => handleSubscribe('basic_99')}
                >
                  {busyId === 'plan_basic_99' ? 'Activating...' : `Activate ₹${consultationsConfig.userPlans.basic_99.monthlyPriceInr}/mo`}
                </button>
              </div>

              <div className={styles.planCard}>
                <div>
                  <h3 style={{ margin: '0 0 0.25rem', color: 'var(--text-color-strong)' }}>
                    {consultationsConfig.userPlans.plus_299.name} — ₹{consultationsConfig.userPlans.plus_299.monthlyPriceInr}/mo
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Includes {consultationsConfig.userPlans.plus_299.includedChatMinutes} min Chat + {consultationsConfig.userPlans.plus_299.includedVideoMinutes} min Video + {consultationsConfig.userPlans.plus_299.topupDiscountPercent}% off extra top-ups.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busyId === 'plan_plus_299'}
                  onClick={() => handleSubscribe('plus_299')}
                >
                  {busyId === 'plan_plus_299' ? 'Activating...' : `Activate ₹${consultationsConfig.userPlans.plus_299.monthlyPriceInr}/mo`}
                </button>
              </div>

              <div className={styles.planCard}>
                <div>
                  <h3 style={{ margin: '0 0 0.25rem', color: 'var(--accent-emerald)' }}>
                    Quick Top-Up ({durationMinutes} min {mode})
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Add {durationMinutes} {mode} minutes immediately for ₹{finalPrice}
                    {discountPct > 0 ? ` (${discountPct}% subscriber discount)` : ''}.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busyId === 'topup_now'}
                  onClick={handleTopUp}
                >
                  {busyId === 'topup_now' ? 'Processing...' : `Buy +${durationMinutes}m Top-Up (₹${finalPrice})`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={`glass-panel ${styles.panel}`}>
        <div className={styles.controlsGrid}>
          <div>
            <span className={styles.controlLabel}>1. Consultation Mode & Language</span>
            <div className={styles.chipRow} style={{ marginBottom: '0.75rem' }}>
              <button
                type="button"
                className={`${styles.chipBtn} ${mode === 'chat' ? styles.chipActive : ''}`}
                onClick={() => dispatch(setMode('chat'))}
              >
                <MessageSquare size={14} style={{ display: 'inline', marginRight: '0.35rem' }} />
                Live Chat
              </button>
              <button
                type="button"
                className={`${styles.chipBtn} ${mode === 'video' ? styles.chipActive : ''}`}
                onClick={() => dispatch(setMode('video'))}
              >
                <Video size={14} style={{ display: 'inline', marginRight: '0.35rem' }} />
                Video Call
              </button>
            </div>
            <div className={styles.chipRow}>
              {['All', 'English', 'Hindi', 'Bengali'].map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className={`${styles.chipBtn} ${languageFilter === lang ? styles.chipActive : ''}`}
                  onClick={() => dispatch(setLanguageFilter(lang))}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={styles.controlLabel}>
              <Clock size={13} style={{ display: 'inline', marginRight: '0.3rem' }} />
              2. Select Your Consultation Time (15m – 2h)
            </span>
            <div className={styles.chipRow}>
              {consultationsConfig.durationMinutesOptions.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className={`${styles.chipBtn} ${durationMinutes === mins ? styles.chipActive : ''}`}
                  onClick={() => dispatch(setDurationMinutes(mins))}
                >
                  {mins >= 60 ? `${mins / 60 === 1 ? '1 hr' : `${mins / 60} hrs`}` : `${mins} min`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={styles.priceBanner}>
          <span>
            Selected: <strong>{durationMinutes} min {mode === 'video' ? 'Video Call' : 'Live Chat'}</strong> —{' '}
            {hasEnoughMinutes ? (
              <span style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>Covered by your {availableMinutes} min balance!</span>
            ) : (
              <span>
                Top-Up Price: <strong>₹{finalPrice}</strong>
                {discountPct > 0 ? ` (${discountPct}% off)` : ''}
              </span>
            )}
          </span>
          {!hasEnoughMinutes && (
            <button type="button" className={styles.secondaryBtn} onClick={handleTopUp} disabled={busyId === 'topup_now'}>
              {busyId === 'topup_now' ? 'Adding...' : `+ Add ${durationMinutes}m (₹${finalPrice})`}
            </button>
          )}
        </div>
      </div>

      <div className={styles.astroGrid}>
        {astrologers.length === 0 ? (
          <div className={`glass-panel ${styles.panel}`} style={{ textAlign: 'center', gridColumn: '1 / -1' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              No astrologers match this filter right now. Try switching language or onboard as our first verified astrologer!
            </p>
          </div>
        ) : (
          astrologers.map((a) => {
            const noDailySlots = a.dailySlotsRemaining <= 0 || a.monthlySlotsRemaining <= 0;
            return (
              <div key={a.id} className={`glass-panel ${styles.astroCard}`}>
                <div>
                  <div className={styles.astroTop}>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                      <div className={styles.avatar}>{a.displayName.slice(0, 2).toUpperCase()}</div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.08rem', color: 'var(--text-color-strong)' }}>
                          {a.displayName}
                        </h3>
                        <div style={{ fontSize: '0.8rem', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Star size={13} fill="#fbbf24" /> {a.ratingAvg} • {a.experienceYears}y exp
                        </div>
                      </div>
                    </div>
                    <span
                      className={styles.onlineBadge}
                      style={{
                        background: a.isOnline ? 'rgba(16,185,129,0.16)' : 'rgba(148,163,184,0.15)',
                        color: a.isOnline ? 'var(--accent-emerald)' : 'var(--text-muted)',
                        border: `1px solid ${a.isOnline ? 'rgba(16,185,129,0.35)' : 'rgba(148,163,184,0.3)'}`,
                      }}
                    >
                      {a.isOnline ? '🟢 Online' : 'Offline'}
                    </span>
                  </div>

                  {a.bio && (
                    <p style={{ fontSize: '0.86rem', color: 'var(--text-color-soft)', margin: '0.75rem 0', lineHeight: 1.5 }}>
                      {a.bio}
                    </p>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' }}>
                    {a.languages.map((l) => (
                      <span key={l} className={styles.pill} style={{ fontSize: '0.75rem', padding: '0.2rem 0.55rem' }}>
                        {l}
                      </span>
                    ))}
                    <span className={styles.pill} style={{ fontSize: '0.75rem', padding: '0.2rem 0.55rem', color: 'var(--accent-cyan)' }}>
                      <ShieldCheck size={12} style={{ display: 'inline', marginRight: '0.2rem' }} />
                      {a.dailySlotsRemaining} slots left today
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={noDailySlots || busyId === a.id}
                  onClick={() => handleBook(a.id)}
                >
                  {noDailySlots
                    ? 'Daily Limit Full Today'
                    : busyId === a.id
                      ? 'Booking...'
                      : hasEnoughMinutes
                        ? `Start ${durationMinutes}m ${mode === 'video' ? 'Video' : 'Chat'}`
                        : `Top Up ₹${finalPrice} & Start`}
                </button>
              </div>
            );
          })
        )}
      </div>

      {mySessions.length > 0 && (
        <div className={`glass-panel ${styles.panel}`} style={{ marginTop: '1.75rem' }}>
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem', color: 'var(--text-color-strong)' }}>
            Your Recent Consultations
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {mySessions.slice(0, 5).map((cs) => (
              <div
                key={cs._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div>
                  <strong>{cs.astrologerId?.displayName || 'Astrologer'}</strong> • {cs.durationMinutes} min {cs.mode} ({cs.status})
                </div>
                <Link href={`/consultations/${cs._id}`} className={styles.secondaryBtn}>
                  Open Room →
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConsultationsPage() {
  return (
    <Suspense fallback={<div className={styles.container} style={{ textAlign: 'center', paddingTop: '4rem' }}>Loading...</div>}>
      <ConsultationsContent />
    </Suspense>
  );
}
