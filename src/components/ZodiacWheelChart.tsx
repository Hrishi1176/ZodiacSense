'use client';

import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TbPlanet, TbSunMoon, TbComet } from 'react-icons/tb';
import { FaSun, FaMoon, FaMars, FaMercury, FaVenus, FaStar } from 'react-icons/fa';
import type { IconType } from 'react-icons';
import GoldDefs from './GoldDefs';
import styles from './ZodiacWheelChart.module.css';

export interface WheelPlanet {
  planet: string;
  sign: string;
  house: number;
  dignity?: string;
  isRetrograde?: boolean;
}

interface ZodiacWheelChartProps {
  ascendant: string;
  planets: WheelPlanet[];
}

const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

const SIMPLE_HOUSE_LABEL: Record<number, string> = {
  1: 'Self & Health',
  2: 'Savings & Family',
  3: 'Courage & Skills',
  4: 'Home & Peace',
  5: 'Study & Children',
  6: 'Work & Daily Routine',
  7: 'Marriage & Partners',
  8: 'Deep Changes',
  9: 'Luck & Learning',
  10: 'Career & Respect',
  11: 'Income & Friends',
  12: 'Rest & Travel',
};

export const PLANET_ICONS: Record<string, IconType> = {
  Sun: FaSun, Moon: FaMoon, Mars: FaMars, Mercury: FaMercury,
  Jupiter: FaStar, Venus: FaVenus, Saturn: TbPlanet, Rahu: TbSunMoon, Ketu: TbComet,
};

export const PLANET_ICON_COLORS: Record<string, string> = {
  Sun: '#fbbf24', Moon: '#e2e8f0', Mars: '#ef4444', Mercury: '#34d399',
  Jupiter: '#f59e0b', Venus: '#f472b6', Saturn: '#a78bfa', Rahu: '#94a3b8', Ketu: '#22d3ee',
};

const CX = 220;
const CY = 220;
const R_OUTER_RING = 214;
const R_TICK_OUT = 209;
const R_TICK_IN = 203;
const R_BAND_OUT = 202;
const R_BAND_IN = 148;
const R_GLYPH = 175;
const R_HOUSE = 137;
const R_PLANET = 104;
const R_PLANET_ALT = 80;
const R_CENTER = 60;

const DEG = Math.PI / 180;

function polar(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = (-90 - angleDeg) * DEG;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

function wedgePath(a0: number, a1: number, rOut: number, rIn: number): string {
  const p1 = polar(a0, rOut);
  const p2 = polar(a1, rOut);
  const p3 = polar(a1, rIn);
  const p4 = polar(a0, rIn);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 0 1 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function dignityHaloClass(dignity?: string): string {
  if (dignity === 'Exalted') return styles.plExalted;
  if (dignity === 'Debilitated') return styles.plDebilitated;
  if (dignity === 'Own Sign' || dignity === 'Moolatrikona') return styles.plOwnSign;
  return styles.plNeutral;
}

function dignityIconClass(dignity?: string): string {
  if (dignity === 'Exalted') return styles.piStrong;
  if (dignity === 'Debilitated') return styles.piWeak;
  if (dignity === 'Own Sign' || dignity === 'Moolatrikona') return styles.piOwn;
  return styles.piNeutral;
}

export default function ZodiacWheelChart({ ascendant, planets }: ZodiacWheelChartProps) {
  const { t } = useTranslation();
  const [selectedPlanet, setSelectedPlanet] = useState<WheelPlanet | null>(null);
  const signName = (s: string) => t(`signs.${s}`, s);
  const planetName = (p: string) => t(`planets.${p}`, p);
  const ascIdx = Math.max(0, SIGNS.indexOf(ascendant));
  const ascSlug = (ascendant || 'aries').toLowerCase().trim();

  const sectors = useMemo(() => {
    return Array.from({ length: 12 }, (_, k) => ({
      house: k + 1,
      signIdx: (ascIdx + k) % 12,
      centerAngle: k * 30,
    }));
  }, [ascIdx]);

  const planetsBySign = useMemo(() => {
    const map = new Map<string, WheelPlanet[]>();
    for (const p of planets) {
      const list = map.get(p.sign) || [];
      list.push(p);
      map.set(p.sign, list);
    }
    return map;
  }, [planets]);

  const placements = useMemo(() => {
    const result: Array<{ planet: WheelPlanet; angle: number; radius: number; delay: number; showLabel: boolean }> = [];
    let i = 0;
    for (const sector of sectors) {
      const list = planetsBySign.get(SIGNS[sector.signIdx]) || [];
      const n = list.length;
      list.forEach((p, j) => {
        const spread = Math.min(16, 40 / Math.max(1, n));
        const angle = sector.centerAngle + (j - (n - 1) / 2) * spread;
        const radius = n > 4 ? (j % 2 === 0 ? R_PLANET : R_PLANET_ALT) : R_PLANET;
        result.push({ planet: p, angle, radius, delay: 0.35 + i * 0.07, showLabel: n <= 2 });
        i += 1;
      });
    }
    return result;
  }, [sectors, planetsBySign]);

  return (
    <div className={styles.wheelWrap}>
      <GoldDefs />
      <svg
        viewBox="0 0 440 440"
        className={styles.wheel}
        role="img"
        aria-label={`${t('report_chart_title')}, ${t('report_chart_center', 'Your Rising Sign')} ${signName(ascendant)}`}
      >
        <defs>
          <radialGradient id="zwBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(139,92,246,0.14)" />
            <stop offset="55%" stopColor="rgba(56,189,248,0.05)" />
            <stop offset="100%" stopColor="rgba(5,5,26,0)" />
          </radialGradient>
          <linearGradient id="zwRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
          <linearGradient id="zwAsc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(251,191,36,0.28)" />
            <stop offset="100%" stopColor="rgba(236,72,153,0.16)" />
          </linearGradient>
          <clipPath id="zwCenterClip">
            <circle cx={CX} cy={CY - 16} r={21} />
          </clipPath>
        </defs>

        <circle cx={CX} cy={CY} r={R_OUTER_RING + 6} className={styles.wheelDisc} />
        <circle cx={CX} cy={CY} r={R_OUTER_RING + 6} fill="url(#zwBg)" />

        <circle
          className={styles.spinRing}
          cx={CX}
          cy={CY}
          r={R_OUTER_RING}
          fill="none"
          stroke="url(#zwRing)"
          strokeWidth="1.4"
          strokeDasharray="3 9"
          opacity="0.85"
        />
        <circle
          className={styles.spinRingReverse}
          cx={CX}
          cy={CY}
          r={R_TICK_OUT + 2.5}
          fill="none"
          stroke="rgba(139,92,246,0.4)"
          strokeWidth="0.6"
        />

        <g>
          {Array.from({ length: 12 }, (_, i) => {
            const a = i * 30 + 15;
            const p1 = polar(a, R_TICK_IN);
            const p2 = polar(a, R_TICK_OUT);
            return (
              <line
                key={i}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="rgba(56,189,248,0.35)"
                strokeWidth="1"
              />
            );
          })}
        </g>

        {sectors.map((s, k) => {
          const isAsc = k === 0;
          const a0 = s.centerAngle - 15;
          const a1 = s.centerAngle + 15;
          const glyphPos = polar(s.centerAngle, R_GLYPH);
          const housePos = polar(s.centerAngle, R_HOUSE);
          const separator = polar(a0, R_BAND_IN);
          const separatorOut = polar(a0, R_BAND_OUT);
          return (
            <g key={s.signIdx} className={styles.sector} style={{ animationDelay: `${k * 0.055}s` }}>
              <title>{`${signName(SIGNS[s.signIdx])} — ${t('report_house')} ${s.house}`}</title>
              <path
                d={wedgePath(a0, a1, R_BAND_OUT, R_BAND_IN)}
                className={isAsc ? styles.sectorFillAsc : styles.sectorFill}
              />
              <line
                x1={separator.x}
                y1={separator.y}
                x2={separatorOut.x}
                y2={separatorOut.y}
                stroke="rgba(139,92,246,0.4)"
                strokeWidth="0.8"
              />
              <text
                x={glyphPos.x}
                y={glyphPos.y}
                className={`${styles.signNameText} ${isAsc ? styles.signNameTextAsc : ''}`}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {signName(SIGNS[s.signIdx])}
              </text>
              <text
                x={housePos.x}
                y={housePos.y}
                className={styles.houseNum}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {s.house}
              </text>
            </g>
          );
        })}

        <circle cx={CX} cy={CY} r={R_BAND_IN} fill="none" stroke="rgba(56,189,248,0.3)" strokeWidth="0.9" />
        <circle cx={CX} cy={CY} r={R_PLANET + 16} fill="none" stroke="rgba(139,92,246,0.14)" strokeWidth="0.7" strokeDasharray="2 6" />
        <circle cx={CX} cy={CY} r={R_CENTER + 8} fill="none" stroke="rgba(139,92,246,0.25)" strokeWidth="0.8" />

        {placements.map(({ planet, angle, radius, delay, showLabel }) => {
          const pos = polar(angle, radius);
          const PlanetIcon = PLANET_ICONS[planet.planet] || FaStar;
          const iconSize = showLabel ? 17 : 13;
          return (
            <g
              key={planet.planet}
              className={styles.planet}
              style={{ animationDelay: `${delay}s`, cursor: 'pointer' }}
              onClick={() => setSelectedPlanet(planet)}
            >
              <title>{`${planetName(planet.planet)} — ${signName(planet.sign)} (${t('report_house')} ${planet.house})${planet.isRetrograde ? ` — ${t('report_retrograde')}` : ''}`}</title>
              <circle cx={pos.x} cy={pos.y} r="13" className={`${styles.planetHalo} ${dignityHaloClass(planet.dignity)}`} />
              <PlanetIcon
                x={pos.x - iconSize / 2}
                y={pos.y - iconSize / 2}
                width={iconSize}
                height={iconSize}
                className={`${styles.planetIcon} ${dignityIconClass(planet.dignity)}`}
                title={planetName(planet.planet)}
              />
              {planet.isRetrograde && (
                <g>
                  <circle cx={pos.x + 12} cy={pos.y - 11} r="4.6" className={styles.retroBadge} />
                  <text
                    x={pos.x + 12}
                    y={pos.y - 11}
                    className={styles.retroBadgeText}
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    R
                  </text>
                </g>
              )}
              {showLabel && (
                <>
                  <text x={pos.x} y={pos.y + 21} className={styles.planetLabel} textAnchor="middle" dominantBaseline="central">
                    {planetName(planet.planet)}
                  </text>
                  <text x={pos.x} y={pos.y + 30} className={styles.planetHouse} textAnchor="middle" dominantBaseline="central">
                    {t('report_house')} {planet.house}
                  </text>
                </>
              )}
            </g>
          );
        })}

        <g className={styles.centerCore}>
          <circle cx={CX} cy={CY} r={R_CENTER} className={styles.centerFill} />
          <circle cx={CX} cy={CY} r={R_CENTER} fill="none" stroke="url(#zwRing)" strokeWidth="1.2" opacity="0.8" />
          <circle cx={CX} cy={CY - 16} r={21} className={styles.centerMedallionBg} />
          <image
            href={`/zodiacs/${ascSlug}.png`}
            x={CX - 21}
            y={CY - 37}
            width={42}
            height={42}
            clipPath="url(#zwCenterClip)"
            preserveAspectRatio="xMidYMid slice"
            className={styles.centerGlyphIcon}
          />
          <circle cx={CX} cy={CY - 16} r={21} className={styles.centerMedallionRing} />

          <text x={CX} y={CY + 18} className={styles.centerLabel} textAnchor="middle" dominantBaseline="central">
            {t('report_chart_center', 'Your Rising Sign')}
          </text>
          <text x={CX} y={CY + 33} className={styles.centerSub} textAnchor="middle" dominantBaseline="central">
            {signName(ascendant)}
          </text>
        </g>
      </svg>

      {selectedPlanet && (
        <div
          style={{
            marginTop: '0.8rem',
            padding: '0.75rem 1rem',
            borderRadius: '12px',
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(139, 92, 246, 0.4)',
            fontSize: '0.86rem',
            color: 'var(--text-color-soft)',
            textAlign: 'center',
          }}
        >
          <strong style={{ color: 'var(--text-color-strong)' }}>
            {planetName(selectedPlanet.planet)}
          </strong>{' '}
          — {signName(selectedPlanet.sign)} · {t('report_house')} {selectedPlanet.house} ({SIMPLE_HOUSE_LABEL[selectedPlanet.house] || ''})
          {selectedPlanet.dignity ? ` · ${selectedPlanet.dignity}` : ''}
          {selectedPlanet.isRetrograde ? ` (${t('report_retrograde')})` : ''}
        </div>
      )}

      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <i className={`${styles.legendDot} ${styles.lgExalted}`} /> {t('dignity_exalted')}
        </span>
        <span className={styles.legendItem}>
          <i className={`${styles.legendDot} ${styles.lgOwnSign}`} /> {t('dignity_own_sign')}
        </span>
        <span className={styles.legendItem}>
          <i className={`${styles.legendDot} ${styles.lgDebilitated}`} /> {t('dignity_debilitated')}
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendRetro}>R</span> {t('report_retrograde')}
        </span>
      </div>
    </div>
  );
}
