'use client';

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertTriangle, HeartHandshake } from 'lucide-react';
import AudioReadAloud from './AudioReadAloud';
import type { PlainSummaryCardData, TrafficLight } from '@/lib/plainSummary';

interface PlainSummaryCardProps {
  summary: PlainSummaryCardData;
  language?: string;
}

const LIGHT_STYLES: Record<TrafficLight, { badge: string; bg: string; border: string; textColor: string }> = {
  green: {
    badge: '🟢',
    bg: 'rgba(16, 185, 129, 0.10)',
    border: 'rgba(16, 185, 129, 0.35)',
    textColor: 'var(--accent-emerald)',
  },
  yellow: {
    badge: '🟡',
    bg: 'rgba(245, 158, 11, 0.10)',
    border: 'rgba(245, 158, 11, 0.35)',
    textColor: 'var(--accent-amber)',
  },
  red: {
    badge: '🔴',
    bg: 'rgba(239, 68, 68, 0.10)',
    border: 'rgba(239, 68, 68, 0.35)',
    textColor: 'var(--accent-rose)',
  },
};

export default function PlainSummaryCard({ summary, language }: PlainSummaryCardProps) {
  const { t } = useTranslation();
  const theme = LIGHT_STYLES[summary.trafficLight] || LIGHT_STYLES.yellow;

  return (
    <section
      aria-label={t('plain_summary_title', '30-Second Easy Summary')}
      style={{
        padding: '1.35rem',
        marginBottom: '1.5rem',
        borderRadius: '18px',
        background: theme.bg,
        border: `1.5px solid ${theme.border}`,
        boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.85rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
        <div style={{ flex: 1, minWidth: 'min(100%, 220px)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: theme.textColor, marginBottom: '0.35rem' }}>
            {theme.badge} {t('plain_summary_title', 'Easy 30-Second Summary')}
          </div>
          <h3 style={{ margin: 0, fontSize: 'clamp(1.02rem, 3.2vw, 1.15rem)', lineHeight: 1.45, color: 'var(--text-color-strong)', overflowWrap: 'anywhere' }}>
            {summary.headline}
          </h3>
          {summary.subline && (
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.92rem', color: 'var(--text-color-soft)', lineHeight: 1.55, overflowWrap: 'anywhere' }}>
              {summary.subline}
            </p>
          )}
        </div>
        <AudioReadAloud text={summary.spokenScript} language={language} />
      </div>

      {summary.lifeAreas.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
            gap: '0.75rem',
            marginTop: '1rem',
            marginBottom: '1rem',
          }}
        >
          {summary.lifeAreas.map((area) => {
            const areaTheme = LIGHT_STYLES[area.status];
            return (
              <div
                key={area.key}
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '12px',
                  background: 'var(--surface-subtle)',
                  border: `1px solid ${areaTheme.border}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem', fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-color-strong)' }}>
                  <span>{areaTheme.badge} {area.label}</span>
                  <span>{'⭐'.repeat(Math.min(5, Math.max(1, area.rating)))}</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-color-soft)', lineHeight: 1.45 }}>
                  {area.plainNote}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.8rem' }}>
        {summary.doList.length > 0 && (
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.86rem', color: 'var(--accent-emerald)', marginBottom: '0.35rem' }}>
              <CheckCircle2 size={15} />
              <span>{t('plain_do_title', 'What Helps You')}</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.84rem', color: 'var(--text-color-soft)', lineHeight: 1.5 }}>
              {summary.doList.map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
          </div>
        )}

        {summary.avoidList.length > 0 && (
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.86rem', color: 'var(--accent-amber)', marginBottom: '0.35rem' }}>
              <AlertTriangle size={15} />
              <span>{t('plain_avoid_title', 'Be Careful With')}</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.84rem', color: 'var(--text-color-soft)', lineHeight: 1.5 }}>
              {summary.avoidList.map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
          </div>
        )}

        {summary.freeRemedy && (
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: 'rgba(139, 92, 246, 0.10)', border: '1px solid rgba(139, 92, 246, 0.28)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.86rem', color: 'var(--color-primary)', marginBottom: '0.35rem' }}>
              <HeartHandshake size={15} />
              <span>{t('plain_remedy_title', 'Simple Free Habit')}</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-color-soft)', lineHeight: 1.5 }}>
              {summary.freeRemedy}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
