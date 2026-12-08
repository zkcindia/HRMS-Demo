import React, { useState } from 'react';
import {
  GraduationCap,
  Award,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Calendar,
  Building2,
  Printer,
  Download,
  X,
  FileCheck,
  Sparkles,
} from 'lucide-react';
import { LearningProgram } from '../../types/hrms';
import { ZkcLogo } from './ZkcLogo';

interface CertificateViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  program: LearningProgram;
  employeeName?: string;
  employeeCode?: string;
}

export const CertificateViewerModal: React.FC<CertificateViewerModalProps> = ({
  isOpen,
  onClose,
  program,
  employeeName = 'Aakash Venkatesh',
  employeeCode = 'ZKC-1007',
}) => {
  const [showQrVerification, setShowQrVerification] = useState(false);

  if (!isOpen) return null;

  const certificateNumber = `${program.certification.codePrefix}-${employeeCode.replace('ZKC-', '')}-089`;
  const issueDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const expiryDate =
    program.certification.validityMonths > 0
      ? new Date(Date.now() + program.certification.validityMonths * 30 * 86400000).toLocaleDateString(
          'en-IN',
          {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          }
        )
      : 'Lifetime (Never Expires)';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[94vh] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header bar */}
        <div className="p-4 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Official Accredited Certification Preview & Audit
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowQrVerification(!showQrVerification)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 transition-colors"
            >
              <QrCode className="w-3.5 h-3.5 text-blue-600" />
              {showQrVerification ? 'Hide QR Audit' : 'Scan QR Verification'}
            </button>
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Certificate
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-950/80">
          {/* Certificate Container with Royal Border */}
          <div
            id="certificate-print-area"
            className="w-full max-w-3xl bg-white text-slate-900 rounded-2xl p-10 border-8 border-double border-amber-600/40 shadow-2xl relative overflow-hidden font-serif"
          >
            {/* Background Seal Watermark */}
            <div className="absolute inset-0 flex items-center justify-center opacity-4 pointer-events-none select-none">
              <Award className="w-96 h-96 text-amber-600" />
            </div>

            {/* Corner Decorative Ornaments */}
            <div className="absolute top-3 left-3 w-8 h-8 border-t-2 border-l-2 border-amber-600" />
            <div className="absolute top-3 right-3 w-8 h-8 border-t-2 border-r-2 border-amber-600" />
            <div className="absolute bottom-3 left-3 w-8 h-8 border-b-2 border-l-2 border-amber-600" />
            <div className="absolute bottom-3 right-3 w-8 h-8 border-b-2 border-r-2 border-amber-600" />

            {/* Brand Header */}
            <div className="text-center space-y-2 relative z-10 font-sans">
              <div className="flex justify-center">
                <ZkcLogo size="md" surface="light" />
              </div>
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <span className="text-xs font-bold font-mono tracking-widest uppercase text-slate-700">
                  ZKC INDIA TECHNICAL LABS & INFRASTRUCTURE
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#0b1329]">
                CERTIFICATE OF ACCREDITED PROFICIENCY
              </h1>
              <p className="text-xs text-amber-700 font-serif italic">
                Issued under ISO 17025 High-Voltage Metrology & Indian Statutory Compliance Standards
              </p>
            </div>

            {/* Recipient Details */}
            <div className="text-center my-8 space-y-3 relative z-10">
              <p className="text-xs uppercase tracking-widest font-sans text-slate-500">
                This is to certify that
              </p>
              <div className="text-2xl font-bold font-serif text-[#0b1329] border-b-2 border-amber-500/60 inline-block px-8 pb-1">
                {employeeName}
              </div>
              <p className="text-xs font-mono text-slate-600 font-sans">
                Employee Code: <strong>{employeeCode}</strong> · Division: <strong>{program.targetDepartment}</strong>
              </p>
              <p className="text-xs text-slate-700 max-w-xl mx-auto leading-relaxed pt-2">
                has successfully completed the extensive learning journey, safety modules, and practical field evaluations for the accredited program:
              </p>
              <div className="text-xl font-bold text-blue-900 font-serif italic bg-amber-50/50 py-2 px-4 rounded-xl border border-amber-200/50 inline-block">
                {program.certification.certificateTitle}
              </div>
            </div>

            {/* Competency Audit Checkpoints */}
            <div className="grid grid-cols-3 gap-3 my-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center font-sans text-xs relative z-10">
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Evaluation Mode</span>
                <strong className="text-slate-800 font-mono">100% Mandatory Pass</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Field Practical Audit</span>
                <strong className="text-emerald-700 font-mono">Verified by Lead Trainer</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Validity / Renewal</span>
                <strong className="text-blue-700 font-mono">{expiryDate}</strong>
              </div>
            </div>

            {/* Signatures & QR Code Footer */}
            <div className="flex items-end justify-between pt-6 border-t border-slate-200 font-sans relative z-10">
              {/* Authorized Signatory 1 */}
              <div className="text-center">
                <div className="font-serif italic text-base text-slate-800 pb-1 border-b border-slate-400 min-w-[160px]">
                  {program.certification.authorizedSignatoryName}
                </div>
                <div className="text-[10px] font-bold text-slate-900 mt-1 uppercase">
                  {program.certification.authorizedSignatoryRole}
                </div>
                <div className="text-[9px] text-slate-400">ZKC INDIA CORPORATE BOARD</div>
              </div>

              {/* QR Verification Stamp */}
              <div className="flex flex-col items-center text-center">
                <div className="p-2 bg-white rounded-lg border-2 border-slate-900 shadow-xs">
                  <QrCode className="w-14 h-14 text-slate-900" />
                </div>
                <div className="text-[9px] font-mono text-slate-600 mt-1 font-bold">
                  {certificateNumber}
                </div>
                <span className="text-[8px] font-mono text-emerald-700 uppercase tracking-widest font-bold">
                  Secured & Verifiable
                </span>
              </div>

              {/* Authorized Signatory 2 */}
              <div className="text-center">
                <div className="font-serif italic text-base text-slate-800 pb-1 border-b border-slate-400 min-w-[160px]">
                  Authorized Signatory
                </div>
                <div className="text-[10px] font-bold text-slate-900 mt-1 uppercase">
                  Head of HR & Learning Academy
                </div>
                <div className="text-[9px] text-slate-400">ISSUED: {issueDate}</div>
              </div>
            </div>
          </div>

          {/* QR Verification Drawer (Simulated Mobile QR Scan View) */}
          {showQrVerification && (
            <div className="w-full max-w-3xl mt-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg text-xs space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between border-b pb-2 border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-900 dark:text-white">
                    ZKC INDIA Certificate Cryptographic Verification Portal
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  STATUS: VERIFIED GENUINE
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[11px]">
                <div>
                  <span className="text-slate-400 font-sans block text-[10px]">Certificate ID:</span>
                  <strong>{certificateNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block text-[10px]">Recipient:</span>
                  <strong>{employeeName} ({employeeCode})</strong>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block text-[10px]">Issue Date:</span>
                  <strong>{issueDate}</strong>
                </div>
                <div>
                  <span className="text-slate-400 font-sans block text-[10px]">Accreditation:</span>
                  <strong>ISO 17025 Compliant</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
