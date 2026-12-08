import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { HRLetterTemplate } from '../../types/hrms';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  FileText,
  Printer,
  Download,
  Copy,
  Sparkles,
  CheckCircle2,
  Building2,
  Eye,
  RefreshCw,
} from 'lucide-react';

export const HRLettersModule: React.FC = () => {
  const { hrLetterTemplates, employees, showToast, setActiveModule } = useHRMS();
  const { can, effectiveRole, dataScope, currentEmployee, scopedEmployees, isOwnRecord } = useRbac();

  const canViewDocs = can('documents', 'view');
  const canEditDoc = can('documents', 'create') || can('documents', 'edit') || can('documents', 'manage');

  const availableEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState(hrLetterTemplates[0]?.id || '');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    currentEmployee?.id || availableEmployees[0]?.id || ''
  );
  const [editableBody, setEditableBody] = useState(hrLetterTemplates[0]?.bodyContent || '');
  const [referenceNumber, setReferenceNumber] = useState('ZKC/HR/2026/0842');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    if (availableEmployees.length > 0 && !availableEmployees.some((e) => e.id === selectedEmployeeId)) {
      setSelectedEmployeeId(currentEmployee?.id || availableEmployees[0].id);
    }
  }, [availableEmployees, currentEmployee, selectedEmployeeId]);

  const selectedTemplate = hrLetterTemplates.find((t) => t.id === selectedTemplateId) || hrLetterTemplates[0];
  const selectedEmployee =
    availableEmployees.find((e) => e.id === selectedEmployeeId) || availableEmployees[0];
  const canExportDoc =
    can('documents', 'export') ||
    (selectedEmployee ? isOwnRecord(selectedEmployee.id, selectedEmployee.fullName) : false);

  const tokens = [
    { token: '{{COMPANY_NAME}}', label: 'Company Name' },
    { token: '{{EMPLOYEE_NAME}}', label: 'Employee Name' },
    { token: '{{EMPLOYEE_CODE}}', label: 'Employee Code' },
    { token: '{{DESIGNATION}}', label: 'Designation' },
    { token: '{{DEPARTMENT}}', label: 'Department' },
    { token: '{{BRANCH_NAME}}', label: 'Branch Name' },
    { token: '{{JOINING_DATE}}', label: 'Joining Date' },
    { token: '{{REPORTING_MANAGER}}', label: 'Reporting Manager' },
    { token: '{{SALARY}}', label: 'Annual Salary (CTC)' },
    { token: '{{ISSUE_DATE}}', label: 'Issue Date' },
  ];

  const handleTemplateChange = (tmplId: string) => {
    setSelectedTemplateId(tmplId);
    const tmpl = hrLetterTemplates.find((t) => t.id === tmplId);
    if (tmpl) {
      setEditableBody(tmpl.bodyContent);
    }
  };

  const insertToken = (tokenStr: string) => {
    setEditableBody((prev) => prev + ' ' + tokenStr);
  };

  // Replace tokens with actual employee values
  const getRenderedContent = () => {
    if (!selectedEmployee) return editableBody;

    let text = editableBody;
    text = text.replace(/\{\{COMPANY_NAME\}\}/g, 'ZKC INDIA PRIVATE LIMITED');
    text = text.replace(/\{\{EMPLOYEE_NAME\}\}/g, selectedEmployee.fullName);
    text = text.replace(/\{\{EMPLOYEE_CODE\}\}/g, selectedEmployee.employeeCode);
    text = text.replace(/\{\{DESIGNATION\}\}/g, selectedEmployee.designation);
    text = text.replace(/\{\{DEPARTMENT\}\}/g, selectedEmployee.department);
    text = text.replace(/\{\{BRANCH_NAME\}\}/g, selectedEmployee.branchName);
    text = text.replace(/\{\{JOINING_DATE\}\}/g, selectedEmployee.dateOfJoining);
    text = text.replace(/\{\{REPORTING_MANAGER\}\}/g, selectedEmployee.reportingManager);
    text = text.replace(/\{\{SALARY\}\}/g, `₹${(selectedEmployee.grossSalary * 12).toLocaleString('en-IN')}`);
    text = text.replace(/\{\{ISSUE_DATE\}\}/g, issueDate);
    text = text.replace(/\{\{LAST_WORKING_DATE\}\}/g, '31st March 2026');

    return text;
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadText = () => {
    if (!canExportDoc || !selectedEmployee) return;
    const rendered = getRenderedContent();
    const blob = new Blob([rendered], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${selectedTemplate.code}_${selectedEmployee.employeeCode}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('success', 'Official HR letter exported as document.', 'Letter Downloaded');
  };

  if (!canViewDocs) {
    return (
      <AccessDeniedView
        attemptedPath="/documents"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              OFFICIAL CORPORATE LETTERHEAD SUITE
            </span>
            <span className="text-xs text-slate-400">· Offer, Appointment, Promotion & Relieving Letters</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Dynamic HR Letters & Document Generator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select templates, insert dynamic placeholder tokens, and generate branded executive letters with digital seals
          </p>
        </div>

        {canExportDoc && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadText}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              Download
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Letterhead
            </button>
          </div>
        )}
      </div>

      {/* Editor & Preview Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Template Config & Text Editor */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Select Letter Template *
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
              >
                {hrLetterTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Select Target Employee *
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                disabled={dataScope === 'self'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold disabled:opacity-70"
              >
                {availableEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode}) · {e.designation}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Official Reference Number
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                disabled={!canEditDoc}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Issue Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                disabled={!canEditDoc}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white disabled:opacity-70"
              />
            </div>
          </div>

          {/* Quick Insert Token Chips */}
          {canEditDoc && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
                Quick Insert Token Chips (Click to insert into cursor)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {tokens.map((tok) => (
                  <button
                    key={tok.token}
                    type="button"
                    onClick={() => insertToken(tok.token)}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 font-mono text-[10px] border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    + {tok.token}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Editable Text Area */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-500 uppercase">
                Letter Body Content (Full Markdown / Plain Text)
              </label>
              {canEditDoc && (
                <button
                  type="button"
                  onClick={() => setEditableBody(selectedTemplate.bodyContent)}
                  className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reset Template
                </button>
              )}
            </div>
            <textarea
              rows={14}
              value={editableBody}
              onChange={(e) => setEditableBody(e.target.value)}
              disabled={!canEditDoc}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed disabled:opacity-75"
            />
          </div>
        </div>

        {/* Right Column: Live Letterhead Preview */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md flex flex-col justify-between print:border-none print:shadow-none text-slate-900 dark:text-slate-100">
          <div className="space-y-6">
            {/* Corporate Letterhead Banner */}
            <div className="flex items-start justify-between pb-4 border-b-2 border-emerald-600">
              <div className="flex items-center gap-3">
                <ZkcLogo size="md" surface="light" />
                <div>
                  <h3 className="text-base font-extrabold tracking-wider text-slate-900 dark:text-white uppercase">
                    ZKC INDIA PRIVATE LIMITED
                  </h3>
                  <div className="text-[10px] text-slate-500 font-mono">
                    CIN: U72900KA2018PTC112345 · GSTIN: 29AABCZ1234F1Z5
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Registered Tech Facility: Lightcircle Jaidev Vihar, Bhubaneswar - 751013
                  </div>
                </div>
              </div>

              <div className="text-right text-[11px] font-mono text-slate-500">
                <div>Ref: <strong className="text-slate-800 dark:text-slate-200">{referenceNumber}</strong></div>
                <div>Date: <strong className="text-slate-800 dark:text-slate-200">{issueDate}</strong></div>
              </div>
            </div>

            {/* Letter Title */}
            <div className="text-center">
              <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white underline decoration-emerald-500 underline-offset-4">
                {selectedTemplate.title}
              </h4>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1">
                Subject: {selectedTemplate.subject.replace('{{EMPLOYEE_NAME}}', selectedEmployee?.fullName || '')}
              </p>
            </div>

            {/* Live Populated Letter Content */}
            <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line font-sans px-2">
              {getRenderedContent()}
            </div>
          </div>

          {/* Letterhead Footer & Digital Stamp */}
          <div className="mt-8 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-end justify-between text-xs">
            <div>
              <div className="text-[10px] text-slate-400">Authorized HR & Corporate Seal</div>
              <div className="font-bold text-slate-900 dark:text-white mt-1">
                {employees.find((e) => /hr|human resource/i.test(e.designation))?.fullName || 'Authorized HR Signatory'}
              </div>
              <div className="text-[11px] text-slate-500">Head of Human Resources</div>
              <div className="text-[10px] font-mono text-emerald-600">ZKC INDIA PRIVATE LIMITED</div>
            </div>

            <div className="w-24 h-24 border-2 border-dashed border-emerald-500/50 rounded-full flex flex-col items-center justify-center text-center p-1 font-mono text-[8px] text-emerald-600 rotate-[-12deg]">
              <span className="font-bold">ZKC INDIA</span>
              <span>CORPORATE</span>
              <span>VERIFIED SEAL</span>
              <span>2026</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
