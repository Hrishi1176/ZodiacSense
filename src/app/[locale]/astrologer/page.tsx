'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  Users,
  Power,
  PlusCircle,
  IndianRupee,
  ArrowRight,
  UserCheck,
  Briefcase,
  CreditCard,
  Star,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import AuthModal from '@/components/AuthModal';
import consultationsConfig from '@/config/consultations.config.json';
import { useAppDispatch, useAppSelector } from '@/store';
import {
  fetchAstrologerWorkspace,
  onboardAstrologer,
  runAstrologerAction,
  setAstrologerTab,
  type AstroPlanCode,
} from '@/store/slices/astrologerSlice';
import styles from './page.module.css';

const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati'];
const SPECIALTY_OPTIONS = [
  'Vedic Kundali',
  'Marriage Compatibility',
  'Palmistry',
  'Muhurta',
  'Numerology',
  'Vastu',
];

export default function AstrologerDashboardPage() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const dispatch = useAppDispatch();
  const { registered, loading, busy, activeTab, profile, quota, sessions } = useAppSelector(
    (state) => state.astrologer,
  );
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const [form, setForm] = useState({
    displayName: '',
    bio: '',
    experienceYears: 5,
    languages: ['English', 'Hindi'],
    specialties: ['Vedic Kundali', 'Marriage Compatibility'],
    supportsChat: true,
    supportsVideo: true,
    planCode: 'starter_199' as AstroPlanCode,
  });

  const [editProfile, setEditProfile] = useState({
    displayName: '',
    bio: '',
    experienceYears: 5,
    languages: ['English', 'Hindi'],
    specialties: ['Vedic Kundali'],
    supportsChat: true,
    supportsVideo: true,
  });

  useEffect(() => {
    if (!session) return;
    void dispatch(fetchAstrologerWorkspace());
  }, [session, dispatch]);

  useEffect(() => {
    if (!profile) return;
    const id = setTimeout(() => {
      setEditProfile({
        displayName: profile.displayName || '',
        bio: profile.bio || '',
        experienceYears: profile.experienceYears ?? 2,
        languages: profile.languages?.length ? profile.languages : ['English'],
        specialties: profile.specialties?.length ? profile.specialties : ['Vedic Kundali'],
        supportsChat: profile.supportsChat !== false,
        supportsVideo: profile.supportsVideo !== false,
      });
    }, 0);
    return () => clearTimeout(id);
  }, [profile]);

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setIsAuthOpen(true);
      return;
    }
    if (!form.supportsChat && !form.supportsVideo) {
      showToast('Select at least Chat or Video consultation mode.', 'warning');
      return;
    }
    try {
      await dispatch(onboardAstrologer(form)).unwrap();
      showToast('Welcome aboard! Your separate Astrologer Dashboard is live.', 'success', 'Onboarded');
    } catch (err: unknown) {
      showToast(typeof err === 'string' ? err : 'Onboarding failed', 'error');
    }
  };

  const handleAction = async (payload: Record<string, unknown>, successMsg: string) => {
    try {
      await dispatch(runAstrologerAction(payload)).unwrap();
      showToast(successMsg, 'success');
    } catch (err: unknown) {
      showToast(typeof err === 'string' ? err : 'Action failed', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleAction({ action: 'update_profile', ...editProfile }, 'Astrologer profile updated successfully!');
  };

  if (!session) {
    return (
      <div className={styles.container} style={{ textAlign: 'center' }}>
        <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
        <h1 className={styles.title}>Astrologer Dashboard & Onboarding</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Sign in with your Astrologer account to open your dedicated dashboard, manage your daily user limit, and accept live consultations.
        </p>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setIsAuthOpen(true)}>
          Sign In as Astrologer
        </button>
      </div>
    );
  }

  if (loading && !profile) {
    return (
      <div className={styles.container} style={{ textAlign: 'center' }}>
        <p>Loading Astrologer Dashboard...</p>
      </div>
    );
  }

  if (!registered || !profile || !quota) {
    return (
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>Astrologer Onboarding</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Create your separate Astrologer Dashboard. Users choose consultation time (15m–2h); your plan sets daily & monthly user limits.
          </p>
        </div>

        <form onSubmit={handleOnboard} className={`glass-panel ${styles.panel}`} style={{ maxWidth: '720px', margin: '0 auto' }}>
          <div className={styles.formGroup}>
            <label htmlFor="astro-name">Astrologer Display Name</label>
            <input
              id="astro-name"
              required
              placeholder="e.g. Acharya Dev Sharma"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="astro-bio">Bio & Consultation Approach</label>
            <textarea
              id="astro-bio"
              rows={3}
              placeholder="Plain-language Vedic Kundali, Marriage Bichar & practical daily remedies."
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="astro-exp">Years of Experience</label>
            <input
              id="astro-exp"
              type="number"
              min={0}
              max={60}
              value={form.experienceYears}
              onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Languages Spoken</label>
            <div className={styles.chipRow}>
              {LANGUAGE_OPTIONS.map((lang) => {
                const active = form.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    className={`${styles.btn} ${active ? styles.btnPrimary : ''}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        languages: active
                          ? prev.languages.length > 1
                            ? prev.languages.filter((l) => l !== lang)
                            : prev.languages
                          : [...prev.languages, lang],
                      }))
                    }
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Specialties</label>
            <div className={styles.chipRow}>
              {SPECIALTY_OPTIONS.map((spec) => {
                const active = form.specialties.includes(spec);
                return (
                  <button
                    key={spec}
                    type="button"
                    className={`${styles.btn} ${active ? styles.btnPrimary : ''}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        specialties: active
                          ? prev.specialties.length > 1
                            ? prev.specialties.filter((s) => s !== spec)
                            : prev.specialties
                          : [...prev.specialties, spec],
                      }))
                    }
                  >
                    {spec}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Consultation Modes Offered</label>
            <div className={styles.chipRow}>
              <button
                type="button"
                className={`${styles.btn} ${form.supportsChat ? styles.btnPrimary : ''}`}
                onClick={() => setForm((p) => ({ ...p, supportsChat: !p.supportsChat }))}
              >
                💬 Live Chat {form.supportsChat ? '✓' : ''}
              </button>
              <button
                type="button"
                className={`${styles.btn} ${form.supportsVideo ? styles.btnPrimary : ''}`}
                onClick={() => setForm((p) => ({ ...p, supportsVideo: !p.supportsVideo }))}
              >
                📹 Video Call {form.supportsVideo ? '✓' : ''}
              </button>
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Select Monthly User Quota Plan</label>
            <div className={styles.grid}>
              {Object.values(consultationsConfig.astrologerPlans).map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => setForm({ ...form, planCode: p.code as AstroPlanCode })}
                  className={styles.btn}
                  style={{
                    textAlign: 'left',
                    borderColor: form.planCode === p.code ? '#8b5cf6' : undefined,
                    background: form.planCode === p.code ? 'rgba(139,92,246,0.18)' : undefined,
                  }}
                >
                  <div><strong>{p.name} — ₹{p.monthlyPriceInr}/mo</strong></div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {p.dailyUsersLimit} users/day • {p.monthlyUsersLimit} users/month
                  </div>
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={busy} className={`${styles.btn} ${styles.btnPrimary}`} style={{ width: '100%' }}>
            {busy ? 'Creating Astrologer Dashboard...' : 'Activate Astrologer Dashboard'}
          </button>
        </form>
      </div>
    );
  }

  const dailyPct = Math.min(100, (quota.dailyUsersUsed / Math.max(1, quota.dailyUsersCap)) * 100);
  const monthlyPct = Math.min(100, (quota.monthlyUsersUsed / Math.max(1, quota.monthlyUsersLimit)) * 100);

  return (
    <div className={styles.container}>
      <div
        className={`glass-panel ${styles.panel}`}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <h1 className={styles.title} style={{ margin: 0 }}>{profile.displayName}</h1>
            <span
              style={{
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                background: 'rgba(16, 185, 129, 0.16)',
                color: 'var(--accent-emerald)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
              }}
            >
              <ShieldCheck size={12} style={{ display: 'inline', marginRight: '0.2rem' }} />
              {profile.kycStatus.toUpperCase()}
            </span>
          </div>
          <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Plan: <strong>{consultationsConfig.astrologerPlans[profile.planCode]?.name}</strong> •{' '}
            <Star size={13} fill="#fbbf24" color="#fbbf24" style={{ display: 'inline', marginRight: '0.2rem' }} />
            {profile.ratingAvg} ({profile.totalConsultations} sessions) • Earnings:{' '}
            <strong style={{ color: 'var(--accent-emerald)' }}>
              <IndianRupee size={13} style={{ display: 'inline' }} />
              {(profile.totalEarningsPaise / 100).toFixed(0)}
            </strong>
          </span>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            handleAction(
              { action: 'toggle_online', isOnline: !profile.isOnline },
              profile.isOnline ? 'You are now Offline.' : 'You are now Online!',
            )
          }
          className={`${styles.btn} ${profile.isOnline ? styles.btnPrimary : ''}`}
        >
          <Power size={15} style={{ display: 'inline', marginRight: '0.35rem' }} />
          {profile.isOnline ? 'Online (Accepting Users)' : 'Offline (Tap to Go Live)'}
        </button>
      </div>

      <div className={styles.chipRow} style={{ marginBottom: '1.25rem' }}>
        <button
          type="button"
          className={`${styles.btn} ${activeTab === 'workspace' ? styles.btnPrimary : ''}`}
          onClick={() => dispatch(setAstrologerTab('workspace'))}
        >
          <Briefcase size={15} style={{ display: 'inline', marginRight: '0.35rem' }} />
          Dashboard & Client Queue
        </button>
        <button
          type="button"
          className={`${styles.btn} ${activeTab === 'profile' ? styles.btnPrimary : ''}`}
          onClick={() => dispatch(setAstrologerTab('profile'))}
        >
          <UserCheck size={15} style={{ display: 'inline', marginRight: '0.35rem' }} />
          Astrologer Profile
        </button>
        <button
          type="button"
          className={`${styles.btn} ${activeTab === 'plans' ? styles.btnPrimary : ''}`}
          onClick={() => dispatch(setAstrologerTab('plans'))}
        >
          <CreditCard size={15} style={{ display: 'inline', marginRight: '0.35rem' }} />
          Plan & Daily User Top-Up
        </button>
      </div>

      {activeTab === 'workspace' && (
        <>
          <div className={styles.grid}>
            <div className={`glass-panel ${styles.panel}`}>
              <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Users size={18} color="#38bdf8" /> Today&apos;s User Limit ({quota.dayKey})
              </h2>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Served <strong>{quota.dailyUsersUsed}</strong> of <strong>{quota.dailyUsersCap}</strong> users today
                {quota.dailyTopupUsersAdded > 0 ? ` (+${quota.dailyTopupUsersAdded} daily top-up)` : ''}
              </p>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${dailyPct}%` }} />
              </div>
              <div className={styles.chipRow} style={{ marginTop: '0.65rem' }}>
                {Object.values(consultationsConfig.astrologerDailyTopUps).map((t) => (
                  <button
                    key={t.code}
                    type="button"
                    disabled={busy}
                    className={styles.btn}
                    onClick={() =>
                      handleAction(
                        { action: 'daily_topup', topupCode: t.code },
                        `Added +${t.extraUsers} daily users for today!`,
                      )
                    }
                  >
                    +{t.extraUsers} Users (₹{t.priceInr})
                  </button>
                ))}
              </div>
            </div>

            <div className={`glass-panel ${styles.panel}`}>
              <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>Monthly User Capacity ({quota.monthKey})</h2>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Served <strong>{quota.monthlyUsersUsed}</strong> of <strong>{quota.monthlyUsersLimit}</strong> monthly users
              </p>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${monthlyPct}%` }} />
              </div>
              <div style={{ marginTop: '0.65rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Modes active: {profile.supportsChat ? '💬 Chat' : ''} {profile.supportsVideo ? '📹 Video' : ''}
              </div>
            </div>
          </div>

          <div className={`glass-panel ${styles.panel}`}>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.1rem' }}>Incoming & Active User Consultations</h2>
            {sessions.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                No consultation requests yet. Keep your status Online so seekers can book 15m–2h sessions with you!
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                {sessions.map((s) => (
                  <div
                    key={s._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                      padding: '0.85rem 1rem',
                      borderRadius: '12px',
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--glass-border)',
                    }}
                  >
                    <div>
                      <strong>{s.userId?.name || 'Cosmic Seeker'}</strong> • {s.durationMinutes} min {s.mode} •{' '}
                      <span style={{ color: s.status === 'pending_accept' ? 'var(--accent-amber)' : 'var(--accent-emerald)', fontWeight: 700 }}>
                        {s.status}
                      </span>
                    </div>
                    <Link href={`/consultations/${s._id}`} className={`${styles.btn} ${styles.btnPrimary}`}>
                      Open Room <ArrowRight size={14} style={{ display: 'inline', marginLeft: '0.25rem' }} />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className={`glass-panel ${styles.panel}`}>
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>Edit Astrologer Public Profile</h2>
          <div className={styles.formGroup}>
            <label htmlFor="edit-astro-name">Display Name</label>
            <input
              id="edit-astro-name"
              required
              value={editProfile.displayName}
              onChange={(e) => setEditProfile({ ...editProfile, displayName: e.target.value })}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="edit-astro-bio">Bio & Guidance Style</label>
            <textarea
              id="edit-astro-bio"
              rows={3}
              value={editProfile.bio}
              onChange={(e) => setEditProfile({ ...editProfile, bio: e.target.value })}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="edit-astro-exp">Years of Experience</label>
            <input
              id="edit-astro-exp"
              type="number"
              min={0}
              max={70}
              value={editProfile.experienceYears}
              onChange={(e) => setEditProfile({ ...editProfile, experienceYears: Number(e.target.value) })}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Languages</label>
            <div className={styles.chipRow}>
              {LANGUAGE_OPTIONS.map((lang) => {
                const active = editProfile.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    className={`${styles.btn} ${active ? styles.btnPrimary : ''}`}
                    onClick={() =>
                      setEditProfile((prev) => ({
                        ...prev,
                        languages: active
                          ? prev.languages.length > 1
                            ? prev.languages.filter((l) => l !== lang)
                            : prev.languages
                          : [...prev.languages, lang],
                      }))
                    }
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Specialties</label>
            <div className={styles.chipRow}>
              {SPECIALTY_OPTIONS.map((spec) => {
                const active = editProfile.specialties.includes(spec);
                return (
                  <button
                    key={spec}
                    type="button"
                    className={`${styles.btn} ${active ? styles.btnPrimary : ''}`}
                    onClick={() =>
                      setEditProfile((prev) => ({
                        ...prev,
                        specialties: active
                          ? prev.specialties.length > 1
                            ? prev.specialties.filter((s) => s !== spec)
                            : prev.specialties
                          : [...prev.specialties, spec],
                      }))
                    }
                  >
                    {spec}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Consultation Modes</label>
            <div className={styles.chipRow}>
              <button
                type="button"
                className={`${styles.btn} ${editProfile.supportsChat ? styles.btnPrimary : ''}`}
                onClick={() => setEditProfile((p) => ({ ...p, supportsChat: !p.supportsChat }))}
              >
                💬 Live Chat {editProfile.supportsChat ? '✓' : ''}
              </button>
              <button
                type="button"
                className={`${styles.btn} ${editProfile.supportsVideo ? styles.btnPrimary : ''}`}
                onClick={() => setEditProfile((p) => ({ ...p, supportsVideo: !p.supportsVideo }))}
              >
                📹 Video Call {editProfile.supportsVideo ? '✓' : ''}
              </button>
            </div>
          </div>

          <button type="submit" disabled={busy} className={`${styles.btn} ${styles.btnPrimary}`}>
            {busy ? 'Saving Profile...' : 'Save Astrologer Profile'}
          </button>
        </form>
      )}

      {activeTab === 'plans' && (
        <div className={styles.grid}>
          <div className={`glass-panel ${styles.panel}`}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.1rem' }}>Monthly Astrologer Plans (User Limits)</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {Object.values(consultationsConfig.astrologerPlans).map((p) => (
                <button
                  key={p.code}
                  type="button"
                  disabled={busy || profile.planCode === p.code}
                  className={`${styles.btn} ${profile.planCode === p.code ? styles.btnPrimary : ''}`}
                  style={{ textAlign: 'left' }}
                  onClick={() => handleAction({ action: 'upgrade_plan', planCode: p.code }, `Switched to ${p.name}!`)}
                >
                  <div><strong>{p.name} — ₹{p.monthlyPriceInr}/mo</strong></div>
                  <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                    {p.dailyUsersLimit} users/day • {p.monthlyUsersLimit} users/month
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className={`glass-panel ${styles.panel}`}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.1rem' }}>
              <PlusCircle size={16} style={{ display: 'inline', marginRight: '0.35rem' }} />
              Daily User Top-Up Packs
            </h2>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Add extra users to today&apos;s limit ({quota.dayKey}) when your daily quota is full.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {Object.values(consultationsConfig.astrologerDailyTopUps).map((t) => (
                <button
                  key={t.code}
                  type="button"
                  disabled={busy}
                  className={styles.btn}
                  onClick={() =>
                    handleAction(
                      { action: 'daily_topup', topupCode: t.code },
                      `Added +${t.extraUsers} daily users for today!`,
                    )
                  }
                >
                  +{t.extraUsers} Daily Users — ₹{t.priceInr}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
