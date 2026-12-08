import React, { useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { LifeBuoy, ShieldAlert, Plus, CheckCircle2, Clock, X, Lock } from 'lucide-react';

export const HelpdeskGrievanceModule: React.FC = () => {
  const { helpdeskTickets, createHelpdeskTicket, updateHelpdeskTicket, employees, showToast, setActiveModule } = useHRMS();
  const { can, currentEmployee, scopedEmployees, dataScope, isEmployeeInScope, effectiveRole } = useRbac();

  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [ticketEmployeeId, setTicketEmployeeId] = useState(currentEmployee?.id || employees[0]?.id || 'EMP-1001');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<any>('IT Hardware');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketPriority, setTicketPriority] = useState<any>('High');
  const [isPoshEscalation, setIsPoshEscalation] = useState(false);

  const canCreateTicket = can('helpdesk_grievance', 'create');
  const canManageTickets = can('helpdesk_grievance', 'edit') || can('helpdesk_grievance', 'manage');

  if (!can('helpdesk_grievance', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/helpdesk"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const visibleTickets =
    dataScope === 'self' || dataScope === 'team'
      ? helpdeskTickets.filter((t) => isEmployeeInScope(t.employeeId, t.employeeName))
      : helpdeskTickets;

  const activeUserEmp = currentEmployee || employees[0];
  const selectableEmployees = dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees;

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateTicket) {
      showToast('error', 'You do not have permission to raise support tickets.', 'Access Denied');
      return;
    }
    if (!ticketSubject.trim()) return;

    const targetEmp =
      dataScope === 'self'
        ? activeUserEmp
        : employees.find((emp) => emp.id === ticketEmployeeId) || activeUserEmp;

    createHelpdeskTicket({
      employeeId: targetEmp?.id || 'EMP-1001',
      employeeName: targetEmp?.fullName || 'Employee',
      category: isPoshEscalation ? 'POSH Grievance' : ticketCategory,
      subject: ticketSubject,
      description: ticketDescription,
      priority: ticketPriority,
      isPoshEscalation,
    });

    setIsNewTicketOpen(false);
    setTicketSubject('');
    setTicketDescription('');
    setIsPoshEscalation(false);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              SLA SERVICE DESK & POSH COMPLIANCE
            </span>
            <span className="text-xs text-slate-400">· Internal Complaints Committee (ICC) Confidential Routing</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Helpdesk, SLA Queues & POSH Grievances
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hardware support tickets, payroll inquiries, and anonymous zero-retaliation POSH statutory complaints
          </p>
        </div>

        {canCreateTicket && (
          <button
            onClick={() => setIsNewTicketOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-xs transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Raise Support Ticket
          </button>
        )}
      </div>

      {/* POSH Notice Box */}
      <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800 flex items-start gap-3 text-xs">
        <Lock className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
        <div>
          <h4 className="font-bold text-rose-800 dark:text-rose-300">
            Prevention of Sexual Harassment (POSH Act, 2013) Safe Channel
          </h4>
          <p className="text-rose-700 dark:text-rose-400 text-[11px] mt-0.5 leading-relaxed">
            All grievances marked as POSH are routed directly and exclusively to the Internal Complaints Committee (ICC) Presiding Officer with guaranteed confidentiality and whistleblower protection.
          </p>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-sans">
                <th className="p-3 font-semibold">Ticket #</th>
                <th className="p-3 font-semibold">Employee</th>
                <th className="p-3 font-semibold">Category</th>
                <th className="p-3 font-semibold">Subject</th>
                <th className="p-3 font-semibold">Priority</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold">Assigned To</th>
                {canManageTickets && <th className="p-3 font-semibold">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="p-3 font-bold text-emerald-600 dark:text-emerald-400">{t.ticketNo}</td>
                  <td className="p-3 font-sans font-bold text-slate-800 dark:text-slate-200">
                    {employees.find((emp) => emp.id === t.employeeId)?.fullName || t.employeeName}
                  </td>
                  <td className="p-3 font-sans text-slate-600 dark:text-slate-400">{t.category}</td>
                  <td className="p-3 font-sans font-semibold text-slate-900 dark:text-white max-w-xs truncate">
                    {t.subject}
                  </td>
                  <td className="p-3 font-sans">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        t.priority === 'Urgent' || t.priority === 'High'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {t.priority}
                    </span>
                  </td>
                  <td className="p-3 font-sans">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        t.status === 'Resolved'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                          : t.status === 'Escalated to POSH IC'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="p-3 font-sans text-slate-500">{t.assignedTo || 'Unassigned'}</td>
                  {canManageTickets && (
                    <td className="p-3 font-sans">
                      {t.status !== 'Resolved' ? (
                        <div className="flex items-center gap-1.5">
                          {t.status === 'Open' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateHelpdeskTicket(t.id, {
                                  status: 'In Progress',
                                  assignedTo: activeUserEmp?.fullName || 'HR Support Desk',
                                })
                              }
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11px]"
                            >
                              Start
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateHelpdeskTicket(t.id, {
                                status: 'Resolved',
                                assignedTo: t.assignedTo || activeUserEmp?.fullName || 'HR Support Desk',
                              })
                            }
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                          >
                            Resolve
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-semibold">Closed</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Ticket Modal */}
      {isNewTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-slate-800 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h4 className="font-bold text-sm">Raise Helpdesk Ticket</h4>
              <button onClick={() => setIsNewTicketOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleTicketSubmit} className="space-y-4 text-xs">
              {dataScope !== 'self' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                    Employee *
                  </label>
                  <select
                    value={ticketEmployeeId}
                    onChange={(e) => setTicketEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {selectableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Ticket Category *
                </label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="IT Hardware">IT Hardware & Workstation</option>
                  <option value="Payroll Query">Payroll & Tax Query</option>
                  <option value="Leave & Attendance">Leave & Attendance Regularization</option>
                  <option value="Admin Facilities">Admin & Lab Facilities</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Ticket Subject *
                </label>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. Battery replacement for site testing laptop"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Detailed Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={ticketDescription}
                  onChange={(e) => setTicketDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="p-3 rounded-lg bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-rose-700 dark:text-rose-400">
                  <input
                    type="checkbox"
                    checked={isPoshEscalation}
                    onChange={(e) => setIsPoshEscalation(e.target.checked)}
                    className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>Mark as Confidential POSH Grievance</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewTicketOpen(false)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
