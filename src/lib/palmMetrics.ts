/**
 * Quantitative Chirognomy Engine from MediaPipe 21-Point Hand Landmarks.
 * Computes deterministic hand proportions so the Vision LLM focuses on
 * palm creases, mounts, and line breaks rather than guessing hand shape.
 */

export interface HandLandmark {
  x: number;
  y: number;
  z?: number;
}

export interface PalmGeometryMetrics {
  handedness: 'Left' | 'Right' | 'Unknown';
  palmAspectRatio: number;    // width / height
  fingerToPalmRatio: number;  // middle finger length / palm length
  indexToRingRatio: number;   // 2D:4D ratio
  pinkyRatio: number;         // pinky length / palm length
  thumbAngleDeg: number;      // thumb openness angle
  handElement: 'Earth' | 'Air' | 'Fire' | 'Water';
  plainHandSummary: string;
}

function dist(a: HandLandmark, b: HandLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Compute deterministic palm ratios from 21 MediaPipe hand landmarks:
 * 0 = wrist, 1..4 = thumb, 5..8 = index, 9..12 = middle, 13..16 = ring, 17..20 = pinky.
 */
export function computePalmGeometry(
  landmarks: HandLandmark[],
  handedness: 'Left' | 'Right' | 'Unknown' = 'Unknown',
): PalmGeometryMetrics | null {
  if (!Array.isArray(landmarks) || landmarks.length < 21) {
    return null;
  }

  const palmLength = dist(landmarks[0], landmarks[9]);
  const palmWidth = dist(landmarks[5], landmarks[17]);
  if (palmLength <= 0.001 || palmWidth <= 0.001) return null;

  const indexLen = dist(landmarks[5], landmarks[8]);
  const middleLen = dist(landmarks[9], landmarks[12]);
  const ringLen = dist(landmarks[13], landmarks[16]);
  const pinkyLen = dist(landmarks[17], landmarks[20]);

  const palmAspectRatio = parseFloat((palmWidth / palmLength).toFixed(3));
  const fingerToPalmRatio = parseFloat((middleLen / palmLength).toFixed(3));
  const indexToRingRatio = parseFloat((indexLen / Math.max(0.001, ringLen)).toFixed(3));
  const pinkyRatio = parseFloat((pinkyLen / palmLength).toFixed(3));

  // Angle between wrist->thumbTip (0->4) and wrist->indexMCP (0->5)
  const v1x = landmarks[4].x - landmarks[0].x;
  const v1y = landmarks[4].y - landmarks[0].y;
  const v2x = landmarks[5].x - landmarks[0].x;
  const v2y = landmarks[5].y - landmarks[0].y;
  const dot = v1x * v2x + v1y * v2y;
  const mag = Math.max(0.0001, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
  const thumbAngleDeg = parseFloat(((Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI).toFixed(1));

  // Classical chirognomy 4-element classification:
  // Square palm: aspect >= 0.85; Long/rectangular palm: aspect < 0.85
  // Long fingers: fingerToPalm >= 0.82; Short fingers: < 0.82
  const isSquarePalm = palmAspectRatio >= 0.85;
  const isLongFingers = fingerToPalmRatio >= 0.82;
  let handElement: PalmGeometryMetrics['handElement'];
  if (isSquarePalm && !isLongFingers) handElement = 'Earth';
  else if (isSquarePalm && isLongFingers) handElement = 'Air';
  else if (!isSquarePalm && !isLongFingers) handElement = 'Fire';
  else handElement = 'Water';

  const elementMeaning: Record<PalmGeometryMetrics['handElement'], string> = {
    Earth: 'Practical, steady, hardworking, and grounded nature',
    Air: 'Curious, communicative, quick-thinking, and social nature',
    Fire: 'Energetic, bold, action-oriented, and natural leader',
    Water: 'Caring, intuitive, creative, and emotionally sensitive',
  };

  return {
    handedness,
    palmAspectRatio,
    fingerToPalmRatio,
    indexToRingRatio,
    pinkyRatio,
    thumbAngleDeg,
    handElement,
    plainHandSummary: `${handElement} Hand (${elementMeaning[handElement]})`,
  };
}

export function formatPalmMetricsForPrompt(
  left?: PalmGeometryMetrics | null,
  right?: PalmGeometryMetrics | null,
): string {
  const fmt = (side: string, m?: PalmGeometryMetrics | null) => {
    if (!m) return `${side}: Uploaded photo (manual capture — inspect shape and fingers visually).`;
    return `${side} (Measured 21-Landmark Geometry): Type=${m.handElement} Hand | Palm W/H=${m.palmAspectRatio} | Finger/Palm=${m.fingerToPalmRatio} | Index/Ring (2D:4D)=${m.indexToRingRatio} | Pinky/Palm=${m.pinkyRatio} | Thumb Spread=${m.thumbAngleDeg}°`;
  };
  return [fmt('LEFT PALM', left), fmt('RIGHT PALM', right)].join('\n');
}
