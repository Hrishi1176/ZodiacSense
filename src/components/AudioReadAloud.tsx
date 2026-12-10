'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Volume2, Pause, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface AudioReadAloudProps {
  text: string;
  language?: string; // 'en' | 'hi' | 'bn' | 'English' | 'Hindi' | 'Bengali'
}

function mapVoiceLang(lang?: string): string {
  const lower = (lang || 'en').toLowerCase();
  if (lower.startsWith('hi')) return 'hi-IN';
  if (lower.startsWith('bn')) return 'bn-IN';
  return 'en-IN';
}

const emptySubscribe = () => () => {};

export default function AudioReadAloud({ text, language }: AudioReadAloudProps) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const supported = useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
    () => false,
  );

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [text, language, i18n.language]);

  if (!supported || !text.trim()) return null;

  const targetLang = mapVoiceLang(language || i18n.language);

  const handlePlay = () => {
    const synth = window.speechSynthesis;
    if (status === 'paused') {
      synth.resume();
      setStatus('playing');
      return;
    }

    synth.cancel();
    const cleanText = text
      .replace(/[#*_`|>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = targetLang;
    utterance.rate = 0.92; // Slightly slower pace for effortless everyday comprehension

    const voices = synth.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (matched) utterance.voice = matched;

    utterance.onend = () => setStatus('idle');
    utterance.onerror = () => setStatus('idle');

    setStatus('playing');
    synth.speak(utterance);
  };

  const handlePause = () => {
    window.speechSynthesis.pause();
    setStatus('paused');
  };

  const handleStop = () => {
    window.speechSynthesis.cancel();
    setStatus('idle');
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
      {status === 'playing' ? (
        <button
          type="button"
          onClick={handlePause}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.5rem 1rem',
            borderRadius: '999px',
            background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
            color: '#fff',
            fontWeight: 700,
            fontSize: '0.88rem',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <Pause size={16} />
          <span>{t('audio_pause', 'Pause Voice')}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePlay}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.5rem 1rem',
            borderRadius: '999px',
            background: 'linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)',
            color: '#fff',
            fontWeight: 700,
            fontSize: '0.88rem',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
          }}
        >
          <Volume2 size={16} />
          <span>{status === 'paused' ? t('audio_resume', 'Resume Voice') : t('audio_listen', 'Listen Summary')}</span>
        </button>
      )}

      {status !== 'idle' && (
        <button
          type="button"
          onClick={handleStop}
          aria-label={t('audio_stop', 'Stop Voice')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.45rem 0.75rem',
            borderRadius: '999px',
            background: 'rgba(239, 68, 68, 0.16)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fca5a5',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <Square size={13} />
          <span>{t('audio_stop', 'Stop')}</span>
        </button>
      )}
    </div>
  );
}
