'use client';

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './PalmGuideDiagram.module.css';

interface PalmLineInfo {
  id: string;
  color: string;
  labelKey: string;
  defaultLabel: string;
  meaningKey: string;
  defaultMeaning: string;
}

const PALM_LINES: PalmLineInfo[] = [
  {
    id: 'heart',
    color: '#ec4899',
    labelKey: 'palm_line_heart',
    defaultLabel: 'Heart Line (Feelings & Family)',
    meaningKey: 'palm_line_heart_desc',
    defaultMeaning: 'Top curved line under fingers — shows love, kindness, and emotional balance.',
  },
  {
    id: 'head',
    color: '#38bdf8',
    labelKey: 'palm_line_head',
    defaultLabel: 'Head Line (Thinking & Decisions)',
    meaningKey: 'palm_line_head_desc',
    defaultMeaning: 'Middle line across the palm — shows learning style, logic, and practical decisions.',
  },
  {
    id: 'life',
    color: '#10b981',
    labelKey: 'palm_line_life',
    defaultLabel: 'Life Line (Energy & Health)',
    meaningKey: 'palm_line_life_desc',
    defaultMeaning: 'Curved line around the thumb — shows physical stamina, daily energy, and resilience.',
  },
  {
    id: 'fate',
    color: '#f59e0b',
    labelKey: 'palm_line_fate',
    defaultLabel: 'Fate Line (Work & Career Path)',
    meaningKey: 'palm_line_fate_desc',
    defaultMeaning: 'Vertical line near center of palm — shows career stability and steady hard work.',
  },
];

export default function PalmGuideDiagram() {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string>('life');
  const active = PALM_LINES.find((l) => l.id === selectedId) || PALM_LINES[0];

  return (
    <div className={styles.guideCard}>
      <svg
        viewBox="0 0 180 210"
        width="170"
        height="195"
        role="img"
        aria-label={t('palm_guide_title', 'Palm Line Map')}
        className={styles.palmSvg}
      >
        {/* Stylized Open Palm Outline */}
        <path
          d="M52,188 L46,132 C30,122 18,108 24,96 C30,86 44,96 52,108 L52,52 C52,44 64,44 65,52 L68,94 L72,34 C72,24 85,24 85,34 L87,90 L94,28 C94,18 107,18 107,28 L106,92 L117,42 C119,34 131,36 130,45 L121,115 C121,148 110,174 104,188 Z"
          fill="rgba(139, 92, 246, 0.10)"
          stroke="rgba(226, 232, 240, 0.45)"
          strokeWidth="2"
        />
        {/* Heart Line */}
        <path
          d="M122,102 Q96,105 64,92"
          fill="none"
          stroke="#ec4899"
          strokeWidth={selectedId === 'heart' ? 4.5 : 2.5}
          strokeLinecap="round"
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('heart')}
        />
        {/* Head Line */}
        <path
          d="M62,114 Q92,118 118,128"
          fill="none"
          stroke="#38bdf8"
          strokeWidth={selectedId === 'head' ? 4.5 : 2.5}
          strokeLinecap="round"
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('head')}
        />
        {/* Life Line */}
        <path
          d="M60,112 Q84,136 78,176"
          fill="none"
          stroke="#10b981"
          strokeWidth={selectedId === 'life' ? 4.5 : 2.5}
          strokeLinecap="round"
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('life')}
        />
        {/* Fate Line */}
        <path
          d="M90,176 L92,106"
          fill="none"
          stroke="#f59e0b"
          strokeWidth={selectedId === 'fate' ? 4.5 : 2.5}
          strokeDasharray="4 3"
          strokeLinecap="round"
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('fate')}
        />
      </svg>

      <div>
        <div className={styles.hintText}>
          {t('palm_guide_hint', 'Tap any line to see what it means:')}
        </div>
        <div className={styles.pillRow}>
          {PALM_LINES.map((line) => (
            <button
              key={line.id}
              type="button"
              onClick={() => setSelectedId(line.id)}
              className={styles.linePill}
              style={{
                background: selectedId === line.id ? line.color : 'rgba(255,255,255,0.06)',
                color: selectedId === line.id ? '#0f172a' : 'var(--text-color)',
                border: `1px solid ${line.color}`,
              }}
            >
              {t(line.labelKey, line.defaultLabel)}
            </button>
          ))}
        </div>
        <div className={styles.descBox} style={{ borderLeft: `3px solid ${active.color}` }}>
          <strong style={{ color: active.color }}>{t(active.labelKey, active.defaultLabel)}:</strong>{' '}
          {t(active.meaningKey, active.defaultMeaning)}
        </div>
      </div>
    </div>
  );
}
