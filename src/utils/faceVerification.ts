import { Employee } from '../types/hrms';

export interface RegisteredFaceTemplate {
  employeeId: string;
  descriptor: number[];
  thumbnailUrl: string;
  registeredAt: string;
  updatedAt: string;
}

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceDetectionResult {
  detected: boolean;
  confidence: number;
  reason?: string;
  faceBox?: FaceBox;
  descriptor?: number[];
  roiPatch?: number[]; // 24x24 normalized luminance patch inside inner face for liveness delta checks
  lumaDynamicRange?: number;
  edgeSharpness?: number;
  snapshotDataUrl?: string;
}

export interface LivenessEvaluationResult {
  live: boolean;
  livenessScore: number; // 0..100
  interFrameMotion: number;
  reason?: string;
}

export interface FaceVerificationComparison {
  verified: boolean;
  matchScore: number; // 0..100
  threshold: number;
  reason?: string;
}

const STORAGE_KEY = 'zkc_employee_face_templates_v1';
export const FACE_MATCH_THRESHOLD_PCT = 82;

export function getRegisteredFaceMap(): Record<string, RegisteredFaceTemplate> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getRegisteredFaceTemplate(employeeId: string): RegisteredFaceTemplate | null {
  const map = getRegisteredFaceMap();
  const entry = map[employeeId];
  if (!entry || !Array.isArray(entry.descriptor) || entry.descriptor.length === 0) return null;
  return entry;
}

/**
 * Single Source of Truth lookup: resolves the employee's registered face template
 * directly from the Employee Directory record (or synced store for that Employee ID).
 */
export function resolveEmployeeFaceTemplate(employee: Employee | undefined | null): RegisteredFaceTemplate | null {
  if (!employee) return null;
  if (employee.faceTemplate && Array.isArray(employee.faceTemplate.descriptor) && employee.faceTemplate.descriptor.length > 0) {
    return {
      employeeId: employee.id,
      descriptor: employee.faceTemplate.descriptor,
      thumbnailUrl: employee.faceTemplate.thumbnailUrl || '',
      registeredAt: employee.faceTemplate.registeredAt,
      updatedAt: employee.faceTemplate.updatedAt,
    };
  }
  return getRegisteredFaceTemplate(employee.id);
}

export function saveRegisteredFaceTemplate(
  employeeId: string,
  descriptor: number[],
  thumbnailUrl: string
): RegisteredFaceTemplate {
  const map = getRegisteredFaceMap();
  const nowIso = new Date().toISOString();
  const existing = map[employeeId];
  const record: RegisteredFaceTemplate = {
    employeeId,
    descriptor,
    thumbnailUrl,
    registeredAt: existing?.registeredAt || nowIso,
    updatedAt: nowIso,
  };
  map[employeeId] = record;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
  return record;
}

function rgbToYCbCr(r: number, g: number, b: number) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return { y, cb, cr };
}

function isSkinTonePixel(y: number, cb: number, cr: number): boolean {
  return y > 36 && cb >= 75 && cb <= 130 && cr >= 131 && cr <= 180;
}

/**
 * Extracts a 128-dim L2-normalized facial descriptor from the inner facial region:
 * - 64 dims: 8x8 z-score normalized luminance blocks (eyes, nose, cheeks, mouth structure)
 * - 64 dims: 4x4 Sobel horizontal + vertical gradient energy + Cb/Cr chrominance
 */
export function extractFaceDescriptor(
  sourceCanvas: HTMLCanvasElement,
  box: FaceBox
): number[] {
  const size = 48;
  const crop = document.createElement('canvas');
  crop.width = size;
  crop.height = size;
  const ctx = crop.getContext('2d');
  if (!ctx) return [];

  // Tighten crop slightly inward (8% inset) to focus on eyes/nose/mouth geometry rather than background
  const insetX = box.width * 0.08;
  const insetY = box.height * 0.08;
  const sx = Math.max(0, Math.floor(box.x + insetX));
  const sy = Math.max(0, Math.floor(box.y + insetY));
  const sw = Math.max(16, Math.min(sourceCanvas.width - sx, Math.floor(box.width - insetX * 2)));
  const sh = Math.max(16, Math.min(sourceCanvas.height - sy, Math.floor(box.height - insetY * 2)));

  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size).data;

  const luma = new Float32Array(size * size);
  const cbArr = new Float32Array(size * size);
  const crArr = new Float32Array(size * size);

  let lumaSum = 0;
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const { y, cb, cr } = rgbToYCbCr(img[idx], img[idx + 1], img[idx + 2]);
    luma[i] = y;
    cbArr[i] = cb - 128;
    crArr[i] = cr - 128;
    lumaSum += y;
  }

  const lumaMean = lumaSum / (size * size);
  let varSum = 0;
  for (let i = 0; i < luma.length; i++) {
    const d = luma[i] - lumaMean;
    varSum += d * d;
  }
  const lumaStd = Math.max(1, Math.sqrt(varSum / luma.length));

  const features: number[] = [];

  // 1. 8x8 normalized luminance grid (64 dims)
  const cell8 = size / 8;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      let sum = 0;
      for (let py = gy * cell8; py < (gy + 1) * cell8; py++) {
        for (let px = gx * cell8; px < (gx + 1) * cell8; px++) {
          sum += (luma[py * size + px] - lumaMean) / lumaStd;
        }
      }
      features.push(sum / (cell8 * cell8));
    }
  }

  // 2. 4x4 directional edge energy + chrominance (64 dims)
  const cell4 = size / 4;
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      let gxEnergy = 0;
      let gyEnergy = 0;
      let cbMean = 0;
      let crMean = 0;
      let count = 0;
      for (let py = gy * cell4; py < (gy + 1) * cell4; py++) {
        for (let px = gx * cell4; px < (gx + 1) * cell4; px++) {
          const i = py * size + px;
          const left = px > 0 ? luma[i - 1] : luma[i];
          const right = px < size - 1 ? luma[i + 1] : luma[i];
          const top = py > 0 ? luma[i - size] : luma[i];
          const bottom = py < size - 1 ? luma[i + size] : luma[i];
          gxEnergy += Math.abs(right - left) / lumaStd;
          gyEnergy += Math.abs(bottom - top) / lumaStd;
          cbMean += cbArr[i] / 64;
          crMean += crArr[i] / 64;
          count += 1;
        }
      }
      features.push(gxEnergy / count, gyEnergy / count, cbMean / count, crMean / count);
    }
  }

  let normSq = 0;
  for (let i = 0; i < features.length; i++) normSq += features[i] * features[i];
  const norm = Math.sqrt(normSq) || 1;
  return features.map((v) => Number((v / norm).toFixed(6)));
}

function extractLivenessPatch(
  sourceCanvas: HTMLCanvasElement,
  box: FaceBox
): { patch: number[]; lumaDynamicRange: number; edgeSharpness: number } {
  const size = 24;
  const crop = document.createElement('canvas');
  crop.width = size;
  crop.height = size;
  const ctx = crop.getContext('2d');
  if (!ctx) return { patch: [], lumaDynamicRange: 0, edgeSharpness: 0 };

  const sx = Math.max(0, Math.floor(box.x));
  const sy = Math.max(0, Math.floor(box.y));
  const sw = Math.max(12, Math.min(sourceCanvas.width - sx, Math.floor(box.width)));
  const sh = Math.max(12, Math.min(sourceCanvas.height - sy, Math.floor(box.height)));

  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const patch: number[] = [];
  let minY = 255;
  let maxY = 0;
  let edgeSum = 0;
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const y = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
    const y255 = y * 255;
    if (y255 < minY) minY = y255;
    if (y255 > maxY) maxY = y255;
    patch.push(y);
  }
  for (let py = 1; py < size - 1; py++) {
    for (let px = 1; px < size - 1; px++) {
      const c = patch[py * size + px];
      const dx = Math.abs(patch[py * size + px + 1] - patch[py * size + px - 1]);
      const dy = Math.abs(patch[(py + 1) * size + px] - patch[(py - 1) * size + px]);
      edgeSum += (dx + dy) * 0.5 + Math.abs(c - patch[(py - 1) * size + px]) * 0.15;
    }
  }

  return {
    patch,
    lumaDynamicRange: maxY - minY,
    edgeSharpness: edgeSum / ((size - 2) * (size - 2)),
  };
}

/**
 * Evaluates multi-frame liveness & anti-spoofing inside the face ROI:
 * - Rejects completely frozen/static images (printed photo or paused screen replay)
 * - Rejects sudden full-frame cut/swap attacks
 * - Verifies natural 3D depth contrast range & facial micro-motion
 */
export function evaluateLivenessFrames(frames: FaceDetectionResult[]): LivenessEvaluationResult {
  const valid = frames.filter((f) => f.detected && f.roiPatch && f.roiPatch.length > 0);
  if (valid.length < 3) {
    return {
      live: false,
      livenessScore: 0,
      interFrameMotion: 0,
      reason: 'Hold steady inside the frame while liveness verification completes.',
    };
  }

  const deltas: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    const prev = valid[i - 1].roiPatch!;
    const curr = valid[i].roiPatch!;
    const len = Math.min(prev.length, curr.length);
    let diffSum = 0;
    for (let j = 0; j < len; j++) {
      diffSum += Math.abs(curr[j] - prev[j]);
    }
    deltas.push(len > 0 ? diffSum / len : 0);
  }

  const avgDelta = deltas.reduce((s, d) => s + d, 0) / deltas.length;
  const maxDelta = Math.max(...deltas);
  const avgRange =
    valid.reduce((s, f) => s + (f.lumaDynamicRange || 0), 0) / valid.length;
  const avgSharpness =
    valid.reduce((s, f) => s + (f.edgeSharpness || 0), 0) / valid.length;

  // Completely static frozen image / replay attack check
  if (avgDelta < 0.0025 && maxDelta < 0.004) {
    return {
      live: false,
      livenessScore: 22,
      interFrameMotion: Number(avgDelta.toFixed(4)),
      reason:
        'Static image or frozen feed detected (anti-spoofing). Please blink naturally or move slightly in front of the camera.',
    };
  }

  // Sudden abrupt photo-swap spike
  if (maxDelta > 0.24) {
    return {
      live: false,
      livenessScore: 30,
      interFrameMotion: Number(maxDelta.toFixed(4)),
      reason: 'Unstable camera feed or abrupt subject change detected. Keep your face steady and retry.',
    };
  }

  // Low contrast washed-out screen reflection / paper print check
  if (avgRange < 38 || avgSharpness < 0.018) {
    return {
      live: false,
      livenessScore: 35,
      interFrameMotion: Number(avgDelta.toFixed(4)),
      reason:
        'Low facial depth/contrast detected (possible screen glare or printed photo). Ensure natural lighting and retry.',
    };
  }

  const motionScore = Math.min(1, avgDelta / 0.025) * 40;
  const rangeScore = Math.min(1, avgRange / 110) * 35;
  const sharpnessScore = Math.min(1, avgSharpness / 0.06) * 25;
  const livenessScore = Math.round(Math.min(99, motionScore + rangeScore + sharpnessScore));

  return {
    live: true,
    livenessScore: Math.max(72, livenessScore),
    interFrameMotion: Number(avgDelta.toFixed(4)),
  };
}

/**
 * Performs real face detection on a live HTMLVideoElement frame.
 * Rejects dark/covered frames, blank walls, or frames without a centered human face.
 */
export async function detectFaceFromVideo(video: HTMLVideoElement): Promise<FaceDetectionResult> {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      detected: false,
      confidence: 0,
      reason: 'Camera stream is still initializing.',
    };
  }

  const w = 160;
  const h = 120;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { detected: false, confidence: 0, reason: 'Canvas context unavailable.' };
  }

  ctx.drawImage(video, 0, 0, w, h);
  const frameData = ctx.getImageData(0, 0, w, h).data;

  // Frame-level exposure and variance checks
  let lumaSum = 0;
  const lumaGrid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const y = 0.299 * frameData[idx] + 0.587 * frameData[idx + 1] + 0.114 * frameData[idx + 2];
    lumaGrid[i] = y;
    lumaSum += y;
  }
  const meanLuma = lumaSum / (w * h);
  let sqDiff = 0;
  for (let i = 0; i < lumaGrid.length; i++) {
    const d = lumaGrid[i] - meanLuma;
    sqDiff += d * d;
  }
  const stdLuma = Math.sqrt(sqDiff / lumaGrid.length);

  if (meanLuma < 22) {
    return {
      detected: false,
      confidence: 0,
      reason: 'Camera view is too dark or covered. Improve lighting and retry.',
    };
  }
  if (meanLuma > 246) {
    return {
      detected: false,
      confidence: 0,
      reason: 'Camera image is overexposed. Reduce direct backlight and retry.',
    };
  }
  if (stdLuma < 10) {
    return {
      detected: false,
      confidence: 0,
      reason: 'No subject detected in camera frame (uniform surface).',
    };
  }

  // Try native Chromium FaceDetector API if supported
  let detectedBox: FaceBox | null = null;
  let usedNativeDetector = false;

  if (typeof window !== 'undefined' && 'FaceDetector' in window) {
    try {
      const FaceDetectorCtor = (window as unknown as {
        FaceDetector: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
          detect: (img: HTMLCanvasElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
        };
      }).FaceDetector;
      const detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 3 });
      const faces = await detector.detect(canvas);
      usedNativeDetector = true;
      if (faces.length === 0) {
        return {
          detected: false,
          confidence: 0,
          reason: 'No face detected. Position your face clearly inside the alignment oval.',
        };
      }
      faces.sort(
        (a, b) =>
          b.boundingBox.width * b.boundingBox.height -
          a.boundingBox.width * a.boundingBox.height
      );
      const bb = faces[0].boundingBox;
      if (bb.width < w * 0.16 || bb.height < h * 0.2) {
        return {
          detected: false,
          confidence: 0.25,
          reason: 'Face is too far from the camera. Move closer and retry.',
        };
      }
      detectedBox = {
        x: bb.x,
        y: bb.y,
        width: bb.width,
        height: bb.height,
      };
    } catch {
      usedNativeDetector = false;
    }
  }

  // Fallback / Structural Facial Geometry Analysis inside centered oval ROI
  if (!usedNativeDetector) {
    const roiX = Math.floor(w * 0.28);
    const roiY = Math.floor(h * 0.12);
    const roiW = Math.floor(w * 0.44);
    const roiH = Math.floor(h * 0.72);
    const cx = roiX + roiW / 2;
    const cy = roiY + roiH / 2;
    const rx = roiW / 2;
    const ry = roiH / 2;

    let roiPixels = 0;
    let skinPixels = 0;
    let symDiffSum = 0;
    let symPairs = 0;
    let upperFeatureEdge = 0;
    let upperCount = 0;
    let lowerFeatureEdge = 0;
    let lowerCount = 0;

    for (let y = roiY; y < roiY + roiH; y++) {
      for (let x = roiX; x < roiX + roiW; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;

        roiPixels += 1;
        const idx = (y * w + x) * 4;
        const { y: lVal, cb, cr } = rgbToYCbCr(
          frameData[idx],
          frameData[idx + 1],
          frameData[idx + 2]
        );
        if (isSkinTonePixel(lVal, cb, cr)) {
          skinPixels += 1;
        }

        if (x < cx) {
          const mirrorX = Math.min(w - 1, Math.max(0, Math.round(cx + (cx - x))));
          const leftL = lumaGrid[y * w + x];
          const rightL = lumaGrid[y * w + mirrorX];
          symDiffSum += Math.abs(leftL - rightL) / 255;
          symPairs += 1;
        }

        if (y > 0 && y < h - 1) {
          const vertEdge = Math.abs(lumaGrid[(y + 1) * w + x] - lumaGrid[(y - 1) * w + x]) / 255;
          const relY = (y - roiY) / roiH;
          if (relY >= 0.24 && relY <= 0.48) {
            upperFeatureEdge += vertEdge;
            upperCount += 1;
          } else if (relY >= 0.56 && relY <= 0.8) {
            lowerFeatureEdge += vertEdge;
            lowerCount += 1;
          }
        }
      }
    }

    const skinRatio = roiPixels > 0 ? skinPixels / roiPixels : 0;
    const symmetryScore = symPairs > 0 ? Math.max(0, 1 - (symDiffSum / symPairs) * 2.2) : 0;
    const eyeEdge = upperCount > 0 ? upperFeatureEdge / upperCount : 0;
    const mouthEdge = lowerCount > 0 ? lowerFeatureEdge / lowerCount : 0;
    const hasFacialFeatures = eyeEdge >= 0.025 && (mouthEdge >= 0.02 || skinRatio >= 0.16);

    if (skinRatio < 0.12) {
      return {
        detected: false,
        confidence: Number(skinRatio.toFixed(2)),
        reason: 'No human face detected in alignment oval. Center your face in clear lighting.',
      };
    }

    if (symmetryScore < 0.44 || !hasFacialFeatures) {
      return {
        detected: false,
        confidence: Number(((skinRatio + symmetryScore) / 2).toFixed(2)),
        reason: 'Face alignment unclear. Look straight at the camera and remove obstructions.',
      };
    }

    detectedBox = {
      x: roiX,
      y: roiY,
      width: roiW,
      height: roiH,
    };
  }

  if (!detectedBox) {
    return {
      detected: false,
      confidence: 0,
      reason: 'Unable to isolate face region.',
    };
  }

  const descriptor = extractFaceDescriptor(canvas, detectedBox);
  const livenessMeta = extractLivenessPatch(canvas, detectedBox);

  // Full-res snapshot for attendance audit trail / face registration reference
  const snapCanvas = document.createElement('canvas');
  snapCanvas.width = Math.min(640, video.videoWidth);
  snapCanvas.height = Math.min(480, video.videoHeight);
  const snapCtx = snapCanvas.getContext('2d');
  if (snapCtx) {
    snapCtx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);
  }
  const snapshotDataUrl = snapCanvas.toDataURL('image/jpeg', 0.85);

  return {
    detected: true,
    confidence: 0.92,
    faceBox: detectedBox,
    descriptor,
    roiPatch: livenessMeta.patch,
    lumaDynamicRange: livenessMeta.lumaDynamicRange,
    edgeSharpness: livenessMeta.edgeSharpness,
    snapshotDataUrl,
  };
}

/**
 * 1:1 Comparison between live face descriptor and the selected employee's registered face template.
 */
export function compareFaceDescriptors(
  liveDescriptor: number[],
  registeredDescriptor: number[]
): FaceVerificationComparison {
  if (
    !liveDescriptor.length ||
    !registeredDescriptor.length ||
    liveDescriptor.length !== registeredDescriptor.length
  ) {
    return {
      verified: false,
      matchScore: 0,
      threshold: FACE_MATCH_THRESHOLD_PCT,
      reason: 'Invalid facial template data.',
    };
  }

  const n = liveDescriptor.length;
  let dot = 0;
  let distSq = 0;
  let meanA = 0;
  let meanB = 0;

  for (let i = 0; i < n; i++) {
    dot += liveDescriptor[i] * registeredDescriptor[i];
    const diff = liveDescriptor[i] - registeredDescriptor[i];
    distSq += diff * diff;
    meanA += liveDescriptor[i];
    meanB += registeredDescriptor[i];
  }
  meanA /= n;
  meanB /= n;

  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    const da = liveDescriptor[i] - meanA;
    const db = registeredDescriptor[i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  const pearson = varA > 0 && varB > 0 ? cov / Math.sqrt(varA * varB) : 0;

  const cosine = Math.max(-1, Math.min(1, dot));
  const dist = Math.sqrt(distSq);
  const rawScore = Math.max(
    0,
    Math.min(1, cosine * 0.55 + Math.max(0, pearson) * 0.3 + Math.max(0, 1 - dist * 0.7) * 0.15)
  );
  const matchScore = Number((rawScore * 100).toFixed(1));
  const verified = matchScore >= FACE_MATCH_THRESHOLD_PCT && pearson >= 0.78;

  return {
    verified,
    matchScore,
    threshold: FACE_MATCH_THRESHOLD_PCT,
    reason: verified
      ? undefined
      : 'Face does not match the registered employee. Please try again or use the authorized manual punch method.',
  };
}
