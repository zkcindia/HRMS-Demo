import React, { useState } from 'react';
import { CheckCircle2, PenTool, ShieldCheck, Type, X } from 'lucide-react';
import { Employee, ProvisionedAssetAllocation } from '../../types/hrms';
import { DigitalSignaturePad } from '../common/DigitalSignaturePad';
import { useHRMS } from '../../context/HRMSContext';

interface EmployeeAcknowledgementModalProps {
  isOpen: boolean;
  employee: Employee;
  allocation: ProvisionedAssetAllocation | null;
  onClose: () => void;
}

export const EmployeeAcknowledgementModal: React.FC<EmployeeAcknowledgementModalProps> = ({
  isOpen,
  employee,
  allocation,
  onClose,
}) => {
  const { acknowledgeProvisionedAsset } = useHRMS();

  const [confirmed, setConfirmed] = useState(false);
  const [signatureMode, setSignatureMode] = useState<'none' | 'typed' | 'drawn'>('typed');
  const [typedSignature, setTypedSignature] = useState(employee.fullName);
  const [drawnSignatureUrl, setDrawnSignatureUrl] = useState<string | undefined>(undefined);

  if (!isOpen || !allocation) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed) return;

    const ok = acknowledgeProvisionedAsset(employee.id, allocation.id, {
      confirmed: true,
      typedSignature: signatureMode === 'typed' ? typedSignature.trim() : undefined,
      signatureDataUrl: signatureMode === 'drawn' ? drawnSignatureUrl : undefined,
    });
    if (ok) {
      setConfirmed(false);
      setDrawnSignatureUrl(undefined);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Employee Asset Receipt Acknowledgement
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Confirm physical / resource custody for {employee.fullName} ({employee.id})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close acknowledgement modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4 text-xs">
          {/* Asset Summary Card */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-bold uppercase">
                {allocation.assetType}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Issued: {allocation.assignedDate}
              </span>
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {allocation.assetName}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
              <div>
                <span className="text-slate-400">Asset ID / Code:</span>{' '}
                <span className="font-mono font-semibold">{allocation.assetCode || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400">Serial / Ref:</span>{' '}
                <span className="font-mono font-semibold">{allocation.serialNumber || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400">Condition:</span>{' '}
                <span className="font-semibold">{allocation.condition}</span>
              </div>
              <div>
                <span className="text-slate-400">Issued By:</span>{' '}
                <span className="font-semibold">{allocation.issuedBy}</span>
              </div>
            </div>
            {allocation.accessories && (
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Accessories:</span>{' '}
                {allocation.accessories}
              </div>
            )}
          </div>

          {/* Mandatory Confirmation Checkbox */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
            />
            <span className="font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
              I confirm that I received the above company asset/resource in the stated condition and accept responsibility for its care and return upon exit.
            </span>
          </label>

          {/* Optional Signature Mode */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Signature (Optional)
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSignatureMode('none')}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    signatureMode === 'none'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  Checkbox Only
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureMode('typed')}
                  className={`px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1 ${
                    signatureMode === 'typed'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  <Type className="w-3 h-3" />
                  Typed
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureMode('drawn')}
                  className={`px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1 ${
                    signatureMode === 'drawn'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  <PenTool className="w-3 h-3" />
                  Draw
                </button>
              </div>
            </div>

            {signatureMode === 'typed' && (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={typedSignature}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder="Type your full name as digital signature"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-serif italic text-sm"
                />
                <span className="text-[10px] text-slate-400">
                  Recorded with employee ID ({employee.id}) and verification timestamp.
                </span>
              </div>
            )}

            {signatureMode === 'drawn' && (
              <div className="space-y-2">
                {drawnSignatureUrl ? (
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Drawn signature captured
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrawnSignatureUrl(undefined)}
                        className="underline text-slate-600 dark:text-slate-300"
                      >
                        Redraw
                      </button>
                    </div>
                    <img
                      src={drawnSignatureUrl}
                      alt="Employee signature preview"
                      className="h-20 bg-white rounded-lg border border-slate-200 object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <DigitalSignaturePad
                    signerName={employee.fullName}
                    onSave={(url) => setDrawnSignatureUrl(url)}
                  />
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!confirmed}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold shadow-xs flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirm Receipt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
