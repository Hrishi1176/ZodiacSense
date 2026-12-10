'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, RefreshCw, CheckCircle2, Sparkles, SwitchCamera, Upload } from 'lucide-react';
import { computePalmGeometry, type PalmGeometryMetrics, type HandLandmark } from '@/lib/palmMetrics';
import styles from './CameraCapture.module.css';

interface CameraCaptureProps {
  onCapture: (imageSrc: string, metrics?: PalmGeometryMetrics | null) => void;
  label: string;
  expectedHand?: 'Left' | 'Right';
}

interface MediaPipeCameraHandle {
  start: () => void;
  stop: () => void;
}

function assessFrameLightingAndSharpness(video: HTMLVideoElement): { ok: boolean; hint?: string } {
  try {
    const sample = document.createElement('canvas');
    sample.width = 64;
    sample.height = 48;
    const sctx = sample.getContext('2d');
    if (!sctx) return { ok: true };
    sctx.drawImage(video, 0, 0, 64, 48);
    const { data } = sctx.getImageData(0, 0, 64, 48);

    let lumaSum = 0;
    let edgeSum = 0;
    const gray = new Float32Array(64 * 48);
    for (let i = 0; i < 64 * 48; i++) {
      const idx = i * 4;
      const g = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[i] = g;
      lumaSum += g;
    }
    const meanLuma = lumaSum / (64 * 48);
    if (meanLuma < 42) {
      return { ok: false, hint: 'Move to brighter light' };
    }

    for (let y = 1; y < 47; y++) {
      for (let x = 1; x < 63; x++) {
        const idx = y * 64 + x;
        edgeSum += Math.abs(gray[idx] - gray[idx - 1]) + Math.abs(gray[idx] - gray[idx - 64]);
      }
    }
    const meanEdge = edgeSum / (62 * 46);
    if (meanEdge < 6.5) {
      return { ok: false, hint: 'Hold steady for clear palm lines' };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export default function CameraCapture({ onCapture, label, expectedHand }: CameraCaptureProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isHandDetected, setIsHandDetected] = useState(false);
  const [qualityHint, setQualityHint] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [isMobile, setIsMobile] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const latestMetricsRef = useRef<PalmGeometryMetrics | null>(null);
  const countdownInterval = useRef<NodeJS.Timeout | null>(null);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (countdownInterval.current) clearInterval(countdownInterval.current);
    setDetecting(false);
    setIsHandDetected(false);
    setQualityHint(null);
    setCountdown(null);
  }, [stream]);

  const capturePhoto = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      // Preserve crisp palm creases (1024px @ 0.82 JPEG ≈ 160-280 KB, well below Vercel 4.5 MB limit)
      const maxSize = 1024;
      let width = video.videoWidth || 1024;
      let height = video.videoHeight || 768;

      if (width > height) {
        if (width > maxSize) {
          height *= maxSize / width;
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width *= maxSize / height;
          height = maxSize;
        }
      }

      canvas.width = Math.round(width);
      canvas.height = Math.round(height);
      const context = canvas.getContext('2d');
      if (context) {
        if (facingMode === 'user') {
          context.translate(canvas.width, 0);
          context.scale(-1, 1);
        }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageSrc = canvas.toDataURL('image/jpeg', 0.82);
        setCapturedImage(imageSrc);
        onCapture(imageSrc, latestMetricsRef.current);
        stopCamera();
      }
    }
  }, [facingMode, onCapture, stopCamera]);

  const startCamera = async (overrideFacing?: 'user' | 'environment') => {
    const targetFacing = overrideFacing || facingMode;

    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    latestMetricsRef.current = null;
    setDetecting(false);
    setIsHandDetected(false);
    setQualityHint(null);
    setCountdown(null);
    setCameraError(false);

    try {
      let mediaStream: MediaStream | null = null;

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: targetFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch {
        console.warn(`Exact ${targetFacing} camera not available, trying preferred constraint`);
      }

      if (!mediaStream) {
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
          });
        } catch {
          console.warn(`Preferred ${targetFacing} camera failed, falling back to any camera`);
        }
      }

      if (!mediaStream) {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      }

      setStream(mediaStream);
      setDetecting(true);
      setCameraError(false);
    } catch (err) {
      console.error('Error accessing camera', err);
      setCameraError(true);
      setDetecting(false);
    }
  };

  const toggleCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (stream || capturedImage === null) {
      await startCamera(nextFacing);
    }
  };

  const compressImage = (dataUrl: string, maxSize: number, quality: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width);
        canvas.height = Math.round(height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context not available'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const imageSrc = event.target?.result as string;
      if (!imageSrc) return;
      compressImage(imageSrc, 1024, 0.82)
        .then((compressed) => {
          setCapturedImage(compressed);
          onCapture(compressed, null);
          stopCamera();
        })
        .catch(() => {
          setCapturedImage(imageSrc);
          onCapture(imageSrc, null);
          stopCamera();
        });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 768 || 'ontouchstart' in window);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (!stream || !detecting) return;

    let isSubscribed = true;
    let cameraInstance: MediaPipeCameraHandle | null = null;

    async function initMediaPipe() {
      try {
        const handsModule = await import('@mediapipe/hands');
        const cameraModule = await import('@mediapipe/camera_utils');

        if (!isSubscribed || !videoRef.current) return;

        const hands = new handsModule.Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.6,
        });

        let countdownActive = false;

        hands.onResults((results) => {
          if (!isSubscribed || !videoRef.current) return;

          if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0] as HandLandmark[];
            const rawHandedness = results.multiHandedness?.[0]?.label;
            // Selfie/front camera mirrors MediaPipe's reported Left/Right label
            const detectedHand: 'Left' | 'Right' | 'Unknown' =
              rawHandedness === 'Left' || rawHandedness === 'Right'
                ? facingMode === 'user'
                  ? rawHandedness === 'Left' ? 'Right' : 'Left'
                  : rawHandedness
                : 'Unknown';

            latestMetricsRef.current = computePalmGeometry(landmarks, detectedHand);
            const quality = assessFrameLightingAndSharpness(videoRef.current);

            if (expectedHand && detectedHand !== 'Unknown' && detectedHand !== expectedHand) {
              setIsHandDetected(false);
              setQualityHint(`Please show your ${expectedHand} palm`);
              if (countdownActive) {
                countdownActive = false;
                if (countdownInterval.current) clearInterval(countdownInterval.current);
                setCountdown(null);
              }
              return;
            }

            if (!quality.ok) {
              setIsHandDetected(false);
              setQualityHint(quality.hint ?? null);
              if (countdownActive) {
                countdownActive = false;
                if (countdownInterval.current) clearInterval(countdownInterval.current);
                setCountdown(null);
              }
              return;
            }

            setIsHandDetected(true);
            setQualityHint(null);

            if (!countdownActive) {
              countdownActive = true;
              let currentCount = 3;
              setCountdown(3);

              countdownInterval.current = setInterval(() => {
                currentCount -= 1;
                if (currentCount > 0) {
                  setCountdown(currentCount);
                } else {
                  if (countdownInterval.current) clearInterval(countdownInterval.current);
                  capturePhoto();
                }
              }, 1000);
            }
          } else {
            setIsHandDetected(false);
            setQualityHint(null);
            if (countdownActive) {
              countdownActive = false;
              if (countdownInterval.current) clearInterval(countdownInterval.current);
              setCountdown(null);
            }
          }
        });

        cameraInstance = new cameraModule.Camera(videoRef.current, {
          onFrame: async () => {
            if (videoRef.current && isSubscribed) {
              try {
                await hands.send({ image: videoRef.current });
              } catch {
                // Frame skipped cleanly
              }
            }
          },
          width: 1280,
          height: 720,
        }) as MediaPipeCameraHandle;

        cameraInstance.start();
      } catch (err) {
        console.warn('MediaPipe Init Warning (Manual capture still active):', err);
      }
    }

    initMediaPipe();

    return () => {
      isSubscribed = false;
      if (cameraInstance) {
        try {
          cameraInstance.stop();
        } catch {
          // Ignore stop cleanup error
        }
      }
    };
  }, [stream, detecting, capturePhoto, expectedHand, facingMode]);

  const retake = () => {
    setCapturedImage(null);
    latestMetricsRef.current = null;
    startCamera();
  };

  return (
    <div className={styles.captureContainer}>
      <h3 className={styles.label}>{label}</h3>

      {!capturedImage ? (
        <div className={`${styles.cameraBox} ${stream ? styles.cameraBoxActive : ''}`}>
          {!stream && !cameraError ? (
            <div className={styles.startActions}>
              <button className={styles.startBtn} onClick={() => startCamera()}>
                <Camera size={isMobile ? 36 : 32} />
                <span>{t('camera_scan')}</span>
                <span className={styles.subHint}>
                  {isMobile ? t('camera_hint_mobile') : t('camera_hint_desktop')}
                </span>
              </button>

              <div className={styles.divider}>{t('camera_or')}</div>

              <button className={styles.uploadBtn} onClick={() => fileInputRef.current?.click()}>
                <Upload size={20} />
                <span>{t('camera_upload')}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className={styles.fileInput}
                onChange={handleFileUpload}
              />
            </div>
          ) : cameraError ? (
            <div className={styles.startActions}>
              <div className={styles.cameraErrorMsg}>
                <Camera size={36} />
                <span>{t('camera_err_title')}</span>
                <span className={styles.subHint}>{t('camera_err_hint')}</span>
              </div>
              <button className={styles.uploadBtn} onClick={() => fileInputRef.current?.click()}>
                <Upload size={20} />
                <span>{t('camera_upload_photo')}</span>
              </button>
              <button className={styles.retryBtn} onClick={() => { setCameraError(false); startCamera(); }}>
                <RefreshCw size={16} />
                <span>{t('camera_retry')}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className={styles.fileInput}
                onChange={handleFileUpload}
              />
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`${styles.video} ${facingMode === 'user' ? styles.mirrored : ''}`}
              />

              <div className={`${styles.handGuideFrame} ${isHandDetected ? styles.detected : ''}`}>
                <div className={styles.guideCornerTopLeft} />
                <div className={styles.guideCornerTopRight} />
                <div className={styles.guideCornerBottomLeft} />
                <div className={styles.guideCornerBottomRight} />

                {isHandDetected ? (
                  <div className={styles.detectionBadge}>
                    <CheckCircle2 size={16} />
                    <span>{t('camera_aligned')}</span>
                  </div>
                ) : (
                  <div className={styles.detectionBadgePending}>
                    <Sparkles size={16} />
                    <span>{qualityHint || t('camera_place')}</span>
                  </div>
                )}
              </div>

              <button
                className={styles.switchCamBtn}
                onClick={toggleCamera}
                title={t('camera_switch_title')}
              >
                <SwitchCamera size={20} />
              </button>

              {countdown !== null && (
                <div className={styles.countdownOverlay}>
                  <div className={styles.countdownNumber}>{countdown}</div>
                  <span className={styles.countdownText}>{t('camera_hold')}</span>
                </div>
              )}

              <button className={styles.captureBtn} onClick={capturePhoto} title={t('camera_snap_title')}>
                <div className={styles.captureInner} />
              </button>
            </>
          )}
        </div>
      ) : (
        <div className={styles.resultBox}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={capturedImage} alt={t('camera_alt')} className={styles.preview} />
          <button className={styles.retakeBtn} onClick={retake}>
            <RefreshCw size={18} />
            <span>{t('camera_retake')}</span>
          </button>
        </div>
      )}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
