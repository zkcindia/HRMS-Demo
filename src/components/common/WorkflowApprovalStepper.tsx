import React, { useState } from 'react';
import { WorkflowTierApproval, UserRole } from '../../types/hrms';
import { CheckCircle2, Clock, AlertCircle, XCircle, PenTool, ChevronRight } from 'lucide-react';
import { DigitalSignaturePad } from './DigitalSignaturePad';

interface WorkflowApprovalStepperProps {
  currentTier: 1 | 2 | 3 | 4;
  approvalTiers: WorkflowTierApproval[];
  canApprove?: boolean;
  activeRole?: UserRole;
  onAction: (action: 'approve' | 'reject' | 'clarify', comments: string, signature?: string) => void;
}

export const WorkflowApprovalStepper: React.FC<WorkflowApprovalStepperProps> = ({
  currentTier,
  approvalTiers,
  canApprove = true,
  activeRole,
  onAction,
}) => {
  const [comment, setComment] = useState('');
  const [showSignPad, setShowSignPad] = useState(false);
  const [capturedSignature, setCapturedSignature] = useState<string | null>(null);

  const handleAction = (action: 'approve' | 'reject' | 'clarify') => {
    onAction(action, comment, capturedSignature || undefined);
    setComment('');
    setCapturedSignature(null);
    setShowSignPad(false);
  };

  const getTierIcon = (tierItem: WorkflowTierApproval, index: number) => {
    const tierNum = (index + 1) as 1 | 2 | 3 | 4;
    if (tierItem.status === 'approved') {
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    }
    if (tierItem.status === 'rejected') {
      return <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />;
    }
    if (tierItem.status === 'clarification') {
      return <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    }
    if (tierNum === currentTier && tierItem.status === 'pending') {
      return <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
    }
    return <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 flex items-center justify-center text-[10px] text-slate-400 font-mono shrink-0">{tierNum}</div>;
  };

  return (
    <div className="pt-1 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Multi-Tier Hierarchical Approval Workflow
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Universal 4-Layer Statutory Review &amp; Sign-Off Engine
          </p>
        </div>
        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md tabular-nums">
          Current: Tier {currentTier} / 4
        </span>
      </div>

      {/* Stepper Flow */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {approvalTiers.map((tier, idx) => {
          const isCurrent = idx + 1 === currentTier && tier.status === 'pending';
          const isCompleted = tier.status === 'approved';
          const isRejected = tier.status === 'rejected';

          return (
            <div
              key={tier.tier}
              className={`p-2.5 rounded-lg border transition-colors text-xs ${
                isCurrent
                  ? 'bg-blue-50/35 dark:bg-blue-950/20 border-blue-200/90 dark:border-blue-800/70'
                  : isCompleted
                  ? 'bg-emerald-50/45 dark:bg-emerald-950/20 border-emerald-200/75 dark:border-emerald-800/50'
                  : isRejected
                  ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200/75 dark:border-rose-800/60'
                  : 'bg-slate-50/60 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                {getTierIcon(tier, idx)}
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {tier.tierName}
                </span>
              </div>
              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                {tier.reviewerName}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {tier.reviewerRole}
              </div>

              {tier.timestamp && (
                <div className="mt-1 text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                  {tier.timestamp}
                </div>
              )}

              {tier.comments && (
                <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  &ldquo;{tier.comments}&rdquo;
                </div>
              )}

              {tier.signature && (
                <div className="mt-1.5 pt-1">
                  <div className="text-[9.5px] text-slate-400">Digital Seal</div>
                  <img src={tier.signature} alt="Sign" className="h-6 object-contain mt-0.5" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Reviewer Action Bar (Active for current tier) */}
      {canApprove && (
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-slate-700 dark:text-slate-300">
              Reviewer Actions for Tier {currentTier}
            </span>
            <button
              type="button"
              onClick={() => setShowSignPad(!showSignPad)}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline"
            >
              <PenTool className="w-3.5 h-3.5" />
              {capturedSignature ? 'Signature Attached (Click to re-sign)' : 'Add Digital Signature'}
            </button>
          </div>

          {showSignPad && (
            <div>
              <DigitalSignaturePad
                signerName={activeRole ? activeRole.toUpperCase().replace('_', ' ') : 'Authorized Officer'}
                onSave={(dataUrl) => {
                  setCapturedSignature(dataUrl);
                  setShowSignPad(false);
                }}
                onCancel={() => setShowSignPad(false)}
              />
            </div>
          )}

          {capturedSignature && (
            <div className="flex items-center gap-3 p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40">
              <img src={capturedSignature} alt="Attached Signature" className="h-8 object-contain" />
              <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                Digital signature stamped and verified for this tier submission.
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Enter review remarks, compliance checks, or stipulations..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 transition-colors"
            />
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleAction('clarify')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-300/80 dark:border-amber-700/80 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
              >
                Request Clarification
              </button>
              <button
                type="button"
                onClick={() => handleAction('reject')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-rose-300/80 dark:border-rose-700/80 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => handleAction('approve')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                Approve &amp; Advance Tier
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
