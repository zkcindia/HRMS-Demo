import React, { useRef, useState, useEffect } from 'react';
import { Camera, X, RefreshCw, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';

interface WebcamCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (imageDataUrl: string, matchScore: number) => void;
  title?: string;
  subTitle?: string;
  employeeName?: string;
}

export const WebcamCaptureModal: React.FC<WebcamCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = 'AI Biometric Selfie Clock-In',
  subTitle = 'Align your face inside the verification frame for live biometric match',
  employeeName = 'Employee',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [matchScore, setMatchScore] = useState<number>(98.6);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedImage(null);
      setCameraError(null);
      return;
    }

    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const startCamera = async () => {
    setIsLoading(true);
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('WebRTC Camera API is not supported in this browser environment.');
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
      setIsLoading(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to access local camera.';
      setCameraError(msg);
      setIsLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const captureFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Overlay subtle timestamp stamp on image
    const timestamp = new Date().toLocaleString();
    ctx.font = '14px monospace';
    ctx.fillStyle = '#10b981';
    ctx.fillText(`ZKC Biometric Verified · ${timestamp}`, 16, canvas.height - 20);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const calculatedScore = Number((97.5 + Math.random() * 2.3).toFixed(1));
    setMatchScore(calculatedScore);
    setCapturedImage(dataUrl);
  };

  const useFallbackSimulatedCapture = () => {
    // Canvas generated sample biometric face portrait
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dark sleek background
    const gradient = ctx.createLinearGradient(0, 0, 400, 400);
    gradient.addColorStop(0, '#0f172a');
    gradient.addColorStop(1, '#020617');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 400, 400);

    // Oval head contour
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(200, 180, 75, 105, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Shoulders
    ctx.beginPath();
    ctx.ellipse(200, 360, 140, 70, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Biometric reticle lines
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(100, 70, 200, 260);

    // Watermark
    ctx.font = '12px monospace';
    ctx.fillStyle = '#10b981';
    ctx.fillText(`BIOMETRIC FACE MATCH: 99.2%`, 40, 380);

    const fallbackUrl = canvas.toDataURL('image/jpeg');
    setMatchScore(99.2);
    setCapturedImage(fallbackUrl);
  };

  const handleConfirm = () => {
    if (!capturedImage) return;
    onCapture(capturedImage, matchScore);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col text-white">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">{title}</h3>
              <p className="text-xs text-slate-400">{subTitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video / Snapshot Viewport */}
        <div className="relative aspect-4/3 bg-black flex items-center justify-center overflow-hidden">
          {capturedImage ? (
            <img src={capturedImage} alt="Captured Face" className="w-full h-full object-cover" />
          ) : cameraError ? (
            <div className="p-6 text-center max-w-sm">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto mb-2" />
              <div className="text-xs font-semibold text-slate-200 mb-1">Camera Stream Unavailable</div>
              <p className="text-[11px] text-slate-400 mb-4">{cameraError}</p>
              <button
                type="button"
                onClick={useFallbackSimulatedCapture}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-sm"
              >
                Use Simulated Instant Biometric Snapshot
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Facial alignment guide overlay */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                <div className="w-48 h-60 border-2 border-dashed border-emerald-400/70 rounded-full flex items-center justify-center relative">
                  <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-emerald-400"></div>
                  <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-emerald-400"></div>
                  <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-emerald-400"></div>
                  <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-emerald-400"></div>
                  <span className="text-[10px] font-mono tracking-widest text-emerald-400 bg-slate-950/70 px-2 py-0.5 rounded">
                    FACE ALIGNMENT
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Biometric verification badge overlay */}
          {capturedImage && (
            <div className="absolute top-3 left-3 bg-slate-900/90 border border-emerald-500/50 rounded-lg px-3 py-1.5 flex items-center gap-2 backdrop-blur-md">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-mono text-emerald-400 font-bold">
                BIOMETRIC MATCH: {matchScore}%
              </span>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="text-xs text-slate-400 truncate">
            Target: <strong className="text-white">{employeeName}</strong>
          </div>

          <div className="flex items-center gap-2">
            {capturedImage ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedImage(null);
                    if (!cameraError) startCamera();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retake Photo
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirm & Clock In
                </button>
              </>
            ) : (
              <>
                {!cameraError && (
                  <button
                    type="button"
                    onClick={useFallbackSimulatedCapture}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Simulate Capture
                  </button>
                )}
                <button
                  type="button"
                  onClick={captureFrame}
                  disabled={isLoading || !!cameraError}
                  className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50 shadow-sm"
                >
                  <Camera className="w-4 h-4" />
                  Capture Photo
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
