import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FaceDetectionResult,
  RegisteredFaceTemplate,
  compareFaceDescriptors,
  detectFaceFromVideo,
  evaluateLivenessFrames,
  getRegisteredFaceTemplate,
  saveRegisteredFaceTemplate,
} from '../../utils/faceVerification';

export type FaceModalIntent = 'check_in' | 'check_out' | 'register';

interface FaceVerificationModalProps {
  isOpen: boolean;
  intent: FaceModalIntent;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  registeredTemplate?: RegisteredFaceTemplate | null;
  onClose: () => void;
  onFaceVerified?: (payload: {
    intent: 'check_in' | 'check_out';
    snapshotUrl: string;
    matchScore: number;
    livenessScore: number;
    punchDate: string;
    punchTime: string;
  }) => { success: boolean; error?: string; punchTime?: string };
  onFaceRegistered?: (template: RegisteredFaceTemplate) => void;
}

type ModalPhase =
  | 'initializing'
  | 'camera_error'
  | 'not_registered'
  | 'scanning'
  | 'verifying'
  | 'verified_success'
  | 'registered_success'
  | 'verification_failed';

export const FaceVerificationModal: React.FC<FaceVerificationModalProps> = ({
  isOpen,
  intent,
  employeeId,
  employeeName,
  employeeCode,
  registeredTemplate,
  onClose,
  onFaceVerified,
  onFaceRegistered,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const frameBufferRef = useRef<FaceDetectionResult[]>([]);

  const [phase, setPhase] = useState<ModalPhase>('initializing');
  const [activeTemplate, setActiveTemplate] = useState<RegisteredFaceTemplate | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [liveDetectionHint, setLiveDetectionHint] = useState<string>(
    'Opening camera and scanning for live face...'
  );
  const [facePresentInLiveFeed, setFacePresentInLiveFeed] = useState(false);
  const [livenessProgress, setLivenessProgress] = useState(0);
  const [verifiedSummary, setVerifiedSummary] = useState<{
    heading: string;
    message: string;
    date: string;
    time: string;
    matchScore: number;
    livenessScore: number;
    snapshotUrl: string;
  } | null>(null);

  const stopScanLoop = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  };

  const stopCamera = () => {
    stopScanLoop();
    frameBufferRef.current = [];
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async (
    nextIntent: FaceModalIntent,
    template: RegisteredFaceTemplate | null
  ) => {
    stopScanLoop();
    frameBufferRef.current = [];
    setCameraError(null);
    setFailureMessage(null);
    setVerifiedSummary(null);
    setFacePresentInLiveFeed(false);
    setLivenessProgress(0);

    // 1:1 security rule: Attendance verification requires an existing registered face in Employee Directory
    if (nextIntent !== 'register' && !template) {
      setPhase('not_registered');
      setLiveDetectionHint(
        `No registered face found in Employee Directory for ${employeeName}.`
      );
      return;
    }

    setPhase('initializing');
    setLiveDetectionHint('Requesting camera permission...');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setPhase('scanning');
      setLiveDetectionHint(
        nextIntent === 'register'
          ? 'Look straight at the camera and blink slightly to register live face...'
          : 'Look at the camera and blink naturally for 1:1 liveness verification...'
      );
      startLiveDetectionLoop(nextIntent, template);
    } catch (err: unknown) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : 'Camera permission denied or no camera device detected.';
      setCameraError(
        rawMsg.toLowerCase().includes('denied') || rawMsg.toLowerCase().includes('notallowed')
          ? 'Camera permission was denied. Allow camera access in your browser, or use the authorized manual punch method.'
          : `${rawMsg} You can use the authorized manual punch method instead.`
      );
      setPhase('camera_error');
    }
  };

  const startLiveDetectionLoop = (
    activeIntent: FaceModalIntent,
    template: RegisteredFaceTemplate | null
  ) => {
    stopScanLoop();
    frameBufferRef.current = [];
    let consecutiveMisses = 0;
    let busy = false;

    scanTimerRef.current = window.setInterval(async () => {
      if (busy || !videoRef.current) return;
      busy = true;
      try {
        const detection = await detectFaceFromVideo(videoRef.current);
        if (detection.detected) {
          consecutiveMisses = 0;
          setFacePresentInLiveFeed(true);
          frameBufferRef.current = [...frameBufferRef.current.slice(-4), detection];
          const capturedCount = frameBufferRef.current.length;
          setLivenessProgress(Math.min(100, Math.round((capturedCount / 4) * 100)));

          if (activeIntent === 'register') {
            setLiveDetectionHint(
              capturedCount >= 3
                ? 'Live face ready — click "Register Face" to capture template.'
                : 'Face detected — checking natural liveness...'
            );
          } else {
            setLiveDetectionHint(
              capturedCount >= 4
                ? 'Liveness captured — verifying 1:1 identity...'
                : 'Face detected — verifying liveness (blink or slight movement)...'
            );

            if (capturedCount >= 4) {
              stopScanLoop();
              await runFaceVerification(template, frameBufferRef.current);
            }
          }
        } else {
          frameBufferRef.current = [];
          consecutiveMisses += 1;
          setFacePresentInLiveFeed(false);
          setLivenessProgress(0);
          setLiveDetectionHint(
            detection.reason || 'Detecting face... Position your face inside the oval.'
          );

          if (activeIntent !== 'register' && consecutiveMisses >= 15) {
            stopScanLoop();
            setFailureMessage(
              detection.reason ||
                'No live face detected in front of the camera. Please try again or use the authorized manual punch method.'
            );
            setPhase('verification_failed');
          }
        }
      } finally {
        busy = false;
      }
    }, 350);
  };

  const runFaceVerification = async (
    templateOverride?: RegisteredFaceTemplate | null,
    bufferedFrames?: FaceDetectionResult[]
  ) => {
    const template = templateOverride ?? activeTemplate;
    if (!videoRef.current) return;
    if (!template) {
      setPhase('not_registered');
      return;
    }

    stopScanLoop();
    setPhase('verifying');
    setFailureMessage(null);

    const latestDetection = await detectFaceFromVideo(videoRef.current);
    if (!latestDetection.detected || !latestDetection.descriptor || !latestDetection.snapshotDataUrl) {
      setFailureMessage(
        latestDetection.reason ||
          'No face detected. Please try again or use the authorized manual punch method.'
      );
      setPhase('verification_failed');
      return;
    }

    const framesForLiveness = [...(bufferedFrames || frameBufferRef.current), latestDetection];
    const liveness = evaluateLivenessFrames(framesForLiveness);
    if (!liveness.live) {
      setFailureMessage(
        liveness.reason ||
          'Liveness verification failed. Please ensure a real person is present and try again.'
      );
      setPhase('verification_failed');
      return;
    }

    // Strict 1:1 comparison ONLY against this Employee ID's registered face reference
    const comparison = compareFaceDescriptors(latestDetection.descriptor, template.descriptor);
    if (!comparison.verified) {
      setFailureMessage(
        'Face does not match the registered employee. Please try again or use the authorized manual punch method.'
      );
      setPhase('verification_failed');
      return;
    }

    const now = new Date();
    const punchDate = now.toISOString().split('T')[0];
    const punchTime = now.toTimeString().split(' ')[0];
    const actionIntent: 'check_in' | 'check_out' =
      intent === 'check_out' ? 'check_out' : 'check_in';

    if (!onFaceVerified) {
      setFailureMessage('Verification handler unavailable.');
      setPhase('verification_failed');
      return;
    }

    const punchResult = onFaceVerified({
      intent: actionIntent,
      snapshotUrl: latestDetection.snapshotDataUrl,
      matchScore: comparison.matchScore,
      livenessScore: liveness.livenessScore,
      punchDate,
      punchTime,
    });

    if (!punchResult.success) {
      setFailureMessage(punchResult.error || 'Unable to record attendance.');
      setPhase('verification_failed');
      return;
    }

    setVerifiedSummary({
      heading: 'Face Verified ✓',
      message:
        actionIntent === 'check_out'
          ? 'Face verified successfully. Check-out recorded.'
          : 'Face verified successfully. Check-in recorded.',
      date: punchDate,
      time: punchResult.punchTime || punchTime,
      matchScore: comparison.matchScore,
      livenessScore: liveness.livenessScore,
      snapshotUrl: latestDetection.snapshotDataUrl,
    });
    setPhase('verified_success');
  };

  const handleCaptureRegistration = async () => {
    if (!videoRef.current) return;
    setFailureMessage(null);

    const detection = await detectFaceFromVideo(videoRef.current);
    if (!detection.detected || !detection.descriptor || !detection.snapshotDataUrl) {
      setFailureMessage(
        detection.reason ||
          'No face detected for registration. Position your face clearly in the frame and try again.'
      );
      return;
    }

    const framesForLiveness = [...frameBufferRef.current, detection];
    if (framesForLiveness.length >= 3) {
      const liveness = evaluateLivenessFrames(framesForLiveness);
      if (!liveness.live) {
        setFailureMessage(
          liveness.reason ||
            'Liveness check requires a real live face (avoid static photos). Please try again.'
        );
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const saved: RegisteredFaceTemplate = employeeId.startsWith('PENDING-')
      ? {
          employeeId,
          descriptor: detection.descriptor,
          thumbnailUrl: detection.snapshotDataUrl,
          registeredAt: nowIso,
          updatedAt: nowIso,
        }
      : saveRegisteredFaceTemplate(employeeId, detection.descriptor, detection.snapshotDataUrl);

    setActiveTemplate(saved);
    onFaceRegistered?.(saved);

    setVerifiedSummary({
      heading: 'Face Registered ✓',
      message: `Face reference registered for ${employeeName}.`,
      date: nowIso.split('T')[0],
      time: new Date().toTimeString().split(' ')[0],
      matchScore: 100,
      livenessScore: 98,
      snapshotUrl: saved.thumbnailUrl,
    });
    stopScanLoop();
    setPhase('registered_success');
  };

  const handleRetryVerification = () => {
    setFailureMessage(null);
    frameBufferRef.current = [];
    setLivenessProgress(0);
    const resolved = registeredTemplate || getRegisteredFaceTemplate(employeeId);
    setActiveTemplate(resolved);
    if (intent !== 'register' && !resolved) {
      setPhase('not_registered');
      return;
    }
    setPhase('scanning');
    setLiveDetectionHint(
      intent === 'register'
        ? 'Look straight at the camera to register live face...'
        : 'Look at the camera and blink naturally for 1:1 liveness verification...'
    );
    startLiveDetectionLoop(intent, resolved);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    const resolved =
      registeredTemplate ||
      (employeeId && !employeeId.startsWith('PENDING-')
        ? getRegisteredFaceTemplate(employeeId)
        : null);
    setActiveTemplate(resolved);
    void startCamera(intent, resolved);

    return () => {
      stopCamera();
    };
  }, [isOpen, employeeId, intent, registeredTemplate]);

  if (!isOpen) return null;

  const modalTitle =
    intent === 'register'
      ? 'Register Employee Face'
      : intent === 'check_out'
      ? '1:1 Face Check-Out Verification'
      : '1:1 Face Check-In Verification';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg shadow-xl overflow-hidden text-xs">
        {/* Locked Identity Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              {modalTitle}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {intent !== 'register' && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
              <span>
                {employeeName} · <span className="font-mono tabular-nums">{employeeCode}</span>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close face verification modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {phase === 'verified_success' || phase === 'registered_success' ? (
            <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="text-base font-semibold text-emerald-800 dark:text-emerald-200">
                {verifiedSummary?.heading}
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                {verifiedSummary?.message}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                <span>Date: {verifiedSummary?.date}</span>
                <span>·</span>
                <span>Time: {verifiedSummary?.time}</span>
                {phase === 'verified_success' && (
                  <>
                    <span>·</span>
                    <span>Match: {verifiedSummary?.matchScore}%</span>
                  </>
                )}
              </div>
              {verifiedSummary?.snapshotUrl && (
                <img
                  src={verifiedSummary.snapshotUrl}
                  alt={`${employeeName} face capture`}
                  className="w-20 h-20 rounded-lg object-cover mx-auto border border-emerald-300 dark:border-emerald-700"
                />
              )}
            </div>
          ) : phase === 'not_registered' ? (
            <div className="p-6 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-center space-y-2.5">
              <AlertTriangle className="w-9 h-9 text-amber-600 dark:text-amber-400 mx-auto" />
              <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Face Not Registered in Employee Directory
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300 max-w-sm mx-auto leading-relaxed">
                No registered face reference exists for <strong>{employeeName}</strong> ({employeeCode}). Register their face in <strong>Employee Directory</strong> first, or use the authorized manual punch method.
              </p>
            </div>
          ) : phase === 'camera_error' ? (
            <div className="p-6 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-center space-y-3">
              <AlertTriangle className="w-9 h-9 text-rose-600 dark:text-rose-400 mx-auto" />
              <div className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Camera Access Required
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300 max-w-sm mx-auto leading-relaxed">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => void startCamera(intent, activeTemplate)}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Camera
              </button>
            </div>
          ) : (
            <>
              <div className="relative aspect-4/3 bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />

                {/* Alignment Oval */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div
                    className={`w-44 h-56 rounded-full border-2 border-dashed transition-colors ${
                      facePresentInLiveFeed
                        ? 'border-emerald-400'
                        : phase === 'verification_failed'
                        ? 'border-rose-400'
                        : 'border-white/70'
                    }`}
                  />
                </div>

                {/* Locked Employee Reference Thumbnail (1:1 Check) */}
                {activeTemplate && activeTemplate.thumbnailUrl && intent !== 'register' && (
                  <div className="absolute top-3 left-3 bg-slate-900/85 border border-slate-700 rounded-lg p-1.5 flex items-center gap-2 text-white">
                    <img
                      src={activeTemplate.thumbnailUrl}
                      alt="Directory face reference"
                      className="w-8 h-8 rounded object-cover"
                    />
                    <div className="pr-1">
                      <div className="text-[10px] text-slate-400">1:1 Reference</div>
                      <div className="text-[11px] font-medium font-mono">{employeeCode}</div>
                    </div>
                  </div>
                )}

                {/* Bottom Detection + Liveness Progress */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 py-3 text-white space-y-1.5">
                  <div className="flex items-center gap-2">
                    {facePresentInLiveFeed ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Camera className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span className="text-xs">{liveDetectionHint}</span>
                  </div>
                  {phase === 'scanning' && (
                    <div className="h-1 w-full rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-200"
                        style={{ width: `${livenessProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {failureMessage && (
                <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Face Verification Failed</div>
                    <div className="text-[11px] mt-0.5 leading-relaxed">{failureMessage}</div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            {phase === 'verified_success' || phase === 'registered_success' ? 'Done' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2">
            {intent === 'register' &&
              phase !== 'registered_success' &&
              phase !== 'camera_error' && (
                <button
                  type="button"
                  onClick={() => void handleCaptureRegistration()}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-4 h-4" />
                  Capture &amp; Register Face
                </button>
              )}

            {intent !== 'register' && phase === 'verification_failed' && (
              <button
                type="button"
                onClick={handleRetryVerification}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" />
                Try Again
              </button>
            )}

            {intent !== 'register' && phase === 'scanning' && (
              <button
                type="button"
                onClick={() => void runFaceVerification()}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                {intent === 'check_out' ? 'Verify & Check Out' : 'Verify & Check In'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
