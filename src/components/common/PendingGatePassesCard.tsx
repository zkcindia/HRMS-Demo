import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { GatePassProofPhoto, StaffMovementPass } from '../../types/hrms';
import {
  DoorOpen,
  Clock,
  Package,
  CheckCircle2,
  XCircle,
  Eye,
  Upload,
  X,
  Image as ImageIcon,
  UserCheck,
} from 'lucide-react';

interface PendingGatePassesCardProps {
  onNavigateStaffMovement?: () => void;
}

export const PendingGatePassesCard: React.FC<PendingGatePassesCardProps> = ({
  onNavigateStaffMovement,
}) => {
  const {
    staffMovements,
    attendanceRules,
    approveMovementDirect,
    rejectMovementDirect,
    uploadGatePassProof,
    showToast,
  } = useHRMS();
  const { can, currentEmployee, roleGroup } = useRbac();

  const [selectedPassId, setSelectedPassId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<'view' | 'approve' | 'reject'>('view');
  const [remarks, setRemarks] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [pendingProof, setPendingProof] = useState<GatePassProofPhoto | null>(null);

  const canApprove = roleGroup === 'super_admin' && can('staff_movement', 'approve');
  const canReject = roleGroup === 'super_admin' && can('staff_movement', 'reject');

  // Strict Approver Isolation:
  // ONLY Super Administrator can approve or reject Gate Passes across all branches.
  // HR, Managers, and Employees do NOT see Gate Pass approval controls.
  const pendingPasses = useMemo(() => {
    if (roleGroup !== 'super_admin' || (!canApprove && !canReject)) return [];
    return staffMovements.filter(
      (m) =>
        (m.status === 'Pending' || m.status === 'Requested') &&
        (!currentEmployee || m.employeeId !== currentEmployee.id)
    );
  }, [staffMovements, canApprove, canReject, roleGroup, currentEmployee]);

  const selectedPass: StaffMovementPass | null = useMemo(
    () => staffMovements.find((m) => m.id === selectedPassId) || null,
    [staffMovements, selectedPassId]
  );

  if (roleGroup !== 'super_admin' || (!canApprove && !canReject)) return null;

  const openModal = (pass: StaffMovementPass, mode: 'view' | 'approve' | 'reject') => {
    setSelectedPassId(pass.id);
    setActionMode(mode);
    setRemarks('');
    setRejectionReason('');
    setPendingProof(null);
  };

  const closeModal = () => {
    setSelectedPassId(null);
    setRemarks('');
    setRejectionReason('');
    setPendingProof(null);
  };

  const handlePhotoUpload = (file: File | undefined, pass: StaffMovementPass) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Please upload a valid image file (PNG, JPG, WebP).', 'Invalid Image');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        showToast('error', 'Failed to read proof photo.', 'Upload Error');
        return;
      }
      const proof: GatePassProofPhoto = {
        dataUrl,
        fileName: file.name,
        uploadedBy: currentEmployee?.fullName || roleGroup,
        uploadedByEmployeeId: currentEmployee?.id,
        uploadedAt: new Date().toLocaleString(),
        gatePassId: pass.id,
      };
      setPendingProof(proof);
      uploadGatePassProof(pass.id, proof);
    };
    reader.onerror = () => {
      showToast('error', 'Error reading selected proof photo file.', 'Upload Error');
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmApprove = () => {
    if (!selectedPass) return;
    const ok = approveMovementDirect(
      selectedPass.id,
      remarks,
      pendingProof || undefined,
      currentEmployee
        ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
        : undefined
    );
    if (ok) closeModal();
  };

  const handleConfirmReject = () => {
    if (!selectedPass) return;
    if (attendanceRules.gatePassSettings.rejectionReasonRequired && !rejectionReason.trim()) {
      showToast('error', 'Please enter a rejection reason before rejecting.', 'Reason Required');
      return;
    }
    const ok = rejectMovementDirect(
      selectedPass.id,
      rejectionReason,
      currentEmployee
        ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
        : undefined
    );
    if (ok) closeModal();
  };

  return (
    <div
      data-testid="approver-pending-gatepasses-card"
      className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <DoorOpen className="w-4 h-4 text-[#2563EB]" />
          <h3 className="text-sm font-bold text-slate-900">
            Pending Gate Pass Approvals
          </h3>
          <span
            data-testid="pending-gatepass-count"
            className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-amber-100 text-amber-800"
          >
            {pendingPasses.length}
          </span>
        </div>
        {onNavigateStaffMovement && (
          <button
            type="button"
            onClick={onNavigateStaffMovement}
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            Open Staff Movement &rarr;
          </button>
        )}
      </div>

      {pendingPasses.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500">
          No pending Gate Pass requests assigned for your approval right now.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {pendingPasses.map((pass) => (
            <div
              key={pass.id}
              data-testid={`dashboard-gatepass-row-${pass.id}`}
              className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {pass.employeeName}
                  </span>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {pass.employeeId}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#2563EB]">
                    {pass.purpose}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                    Pending Approval
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    Out: <strong className="text-slate-800">{pass.departureTime}</strong> ({pass.outTimeMode})
                  </span>
                  <span>
                    Expected Return: <strong className="text-slate-800">{pass.expectedReturnTime}</strong>
                  </span>
                  <span>
                    Approver: <strong className="text-slate-800">{pass.approverName}</strong>
                  </span>
                  {pass.itemsTaken && pass.itemsTaken.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                      <Package className="w-3 h-3" />
                      {pass.itemsTaken.length} item{pass.itemsTaken.length > 1 ? 's' : ''}:{' '}
                      {pass.itemsTaken.map((i) => `${i.itemName} (x${i.quantity})`).join(', ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openModal(pass, 'view')}
                  data-testid={`dash-gp-view-${pass.id}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </button>
                {canApprove && (
                  <button
                    type="button"
                    onClick={() => openModal(pass, 'approve')}
                    data-testid={`dash-gp-approve-${pass.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                {canReject && (
                  <button
                    type="button"
                    onClick={() => openModal(pass, 'reject')}
                    data-testid={`dash-gp-reject-${pass.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Approver Inspection & Action Modal */}
      {selectedPass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Gate Pass {selectedPass.passNumber} — {selectedPass.purpose}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedPass.employeeName} ({selectedPass.employeeId}) · {selectedPass.department}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Time & Approver Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Out Time ({selectedPass.outTimeMode})</div>
                  <div className="font-bold text-slate-900 mt-0.5">{selectedPass.departureTime}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Expected Return</div>
                  <div className="font-bold text-slate-900 mt-0.5">{selectedPass.expectedReturnTime}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Assigned Approver</div>
                  <div className="font-bold text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                    {selectedPass.approverName} ({selectedPass.approverEmployeeId})
                  </div>
                </div>
              </div>

              {/* Purpose-specific details */}
              <div className="p-3.5 rounded-lg border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-800">Purpose Details ({selectedPass.purpose})</div>
                {selectedPass.purpose === 'Customer Visit' && selectedPass.customerDetails && (
                  <div className="grid grid-cols-2 gap-2 text-slate-600">
                    <div>Customer: <strong className="text-slate-900">{selectedPass.customerDetails.customerName}</strong></div>
                    <div>Contact: <strong className="text-slate-900">{selectedPass.customerDetails.customerContact}</strong></div>
                    <div className="col-span-2">Address: <strong className="text-slate-900">{selectedPass.customerDetails.customerAddress}</strong></div>
                    {selectedPass.customerDetails.companyName && (
                      <div>Company: <strong className="text-slate-900">{selectedPass.customerDetails.companyName}</strong></div>
                    )}
                    {selectedPass.customerDetails.billInvoiceNumber && (
                      <div>Bill/Invoice: <strong className="text-slate-900">{selectedPass.customerDetails.billInvoiceNumber}</strong></div>
                    )}
                    {selectedPass.customerDetails.salesOrderNumber && (
                      <div>Sales Order: <strong className="text-slate-900">{selectedPass.customerDetails.salesOrderNumber}</strong></div>
                    )}
                  </div>
                )}
                {selectedPass.purpose === 'Showroom / Branch-to-Branch Visit' && selectedPass.branchVisitDetails && (
                  <div className="grid grid-cols-2 gap-2 text-slate-600">
                    <div>From Branch: <strong className="text-slate-900">{selectedPass.branchVisitDetails.fromBranch}</strong></div>
                    <div>To Branch: <strong className="text-slate-900">{selectedPass.branchVisitDetails.toBranch}</strong></div>
                  </div>
                )}
                <div className="text-slate-600">
                  Reason: <strong className="text-slate-900">{selectedPass.reason}</strong>
                </div>
                {selectedPass.remarks && (
                  <div className="text-slate-600">
                    Remarks: <strong className="text-slate-900">{selectedPass.remarks}</strong>
                  </div>
                )}
              </div>

              {/* Items / Tools Taken */}
              <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                <div className="font-semibold text-slate-800">
                  Items / Tools Taken ({selectedPass.itemsTaken?.length || 0})
                </div>
                {!selectedPass.itemsTaken || selectedPass.itemsTaken.length === 0 ? (
                  <div className="text-slate-500">No items/tools attached to this Gate Pass.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                          <th className="py-1.5 pr-3">Item / Tool</th>
                          <th className="py-1.5 pr-3">Qty</th>
                          <th className="py-1.5 pr-3">Details / Remarks</th>
                          <th className="py-1.5 pr-3">Out Condition</th>
                          <th className="py-1.5">Out Photo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedPass.itemsTaken.map((item) => (
                          <tr key={item.id}>
                            <td className="py-1.5 pr-3 font-medium text-slate-900">
                              <div>{item.itemName}</div>
                              {item.toolId && (
                                <span className="inline-block mt-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                                  {item.toolId}{item.toolAssetCode ? ` · ${item.toolAssetCode}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 pr-3">{item.quantity}</td>
                            <td className="py-1.5 pr-3 text-slate-600">{item.remarks || item.details || '—'}</td>
                            <td className="py-1.5 pr-3">{item.condition}</td>
                            <td className="py-1.5">
                              {item.outPhoto ? (
                                <img
                                  src={item.outPhoto.dataUrl}
                                  alt={item.outPhoto.fileName}
                                  className="w-10 h-10 object-cover rounded border border-slate-200"
                                />
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Manual Gate Pass Photo / Proof */}
              <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#2563EB]" />
                    Manual Gate Pass Photo / Proof
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#2563EB] bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer">
                    <Upload className="w-3 h-3" /> Upload Proof Photo
                    <input
                      type="file"
                      accept="image/*"
                      data-testid="approver-proof-upload-input"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0], selectedPass)}
                    />
                  </label>
                </div>
                {selectedPass.proofPhoto ? (
                  <div className="flex items-start gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200/70">
                    <img
                      src={selectedPass.proofPhoto.dataUrl}
                      alt={selectedPass.proofPhoto.fileName}
                      className="w-20 h-20 object-cover rounded border border-slate-200 bg-white"
                    />
                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="font-semibold text-slate-900">{selectedPass.proofPhoto.fileName}</div>
                      <div>Uploaded by: {selectedPass.proofPhoto.uploadedBy}</div>
                      <div>Uploaded at: {selectedPass.proofPhoto.uploadedAt}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">
                    No manual Gate Pass proof uploaded yet.
                    {attendanceRules.gatePassSettings.proofPhotoRequired && (
                      <span className="text-rose-600 font-medium ml-1">(Required for approval)</span>
                    )}
                  </div>
                )}
              </div>

              {/* Decision Controls */}
              {actionMode === 'approve' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Approval Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    data-testid="approver-approve-remarks"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Verified items and timing; cleared for exit."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              {actionMode === 'reject' && (
                <div>
                  <label className="block font-medium text-rose-700 mb-1">
                    Rejection Reason {attendanceRules.gatePassSettings.rejectionReasonRequired ? '*' : '(Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    data-testid="approver-reject-reason"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Specify why this Gate Pass is rejected..."
                    className="w-full px-3 py-2 border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-200"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Close
              </button>
              {actionMode === 'view' && canApprove && (
                <button
                  type="button"
                  onClick={() => setActionMode('approve')}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Approve Gate Pass
                </button>
              )}
              {actionMode === 'view' && canReject && (
                <button
                  type="button"
                  onClick={() => setActionMode('reject')}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Reject Gate Pass
                </button>
              )}
              {actionMode === 'approve' && (
                <button
                  type="button"
                  data-testid="approver-confirm-approve-btn"
                  onClick={handleConfirmApprove}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Confirm Approval
                </button>
              )}
              {actionMode === 'reject' && (
                <button
                  type="button"
                  data-testid="approver-confirm-reject-btn"
                  onClick={handleConfirmReject}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Confirm Rejection
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
