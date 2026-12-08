import React, { useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { Megaphone, CheckCircle2, ShieldAlert, Plus, Calendar, Eye, X, Send } from 'lucide-react';
import { Announcement } from '../../types/hrms';

export const AnnouncementsModule: React.FC = () => {
  const { announcements, createAnnouncement, acknowledgeAnnouncement, employees, showToast, setActiveModule } = useHRMS();
  const { can, currentEmployee, effectiveRole } = useRbac();

  const currentEmpId = currentEmployee?.id || employees[0]?.id || 'EMP-1001';

  // New circular modal state
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Announcement['category']>('Policy');
  const [priority, setPriority] = useState<Announcement['priority']>('General');
  const [mandatory, setMandatory] = useState(true);

  const canCreateAnnouncement = can('announcements', 'create');

  if (!can('announcements', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/announcements"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleCreateAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateAnnouncement) {
      showToast('error', 'You do not have permission to publish circulars.', 'Access Denied');
      return;
    }
    if (!title.trim() || !content.trim()) {
      showToast('error', 'Please enter both title and circular content.', 'Validation Error');
      return;
    }

    createAnnouncement({
      title,
      content,
      category,
      priority,
      publishedDate: new Date().toISOString().split('T')[0],
      mandatoryAcknowledgement: mandatory,
    });

    setTitle('');
    setContent('');
    setIsNewModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              MANDATORY CORPORATE COMPLIANCE CIRCULARS
            </span>
            <span className="text-xs text-slate-400">· Read Receipts & Statutory Bulletins</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Company Circulars & Official Notices
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Publish executive directives, statutory holiday declarations, and track mandatory employee acknowledgements
          </p>
        </div>

        {canCreateAnnouncement && (
          <button
            onClick={() => setIsNewModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Publish New Circular
          </button>
        )}
      </div>

      <div className="space-y-4">
        {announcements.map((ann) => {
          const isAcknowledged = ann.acknowledgedBy.includes(currentEmpId);

          return (
            <div
              key={ann.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {ann.category}
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">{ann.publishedDate}</span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                    {ann.title}
                  </h4>
                </div>

                {ann.priority === 'Urgent' && (
                  <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    URGENT COMPLIANCE
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                {ann.content}
              </p>

              <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <span className="text-slate-500">
                  Read Acknowledgement Audit: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{ann.acknowledgedBy.length} Staff Signed Off</strong>
                </span>

                {ann.mandatoryAcknowledgement && (
                  <div>
                    {isAcknowledged ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        <CheckCircle2 className="w-4 h-4" />
                        Formal Acknowledgement Recorded
                      </span>
                    ) : (
                      <button
                        onClick={() => acknowledgeAnnouncement(ann.id, currentEmpId)}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors shadow-xs"
                      >
                        Acknowledge Circular
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* New Circular Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-emerald-500" />
                Draft & Broadcast Corporate Circular
              </h3>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Circular Subject / Directive Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Q1 ISO 17025 Metrology Audit Protocol & Site Rules"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Classification Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Policy">HR Policy Update</option>
                    <option value="Safety Alert">Safety & Electrical Alert</option>
                    <option value="Corporate Update">Corporate Directives</option>
                    <option value="Holiday">Statutory Holiday Notice</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Priority Level
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="General">General Notice</option>
                    <option value="Important">Important Bulletin</option>
                    <option value="Urgent">Urgent Statutory Compliance</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Directive Body & Instructions
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Detail the mandatory compliance regulations, deadlines, and staff actions required..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="mandatoryCheck"
                  checked={mandatory}
                  onChange={(e) => setMandatory(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="mandatoryCheck" className="text-slate-700 dark:text-slate-300 cursor-pointer">
                  Require digital employee read acknowledgement audit trail
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publish & Broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
