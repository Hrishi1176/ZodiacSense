'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client';
import { Mic, MicOff, Video, VideoOff, PhoneOff, PhoneCall, ChevronDown, ChevronUp, Send, Star } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import styles from './page.module.css';

interface ConsultationDoc {
  _id: string;
  mode: 'chat' | 'video';
  durationMinutes: number;
  status: 'pending_accept' | 'active' | 'completed' | 'refunded' | 'cancelled';
  endsAt?: string;
  userRating?: number;
}

interface ChatMessageItem {
  _id: string;
  senderRole: 'user' | 'astrologer';
  body: string;
  createdAt: string;
}

export default function ConsultationRoomPage() {
  const params = useParams<{ id: string }>();
  const sessionId = params.id;
  const { showToast } = useToast();

  const [consultation, setConsultation] = useState<ConsultationDoc | null>(null);
  const [astroName, setAstroName] = useState<string>('Astrologer');
  const [viewerRole, setViewerRole] = useState<'user' | 'astrologer'>('user');
  const [attachedResult, setAttachedResult] = useState<string | null>(null);
  const [showChartDrawer, setShowChartDrawer] = useState(false);

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  // Video state (LiveKit Cloud/VPS + local fallback preview)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [videoConnected, setVideoConnected] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [audioOnlyFallback, setAudioOnlyFallback] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);

  const fetchRoomState = useCallback(async () => {
    try {
      const [detailRes, msgRes] = await Promise.all([
        fetch(`/api/consultations/${sessionId}`, { cache: 'no-store' }),
        fetch(`/api/consultations/${sessionId}/messages`, { cache: 'no-store' }),
      ]);
      if (detailRes.ok) {
        const d = (await detailRes.json()) as {
          consultation: ConsultationDoc;
          astrologer?: { displayName?: string };
          viewerRole: 'user' | 'astrologer';
          attachedReading?: { result?: string } | null;
        };
        setConsultation(d.consultation);
        if (d.astrologer?.displayName) setAstroName(d.astrologer.displayName);
        setViewerRole(d.viewerRole);
        if (d.attachedReading?.result) setAttachedResult(d.attachedReading.result);
      }
      if (msgRes.ok) {
        const md = (await msgRes.json()) as { messages: ChatMessageItem[] };
        setMessages(md.messages || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [sessionId]);

  useEffect(() => {
    const initId = setTimeout(() => {
      void fetchRoomState();
    }, 0);
    const timer = setInterval(() => {
      void fetchRoomState();
    }, 3000);
    return () => {
      clearTimeout(initId);
      clearInterval(timer);
    };
  }, [fetchRoomState]);

  // Countdown timer
  useEffect(() => {
    if (!consultation?.endsAt || consultation.status !== 'active') return;
    const updateTick = () => {
      const diff = Math.max(0, Math.floor((new Date(consultation.endsAt!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTick();
    const id = setInterval(updateTick, 1000);
    return () => clearInterval(id);
  }, [consultation?.endsAt, consultation?.status]);

  // Cleanup media streams on unmount
  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const connectVideo = async () => {
    try {
      const tokRes = await fetch(`/api/consultations/${sessionId}/token`, { method: 'POST' });
      const tokData = (await tokRes.json()) as {
        token: string | null;
        serverUrl: string | null;
        fallbackMode: boolean;
      };

      if (tokData.token && tokData.serverUrl) {
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
          if (track.kind === Track.Kind.Video && remoteVideoRef.current) {
            track.attach(remoteVideoRef.current);
          } else if (track.kind === Track.Kind.Audio) {
            const el = track.attach();
            document.body.appendChild(el);
          }
        });

        await room.connect(tokData.serverUrl, tokData.token);
        await room.localParticipant.setMicrophoneEnabled(true);
        await room.localParticipant.setCameraEnabled(!audioOnlyFallback);
        setVideoConnected(true);
        showToast('Connected to live video room!', 'success', 'Video Live');
      } else if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: !audioOnlyFallback, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setVideoConnected(true);
        showToast('Local preview active (LiveKit keys not configured in dev).', 'info', 'Preview Mode');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Camera/Mic permission required.', 'error');
    }
  };

  const toggleAudioOnly = async () => {
    const nextAudioOnly = !audioOnlyFallback;
    setAudioOnlyFallback(nextAudioOnly);
    setCamEnabled(!nextAudioOnly);
    if (roomRef.current) {
      await roomRef.current.localParticipant.setCameraEnabled(!nextAudioOnly);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !nextAudioOnly;
      });
    }
    showToast(nextAudioOnly ? 'Switched to Audio-Only (low data mode).' : 'Camera restored.', 'info');
  };

  const toggleMic = async () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (roomRef.current) {
      await roomRef.current.localParticipant.setMicrophoneEnabled(next);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
  };

  const sendAction = async (action: 'accept' | 'decline' | 'complete' | 'extend' | 'rate', extra?: Record<string, unknown>) => {
    try {
      const res = await fetch(`/api/consultations/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Action failed');
      await fetchRoomState();
      if (action === 'extend') showToast('Session extended!', 'success');
      if (action === 'complete') showToast('Consultation completed.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      const res = await fetch(`/api/consultations/${sessionId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text }),
      });
      const data = (await res.json()) as { error?: string; message?: ChatMessageItem };
      if (!res.ok) {
        setDraft(text);
        showToast(data.error || 'Message rejected', 'warning');
        return;
      }
      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
    } catch {
      setDraft(text);
    }
  };

  const formatTimer = (secs: number | null) => {
    if (secs === null) return `${consultation?.durationMinutes ?? 30}:00`;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!consultation) {
    return (
      <div className={styles.container} style={{ textAlign: 'center', paddingTop: '4rem' }}>
        <p>Loading consultation room...</p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={`glass-panel ${styles.topBar}`}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-color-strong)' }}>
            {consultation.mode === 'video' ? '📹 Video Consultation' : '💬 Live Chat'} — {astroName}
          </h1>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Status: <strong>{consultation.status}</strong> • Booked: {consultation.durationMinutes} min
          </span>
        </div>

        <div className={styles.actionRow}>
          <span className={styles.timerBadge}>⏱ {formatTimer(secondsLeft)}</span>

          {viewerRole === 'astrologer' && consultation.status === 'pending_accept' && (
            <>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => sendAction('accept')}>
                Accept & Start
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => sendAction('decline')}>
                Decline
              </button>
            </>
          )}

          {viewerRole === 'user' && consultation.status === 'active' && (
            <button type="button" className={styles.btn} onClick={() => sendAction('extend', { addMinutes: 15 })}>
              +15m Extend
            </button>
          )}

          {consultation.status === 'active' && (
            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => sendAction('complete')}>
              <PhoneOff size={14} style={{ display: 'inline', marginRight: '0.3rem' }} />
              End Session
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Attached Chart / Palm Context Drawer */}
      {attachedResult && (
        <div className="glass-panel" style={{ padding: '0.9rem 1.1rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => setShowChartDrawer((p) => !p)}
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontWeight: 700,
              color: 'var(--accent-cyan)',
              cursor: 'pointer',
            }}
          >
            <span>📜 Shared Birth Chart / Reading Context</span>
            {showChartDrawer ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {showChartDrawer && (
            <div style={{ marginTop: '0.75rem', maxHeight: '220px', overflowY: 'auto', fontSize: '0.86rem', color: 'var(--text-color-soft)', whiteSpace: 'pre-wrap' }}>
              {attachedResult.slice(0, 2000)}
            </div>
          )}
        </div>
      )}

      <div className={consultation.mode === 'video' ? styles.roomGrid : undefined}>
        {consultation.mode === 'video' && (
          <div className={`glass-panel ${styles.videoStage}`}>
            <div className={styles.videoFrame}>
              {!videoConnected ? (
                <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={connectVideo}>
                  <PhoneCall size={16} style={{ display: 'inline', marginRight: '0.4rem' }} />
                  Join Video Room
                </button>
              ) : (
                <>
                  <video ref={remoteVideoRef} autoPlay playsInline />
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{
                      position: 'absolute',
                      bottom: '0.6rem',
                      right: '0.6rem',
                      width: '110px',
                      height: '80px',
                      borderRadius: '10px',
                      border: '1px solid rgba(255,255,255,0.35)',
                    }}
                  />
                </>
              )}
            </div>

            <div className={styles.actionRow}>
              <button type="button" className={styles.btn} onClick={toggleMic}>
                {micEnabled ? <Mic size={15} /> : <MicOff size={15} />} {micEnabled ? 'Mic On' : 'Muted'}
              </button>
              <button type="button" className={styles.btn} onClick={toggleAudioOnly}>
                {camEnabled && !audioOnlyFallback ? <Video size={15} /> : <VideoOff size={15} />}{' '}
                {audioOnlyFallback ? 'Restore Video' : 'Audio-Only (Low Data)'}
              </button>
            </div>
          </div>
        )}

        {/* Real-Time Chat Panel */}
        <div className={`glass-panel ${styles.chatPanel}`}>
          <div className={styles.chatMessages}>
            {messages.length === 0 ? (
              <p style={{ margin: 'auto', color: 'var(--text-muted)', textAlign: 'center', fontSize: '0.9rem' }}>
                {consultation.status === 'pending_accept'
                  ? 'Waiting for the astrologer to accept your request. You can leave your first question below.'
                  : 'Say hello and ask your question clearly!'}
              </p>
            ) : (
              messages.map((m) => {
                const mine = m.senderRole === viewerRole;
                return (
                  <div
                    key={m._id}
                    className={styles.bubble}
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      background: mine ? 'linear-gradient(135deg, #7c3aed, #4f46e5)' : 'var(--surface-elevated)',
                      color: mine ? '#ffffff' : 'var(--text-color-strong)',
                      border: mine ? 'none' : '1px solid var(--glass-border)',
                    }}
                  >
                    {m.body}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSendMessage} className={styles.chatForm}>
            <input
              type="text"
              className={styles.chatInput}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write your question..."
              disabled={consultation.status === 'completed' || consultation.status === 'refunded'}
            />
            <button
              type="submit"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={!draft.trim() || consultation.status === 'completed' || consultation.status === 'refunded'}
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>

      {/* Post-Session Star Rating */}
      {viewerRole === 'user' && consultation.status === 'completed' && !consultation.userRating && (
        <div className="glass-panel" style={{ padding: '1.25rem', marginTop: '1.25rem', textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>How helpful was your consultation?</h3>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                disabled={submittingRating}
                className={styles.btn}
                onClick={async () => {
                  setSubmittingRating(true);
                  await sendAction('rate', { rating: star });
                  setSubmittingRating(false);
                }}
              >
                <Star size={16} fill="#fbbf24" color="#fbbf24" style={{ display: 'inline', marginRight: '0.2rem' }} />
                {star}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
