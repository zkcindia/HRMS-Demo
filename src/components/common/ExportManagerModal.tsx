import React, { useEffect, useState, useMemo } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { ZkcLogo, ZKC_LOGO_SRC } from './ZkcLogo';
import { Download, Printer, FileSpreadsheet, FileText, X, Filter, Table } from 'lucide-react';

interface ExportManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDomain?: string;
}

export const ExportManagerModal: React.FC<ExportManagerModalProps> = ({
  isOpen,
  onClose,
  initialDomain = 'employees',
}) => {
  const {
    employees,
    attendance,
    leaveRequests,
    payroll,
    salaryPayments,
    allowanceRules,
    employeeExpenses,
    employeeLoans,
    electricalTools,
    siteVisits,
    staffMovements,
    hrDocuments,
    tasks,
    assets,
    activeBranch,
    showToast,
  } = useHRMS();
  const { can, dataScope, isEmployeeInScope } = useRbac();

  const allDomainOptions = useMemo(
    () => [
      { id: 'employees', moduleId: 'employees', label: 'Employees & Headcount Roster' },
      { id: 'attendance', moduleId: 'attendance', label: 'Attendance & Biometric Punches' },
      { id: 'leave', moduleId: 'leave', label: 'Leave Requests & Approvals' },
      { id: 'payroll', moduleId: 'payroll', label: 'Payroll Register & Statutory Deductions' },
      { id: 'salary_payments', moduleId: 'payroll', label: 'Salary Payments & Disbursement Ledger' },
      { id: 'allowances', moduleId: 'allowances', label: 'Staff Allowances & CTC Rules' },
      { id: 'expenses', moduleId: 'expenses', label: 'Employee Expenses & Reimbursements' },
      { id: 'loans', moduleId: 'expenses', label: 'Employee Loans & EMI Recovery' },
      { id: 'tour_expenses', moduleId: 'tour_expenses', label: 'Tour & Travel Expense Claims' },
      { id: 'full_and_final', moduleId: 'full_and_final', label: 'Full & Final (F&F) Settlements' },
      { id: 'electrical_tools', moduleId: 'electrical_tools', label: 'Electrical Tools Lab & Calibration' },
      { id: 'site_visits', moduleId: 'site_visits', label: 'Client Site Visits & Odometer Logs' },
      { id: 'staff_movement', moduleId: 'staff_movement', label: 'Staff Movement & Gate Passes' },
      { id: 'hr_documents', moduleId: 'documents', label: 'HR Document Vault & Compliance' },
      { id: 'tasks', moduleId: 'tasks_projects', label: 'Tasks, Projects & Sprints' },
      { id: 'assets', moduleId: 'assets', label: 'IT & Hardware Asset Inventory' },
    ],
    []
  );

  const domainOptions = useMemo(
    () => allDomainOptions.filter((opt) => can(opt.moduleId, 'view')),
    [allDomainOptions, can]
  );

  const [selectedDomain, setSelectedDomain] = useState<string>(initialDomain);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('2026-01-01');
  const [toDate, setToDate] = useState<string>('2027-12-31');

  useEffect(() => {
    if (isOpen && initialDomain && domainOptions.some((d) => d.id === initialDomain)) {
      setSelectedDomain(initialDomain);
    }
  }, [isOpen, initialDomain, domainOptions]);

  useEffect(() => {
    if (domainOptions.length > 0 && !domainOptions.some((d) => d.id === selectedDomain)) {
      setSelectedDomain(domainOptions[0].id);
    }
  }, [domainOptions, selectedDomain]);

  const activeDomainMeta = domainOptions.find((d) => d.id === selectedDomain);
  const activeModuleId = activeDomainMeta?.moduleId || 'reports';
  const canExportDomain = Boolean(activeDomainMeta) && (can(activeModuleId, 'export') || can('reports', 'export'));
  const restrictToScopedEmployees = dataScope === 'self' || dataScope === 'team';
  const canSeeCompensation = dataScope !== 'limited' && can('payroll', 'view');

  // Derive preview data according to active domain and filter criteria
  const previewData = useMemo(() => {
    if (!activeDomainMeta || !can(activeDomainMeta.moduleId, 'view')) return [];
    let raw: Record<string, unknown>[] = [];

    if (selectedDomain === 'employees') {
      const visibleEmps = restrictToScopedEmployees
        ? employees.filter((e) => isEmployeeInScope(e.id, e.fullName))
        : employees;
      raw = visibleEmps.map((e) => {
        const base: Record<string, unknown> = {
          'Employee Code': e.employeeCode,
          'Full Name': e.fullName,
          'Designation': e.designation,
          'Department': e.department,
          'Branch': e.branchName,
          'Joining Date': e.dateOfJoining,
          'Status': e.status,
        };
        if (canSeeCompensation) {
          base['Gross Salary (INR)'] = e.grossSalary;
          base['PF / UAN'] = e.pfUanNumber;
        }
        return base;
      });
    } else if (selectedDomain === 'attendance') {
      const visibleAtt = restrictToScopedEmployees
        ? attendance.filter((a) => isEmployeeInScope(a.employeeId, a.employeeName))
        : attendance;
      raw = visibleAtt.map((a) => ({
        'Date': a.date,
        'Employee': a.employeeName,
        'Status': a.status.toUpperCase(),
        'Punch In': a.punchIn || '--:--',
        'Punch Out': a.punchOut || '--:--',
        'Hours Logged': a.workingHours,
        'Method': a.method.toUpperCase(),
        'Biometric Match': a.biometricScore ? `${a.biometricScore}%` : 'N/A',
        'Location': a.location || 'HQ',
      }));
    } else if (selectedDomain === 'leave') {
      const visibleLeaves = restrictToScopedEmployees
        ? leaveRequests.filter((l) => isEmployeeInScope(l.employeeId, l.employeeName))
        : leaveRequests;
      raw = visibleLeaves.map((l) => ({
        'Leave ID': l.id,
        'Employee': l.employeeName,
        'Department': l.department,
        'Type': l.leaveType,
        'From': l.fromDate,
        'To': l.toDate,
        'Days': l.days,
        'Status': l.status.toUpperCase(),
        'Tier Level': `Tier ${l.currentTier}`,
      }));
    } else if (selectedDomain === 'payroll') {
      const visiblePay = payroll.filter((p) => {
        if (!isEmployeeInScope(p.employeeId, p.employeeName)) return false;
        const pBr = p.branchId || p.branch;
        if (activeBranch !== 'all' && pBr !== activeBranch) return false;
        return true;
      });
      raw = visiblePay.map((p) => {
        const payTx = salaryPayments.find(
          (sp) => sp.payrollId === p.id && !['Rejected', 'Cancelled'].includes(sp.paymentStatus)
        );
        return {
          'Payroll ID': p.id,
          'Employee ID': p.employeeId,
          'Employee': p.employeeName,
          'Branch': p.branchName || p.branch,
          'Designation': p.designation,
          'Month': p.monthYear,
          'Basic (₹)': p.basic,
          'Bonus / Incentive (₹)': (p.bonus || 0) + (p.incentive || 0),
          'Gross (₹)': p.grossEarnings,
          'PF Deduction (₹)': p.pfEmployee,
          'ESI Deduction (₹)': p.esiEmployee,
          'PT (₹)': p.profTax,
          'TDS (₹)': p.tds,
          'Loan Recovery (₹)': p.loanDeduction || 0,
          'Net Salary (₹)': p.netSalary,
          'Payroll Status': p.status,
          'Payment Status': payTx ? payTx.paymentStatus : p.status === 'Paid' || p.status === 'Disbursed' ? 'Paid' : 'Pending',
          'Payment Method': payTx?.paymentMethod || p.salaryPaymentMethod || 'Bank Transfer',
          'UTR / Receipt': payTx?.utrNumber || payTx?.receiptNumber || payTx?.chequeNumber || '',
        };
      });
    } else if (selectedDomain === 'salary_payments') {
      const visiblePayments = salaryPayments.filter((sp) => {
        if (!isEmployeeInScope(sp.employeeId, sp.employeeName)) return false;
        const spBr = sp.branchId || sp.branch;
        if (activeBranch !== 'all' && spBr !== activeBranch) return false;
        return true;
      });
      raw = visiblePayments.map((sp) => ({
        'Payment ID': sp.id,
        'Batch ID': sp.paymentBatchId || '—',
        'Employee ID': sp.employeeId,
        'Employee': sp.employeeName,
        'Branch': sp.branchName || sp.branch,
        'Pay Period': sp.payPeriod,
        'Net Payable (₹)': sp.netPayable,
        'Payment Method': sp.paymentMethod,
        'Employee Bank (Masked)': sp.paymentMethod === 'Cash' ? 'Cash Handover' : `${sp.bankName} · ${sp.maskedAccountNumber}`,
        'Company Bank': sp.companyBankName || '—',
        'UTR / Receipt / Cheque': sp.utrNumber || sp.receiptNumber || sp.chequeNumber || '—',
        'Payment Date': sp.cashPaymentDate || sp.paymentDate || sp.chequeDate || 'Pending',
        'Status': sp.paymentStatus,
        'Reconciliation': sp.reconciliationStatus || 'Unreconciled',
      }));
    } else if (selectedDomain === 'allowances') {
      const visibleAllowances = allowanceRules.filter((alw) => {
        if (alw.scope === 'employee') {
          if (!isEmployeeInScope(alw.employeeId || '', alw.employeeName || '')) return false;
          if (activeBranch !== 'all' && alw.branchId && alw.branchId !== activeBranch) return false;
        }
        return true;
      });
      raw = visibleAllowances.map((alw) => ({
        'Allowance ID': alw.id,
        'Scope': alw.scope === 'employee' ? 'Employee Specific' : 'Company CTC Rule',
        'Employee': alw.employeeName || 'All Eligible',
        'Branch': alw.branchName || (alw.scope === 'employee' ? alw.branchId || '—' : 'All Branches'),
        'Component / Type': alw.name,
        'Frequency': alw.frequency || 'Recurring',
        'Rule / Basis': alw.percentage,
        'Monthly Amount (₹)': alw.monthlyAmount || 0,
        'Effective From': alw.effectiveFrom || 'Standard',
        'Effective To': alw.effectiveTo || 'Ongoing',
        'Tax Status': alw.taxable,
        'Status': alw.status || 'Approved',
      }));
    } else if (selectedDomain === 'expenses') {
      const empBranchMap = new Map(employees.map((e) => [e.id, e.branchId || e.branch]));
      const visibleExp = employeeExpenses.filter((exp) => {
        if (!isEmployeeInScope(exp.employeeId, exp.emp)) return false;
        const br = exp.branchId || empBranchMap.get(exp.employeeId);
        if (activeBranch !== 'all' && br && br !== activeBranch) return false;
        return true;
      });
      raw = visibleExp.map((exp) => ({
        'Expense ID': exp.id,
        'Employee ID': exp.employeeId,
        'Employee': exp.emp,
        'Branch': exp.branchName || exp.branchId || '—',
        'Category': exp.category,
        'Bill Date': exp.billDate,
        'Amount (₹)': exp.amount,
        'Description': exp.desc,
        'Status': exp.status,
      }));
    } else if (selectedDomain === 'loans') {
      const empBranchMap = new Map(employees.map((e) => [e.id, e.branchId || e.branch]));
      const visibleLoans = employeeLoans.filter((ln) => {
        if (!isEmployeeInScope(ln.employeeId, ln.emp)) return false;
        const br = ln.branchId || empBranchMap.get(ln.employeeId);
        if (activeBranch !== 'all' && br && br !== activeBranch) return false;
        return true;
      });
      raw = visibleLoans.map((ln) => ({
        'Loan ID': ln.id,
        'Employee ID': ln.employeeId,
        'Employee': ln.emp,
        'Branch': ln.branchName || ln.branchId || '—',
        'Loan Type': ln.type,
        'Total Amount (₹)': ln.totalAmount,
        'Monthly EMI (₹)': ln.monthlyEmi,
        'Remaining Balance (₹)': ln.remaining,
        'EMI Months': ln.emiMonths,
        'Status': ln.status,
      }));
    } else if (selectedDomain === 'tour_expenses') {
      let tours: Array<Record<string, unknown>> = [];
      try {
        const stored = localStorage.getItem('zkc_hrms_tours_v1');
        if (stored) tours = JSON.parse(stored);
      } catch {
        tours = [];
      }
      const empBranchMap = new Map(employees.map((e) => [e.id, e.branchId || e.branch]));
      raw = tours
        .filter((t) => {
          const empId = String(t.empId || '');
          const empName = String(t.empName || '');
          if (!isEmployeeInScope(empId, empName)) return false;
          const br = (t.branchId as string) || empBranchMap.get(empId);
          if (activeBranch !== 'all' && br && br !== activeBranch) return false;
          return true;
        })
        .map((t) => ({
          'Claim ID': t.id,
          'Employee ID': t.empId,
          'Employee': t.empName,
          'Origin': t.origin,
          'Destination': t.destination,
          'Dates': t.dates,
          'Mode': t.mode,
          'Amount (₹)': t.amount,
          'Purpose': t.purpose,
          'Status': t.status,
        }));
    } else if (selectedDomain === 'full_and_final') {
      let ffItems: Array<Record<string, unknown>> = [];
      try {
        const stored = localStorage.getItem('zkc_hrms_ff_settlements_v1');
        if (stored) ffItems = JSON.parse(stored);
      } catch {
        ffItems = [];
      }
      const empBranchMap = new Map(employees.map((e) => [e.id, e.branchId || e.branch]));
      raw = ffItems
        .filter((f) => {
          const empId = String(f.empId || '');
          const empName = String(f.empName || '');
          if (!isEmployeeInScope(empId, empName)) return false;
          const br = empBranchMap.get(empId);
          if (activeBranch !== 'all' && br && br !== activeBranch) return false;
          return true;
        })
        .map((f) => ({
          'Settlement ID': f.id,
          'Employee ID': f.empId,
          'Employee': f.empName,
          'Department': f.dept,
          'Last Working Day': f.lwd,
          'Basic Pay (₹)': f.basicPay,
          'Leave Encashment (₹)': f.leaveEncashment,
          'Gratuity (₹)': f.gratuity,
          'Notice Recovery (₹)': f.noticeRecovery,
          'Loan Balance (₹)': f.loanBalance,
          'Net Payable (₹)': f.netPayable,
          'Status': f.status,
        }));
    } else if (selectedDomain === 'electrical_tools') {
      const visibleTools = restrictToScopedEmployees
        ? electricalTools.filter((t) => !t.assignedTo || isEmployeeInScope(t.assignedEmployeeId, t.assignedTo))
        : electricalTools;
      raw = visibleTools.map((t) => ({
        'Asset Code': t.assetCode,
        'Tool Name': t.name,
        'Brand': t.brand,
        'Category': t.category,
        'Condition': t.condition,
        'Status': t.status,
        'Assigned To': t.assignedTo || 'In Lab Store',
        'NABL Expiry': t.calibrationExpiry || 'N/A',
        'Purchase Price (₹)': t.purchasePrice,
      }));
    } else if (selectedDomain === 'site_visits') {
      const visibleVisits = restrictToScopedEmployees
        ? siteVisits.filter((s) => isEmployeeInScope(s.employeeId, s.employeeName))
        : siteVisits;
      raw = visibleVisits.map((s) => ({
        'Visit ID': s.id,
        'Engineer': s.employeeName,
        'Client': s.clientName,
        'Date': s.visitDate,
        'Distance (KM)': s.distanceKm,
        'Rate/KM': `₹${s.ratePerKm}`,
        'Reimbursement (₹)': s.reimbursementAmount,
        'Status': s.status,
      }));
    } else if (selectedDomain === 'staff_movement') {
      const visibleMoves = restrictToScopedEmployees
        ? staffMovements.filter((m) => isEmployeeInScope(m.employeeId, m.employeeName))
        : staffMovements;
      raw = visibleMoves.map((m) => ({
        'Pass No': m.passNumber,
        'Employee': m.employeeName,
        'Type': m.movementType,
        'Departure': m.departureTime,
        'Expected Return': m.expectedReturnTime,
        'Destination': m.destination,
        'Status': m.status,
        'Vehicle': m.vehicleNumber || 'Personal',
      }));
    } else if (selectedDomain === 'hr_documents') {
      const visibleDocs = restrictToScopedEmployees
        ? hrDocuments.filter((d) => isEmployeeInScope(d.employeeId, d.employeeName))
        : hrDocuments;
      raw = visibleDocs.map((d) => ({
        'Doc ID': d.id,
        'Employee': d.employeeName,
        'Type': d.documentTypeName,
        'File Name': d.documentName,
        'Uploaded Date': d.uploadDate,
        'Verified': d.verified ? 'YES' : 'NO',
        'Verified By': d.verifiedBy || 'Pending',
      }));
    } else if (selectedDomain === 'tasks') {
      const visibleTasks = restrictToScopedEmployees
        ? tasks.filter((t) => isEmployeeInScope(t.assigneeId, t.assigneeName))
        : tasks;
      raw = visibleTasks.map((t) => ({
        'Task ID': t.id,
        'Title': t.title,
        'Project': t.project,
        'Assignee': t.assigneeName,
        'Priority': t.priority,
        'Status': t.status,
        'Due Date': t.dueDate,
        'Logged Hours': t.loggedHours,
      }));
    } else if (selectedDomain === 'assets') {
      const visibleAssets = restrictToScopedEmployees
        ? assets.filter((a) => !a.assignedTo || isEmployeeInScope(a.assignedEmployeeId, a.assignedTo))
        : assets;
      raw = visibleAssets.map((a) => ({
        'Asset Tag': a.assetTag,
        'Name': a.name,
        'Category': a.category,
        'Model No': a.modelNo,
        'Serial No': a.serialNo,
        'Assigned To': a.assignedTo || 'Unallocated',
        'Status': a.status,
      }));
    }

    // Filter by search query if applicable
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      raw = raw.filter((row) =>
        Object.values(row).some((val) => String(val).toLowerCase().includes(q))
      );
    }

    return raw;
  }, [
    activeDomainMeta,
    can,
    canSeeCompensation,
    restrictToScopedEmployees,
    isEmployeeInScope,
    selectedDomain,
    employees,
    attendance,
    leaveRequests,
    payroll,
    salaryPayments,
    allowanceRules,
    employeeExpenses,
    employeeLoans,
    activeBranch,
    electricalTools,
    siteVisits,
    staffMovements,
    hrDocuments,
    tasks,
    assets,
    searchQuery,
  ]);

  const columns = previewData.length > 0 ? Object.keys(previewData[0]) : [];

  // Export to CSV
  const handleExportCSV = () => {
    if (!canExportDomain) {
      showToast('error', 'You do not have export permission for this domain.', 'Access Denied');
      return;
    }
    if (previewData.length === 0) {
      showToast('warning', 'No records match the current export criteria.', 'Empty Export');
      return;
    }

    const headers = columns.join(',');
    const rows = previewData.map((row) =>
      columns.map((col) => {
        const val = String(row[col] ?? '');
        return `"${val.replace(/"/g, '""')}"`;
      }).join(',')
    );

    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ZKC_${selectedDomain.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('success', `Exported ${previewData.length} records as CSV file.`, 'CSV Downloaded');
  };

  // Export to Excel XML
  const handleExportExcel = () => {
    if (!canExportDomain) {
      showToast('error', 'You do not have export permission for this domain.', 'Access Denied');
      return;
    }
    if (previewData.length === 0) {
      showToast('warning', 'No records match the current export criteria.', 'Empty Export');
      return;
    }

    const headerHtml = `<tr>${columns.map((col) => `<th style="background:#0f172a;color:#ffffff;font-weight:bold;padding:8px;border:1px solid #ccc;">${col}</th>`).join('')}</tr>`;
    const rowsHtml = previewData
      .map(
        (row) =>
          `<tr>${columns.map((col) => `<td style="padding:6px;border:1px solid #ddd;">${row[col] ?? ''}</td>`).join('')}</tr>`
      )
      .join('');

    const logoUrl = `${window.location.origin}${ZKC_LOGO_SRC}`;
    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${selectedDomain}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        </head>
        <body>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
            <img src="${logoUrl}" alt="ZKC INDIA Official Logo" height="44" style="object-fit:contain;" />
            <div>
              <h2 style="margin:0;">ZKC INDIA PRIVATE LIMITED — Corporate Master Report</h2>
              <p style="margin:4px 0 0 0;">ZKC INDIA HRMS · Domain: ${selectedDomain.toUpperCase()} | Generated: ${new Date().toLocaleString()} | Total Records: ${previewData.length}</p>
            </div>
          </div>
          <table border="1">${headerHtml}${rowsHtml}</table>
        </body>
      </html>
    `;

    const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ZKC_${selectedDomain.toUpperCase()}_REPORT_${new Date().toISOString().slice(0, 10)}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('success', `Generated Excel (.xls) spreadsheet with ${previewData.length} records.`, 'Excel Generated');
  };

  // Print Native Report
  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl h-[88vh] shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <ZkcLogo size="sm" surface="light" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                ZKC INDIA HRMS · Unified Data Export Manager
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cross-module data extraction, compliance audit logs &amp; formatted PDF/Excel reports
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Filters */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Select Enterprise Domain
            </label>
            <select
              value={selectedDomain}
              onChange={(e) => setSelectedDomain(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-none"
            >
              {domainOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Date Range (From — To)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Search & Filter Rows
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, ID, status..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-end gap-2">
            {canExportDomain && (
              <>
                <button
                  onClick={handleExportCSV}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  CSV
                </button>
                <button
                  onClick={handleExportExcel}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors shadow-xs"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Excel (.xls)
                </button>
              </>
            )}
            <button
              onClick={handlePrint}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
              title="Print corporate letterhead report"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Preview Header */}
        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Table className="w-3.5 h-3.5" />
            <span>
              Live Record Preview: <strong className="text-slate-800 dark:text-slate-200 font-mono">{previewData.length} records found</strong>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            Previewing top matches formatted with RFC-4180 compliance
          </span>
        </div>

        {/* Preview Table */}
        <div className="flex-1 overflow-auto p-4 bg-slate-50/50 dark:bg-slate-950/30">
          {previewData.length > 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                    {columns.map((col) => (
                      <th key={col} className="px-3 py-2.5 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                  {previewData.slice(0, 50).map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      {columns.map((col) => (
                        <td key={col} className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {String(row[col] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {previewData.length > 50 && (
                <div className="p-2.5 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800">
                  Showing first 50 rows in preview. Full dataset ({previewData.length} rows) will be exported.
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <Filter className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-2" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">No records found matching criteria</p>
              <p className="text-xs text-slate-400 mt-1">Adjust the date range or clear search filter</p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between text-xs text-slate-500">
          <div>
            <span>Format: <strong>RFC-4180 CSV / MS Excel XML / A4 Print</strong></span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-medium"
          >
            Close Manager
          </button>
        </div>
      </div>
    </div>
  );
};
