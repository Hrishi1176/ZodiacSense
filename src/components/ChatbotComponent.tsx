'use client';

import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/context/ToastContext';
import { Sparkles, Send, HelpCircle } from 'lucide-react';

type ChatMessage = {
  id: string;
  role: 'user' | 'ai';
  content: string;
};

const SUGGESTED_BY_LANG: Record<string, string[]> = {
  en: [
    'When will my job or income get better?',
    'How will my marriage and family life be?',
    'What is happening in my current life period?',
    'What free daily habit can help remove my worries?',
  ],
  hi: [
    'मेरी नौकरी और कमाई कब बेहतर होगी?',
    'मेरा विवाह और पारिवारिक जीवन कैसा रहेगा?',
    'मेरी अभी चल रही दशा का क्या असर है?',
    'बिना पैसे खर्च किए कौन-सा आसान उपाय करूँ?',
  ],
  bn: [
    'আমার চাকরি ও আয় কবে আরও ভালো হবে?',
    'আমার বিয়ে ও পারিবারিক জীবন কেমন কাটবে?',
    'বর্তমান দশা বা সময়টি আমার জন্য কেমন?',
    'টাকা খরচ না করে কী সহজ দৈনন্দিন প্রতিকার করব?',
  ],
};

export default function ChatbotComponent({
  readingId,
  language,
}: {
  readingId: string;
  language: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [remainingQuota, setRemainingQuota] = useState<number>(3);
  const [limitQuota, setLimitQuota] = useState<number>(3);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const { showToast } = useToast();
  const { t, i18n } = useTranslation();
  const trimmedInput = input.trim();
  const suggestedQueries = SUGGESTED_BY_LANG[i18n.language] || SUGGESTED_BY_LANG.en;

  useEffect(() => {
    fetch('/api/user/quota')
      .then((res) => res.json())
      .then((data) => {
        if (data?.remaining?.chatbot !== undefined) {
          setRemainingQuota(data.remaining.chatbot);
          setLimitQuota(data.limits?.chatbot || 3);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const sendQuery = async (queryText: string) => {
    if (!queryText || loading) return;

    const userMsg = queryText;
    const nextHistory = messages.slice(-6);
    setInput('');
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: userMsg }]);
    setLoading(true);

    try {
      const res = await fetch('/api/birth-chart/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readingId,
          message: userMsg,
          history: nextHistory,
          language,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        showToast(data.error || t('chat_err_response'), 'error');
        setMessages((prev) => prev.slice(0, -1));
        setInput(userMsg);
      } else {
        setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'ai', content: data.reply }]);
        if (data.remainingQuota !== undefined) {
          setRemainingQuota(data.remainingQuota);
          if (data.limit !== undefined) setLimitQuota(data.limit);
        }
      }
    } catch (err) {
      console.error(err);
      showToast(t('chat_err_connection'), 'error');
      setMessages((prev) => prev.slice(0, -1));
      setInput(userMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuery(trimmedInput);
  };

  return (
    <div
      style={{
        marginTop: '2.5rem',
        background: 'var(--surface-subtle)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(139, 92, 246, 0.35)',
        borderRadius: '20px',
        overflow: 'hidden',
        boxShadow: '0 12px 36px -4px rgba(0, 0, 0, 0.5)',
      }}
    >
      <div
        style={{
          padding: 'clamp(0.85rem, 3vw, 1.2rem) clamp(0.9rem, 3vw, 1.5rem)',
          background: 'linear-gradient(90deg, rgba(139, 92, 246, 0.18) 0%, rgba(59, 130, 246, 0.12) 100%)',
          borderBottom: '1px solid rgba(139, 92, 246, 0.25)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 12px rgba(139, 92, 246, 0.5)',
            }}
          >
            <Sparkles size={18} color="#fff" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-color-strong)', fontWeight: 600 }}>
              {t('chat_title', { defaultValue: 'Ask Simple Questions About Your Chart' })}
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {t('chat_subtitle', { defaultValue: 'Clear answers grounded in your verified chart & free daily remedies' })}
            </span>
          </div>
        </div>

        <div
          style={{
            fontSize: '0.82rem',
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            background: remainingQuota > 0 ? 'rgba(139, 92, 246, 0.2)' : 'rgba(239, 68, 68, 0.2)',
            border: remainingQuota > 0 ? '1px solid rgba(139, 92, 246, 0.4)' : '1px solid rgba(239, 68, 68, 0.4)',
            color: remainingQuota > 0 ? '#c084fc' : '#fca5a5',
            fontWeight: 500,
          }}
        >
          {remainingQuota} / {limitQuota} {t('chat_remaining_label', { defaultValue: 'daily questions left' })}
        </div>
      </div>

      {messages.length === 0 && (
        <div style={{ padding: 'clamp(0.85rem, 3vw, 1.25rem) clamp(0.9rem, 3vw, 1.5rem) 0.5rem', borderBottom: '1px dashed rgba(255, 255, 255, 0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-color-soft)', fontSize: '0.85rem', marginBottom: '0.75rem', fontWeight: 500 }}>
            <HelpCircle size={15} color="#a78bfa" />
            <span>{t('chat_suggested_title', { defaultValue: 'Tap a quick question:' })}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {suggestedQueries.map((sq, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => sendQuery(sq)}
                disabled={loading || remainingQuota <= 0}
                style={{
                  background: 'var(--glass-bg)',
                  border: '1px solid rgba(139, 92, 246, 0.25)',
                  color: 'var(--text-color)',
                  padding: '0.45rem 0.9rem',
                  borderRadius: '12px',
                  fontSize: '0.82rem',
                  cursor: loading || remainingQuota <= 0 ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s ease',
                  textAlign: 'left',
                }}
              >
                💬 {sq}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          padding: 'clamp(0.85rem, 3vw, 1.5rem)',
          maxHeight: '460px',
          overflowY: 'auto',
          overflowX: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: msg.role === 'user' ? 'min(85%, 560px)' : 'min(95%, 720px)',
              wordBreak: 'break-word',
            }}
          >
            <div
              style={{
                padding: '0.9rem 1.25rem',
                borderRadius: '16px',
                background:
                  msg.role === 'user'
                    ? 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)'
                    : 'var(--surface-elevated)',
                border:
                  msg.role === 'user'
                    ? '1px solid rgba(139, 92, 246, 0.5)'
                    : '1px solid var(--glass-border)',
                color: msg.role === 'user' ? '#ffffff' : 'var(--text-color-strong)',
                fontSize: '0.95rem',
                lineHeight: 1.6,
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                borderBottomRightRadius: msg.role === 'user' ? 2 : '16px',
                borderBottomLeftRadius: msg.role === 'ai' ? 2 : '16px',
              }}
            >
              {msg.role === 'user' ? (
                msg.content
              ) : (
                <div className="markdown-body" style={{ color: 'var(--text-color-strong)' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div
            style={{
              alignSelf: 'flex-start',
              background: 'var(--surface-elevated)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              padding: '0.75rem 1.25rem',
              borderRadius: '16px',
              color: 'var(--color-primary)',
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <Sparkles size={16} className="animate-spin" />
            <span>{t('chat_loading', { defaultValue: 'Checking your chart...' })}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSend}
        style={{
          display: 'flex',
          borderTop: '1px solid var(--glass-border)',
          background: 'var(--surface-input-bar)',
          padding: '0.45rem',
          alignItems: 'center',
          gap: '0.4rem',
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            remainingQuota > 0
              ? t('chat_placeholder', { defaultValue: 'Ask anything about work, marriage, health, or simple remedies...' })
              : t('chat_limit_placeholder', { defaultValue: `Daily limit reached (${limitQuota} queries max). Resets tomorrow.` })
          }
          style={{
            flex: 1,
            minWidth: 0,
            padding: '0.75rem 0.9rem',
            background: 'transparent',
            border: 'none',
            color: 'var(--text-color-strong)',
            fontSize: '0.95rem',
            outline: 'none',
          }}
          disabled={loading || remainingQuota <= 0}
        />
        <button
          type="submit"
          disabled={loading || !trimmedInput || remainingQuota <= 0}
          style={{
            flexShrink: 0,
            minHeight: '44px',
            padding: '0.7rem 1.15rem',
            background:
              loading || !trimmedInput || remainingQuota <= 0
                ? 'rgba(255, 255, 255, 0.1)'
                : 'linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontWeight: 600,
            cursor: loading || !trimmedInput || remainingQuota <= 0 ? 'not-allowed' : 'pointer',
            opacity: loading || !trimmedInput || remainingQuota <= 0 ? 0.5 : 1,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            transition: 'all 0.2s ease',
          }}
        >
          <span>{t('chat_ask', { defaultValue: 'Ask' })}</span>
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
