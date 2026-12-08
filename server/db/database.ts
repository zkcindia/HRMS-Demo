import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export interface CanonicalBranchRow {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  address: string;
  status: 'Active' | 'Inactive';
  is_headquarters: number;
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  employee_id: string;
  employee_code: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  branch_id: string;
  role_id: string;
  hrms_role: string;
  password_hash: string;
  is_active: number;
  role_reassignment_required?: number;
  former_role_id?: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

function resolveWritableDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.resolve(os.tmpdir(), 'zkc_hrms_data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export const DATA_DIR = resolveWritableDataDir();
const DB_PATH = path.resolve(DATA_DIR, 'zkc_hrms.sqlite');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
export const BACKUP_DIR = path.resolve(DATA_DIR, 'backups');

let dbInstance: DatabaseSync | null = null;

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordSync(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');

  initializeSchema(db);
  seedCanonicalBaseline(db);

  dbInstance = db;
  return dbInstance;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    -- 1. Canonical Branch Master
    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      city TEXT NOT NULL DEFAULT 'Bhubaneswar',
      state TEXT NOT NULL DEFAULT 'Odisha',
      address TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      is_headquarters INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. Organization Master (Departments & Designations)
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      head_employee_id TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS designations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL UNIQUE,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      grade TEXT NOT NULL DEFAULT 'L1',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 3. Centralized RBAC Roles & Permissions
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      hrms_role TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL UNIQUE,
      short_label TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'Standard',
      description TEXT NOT NULL DEFAULT '',
      data_scope TEXT NOT NULL DEFAULT 'self',
      is_system INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT PRIMARY KEY REFERENCES roles(id) ON DELETE CASCADE,
      permissions_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_history (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      old_role TEXT,
      new_role TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 4. Authentication Users (separated from HR Employee Master)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL UNIQUE,
      employee_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      branch_id TEXT NOT NULL DEFAULT 'LCJDV01' REFERENCES branches(id),
      role_id TEXT NOT NULL REFERENCES roles(id),
      hrms_role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      user_agent TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 5. Canonical Employee Master
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      employee_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      branch_id TEXT NOT NULL REFERENCES branches(id),
      branch_name TEXT NOT NULL,
      reporting_manager_id TEXT,
      reporting_manager_name TEXT NOT NULL DEFAULT '',
      joining_date TEXT NOT NULL,
      employment_type TEXT NOT NULL DEFAULT 'Provision',
      status TEXT NOT NULL DEFAULT 'Active',
      hrms_role TEXT NOT NULL DEFAULT 'employee',
      annual_ctc REAL NOT NULL DEFAULT 0,
      monthly_ctc REAL NOT NULL DEFAULT 0,
      pf_applicable INTEGER NOT NULL DEFAULT 0,
      esi_applicable INTEGER NOT NULL DEFAULT 0,
      bank_verified INTEGER NOT NULL DEFAULT 0,
      bank_name TEXT NOT NULL DEFAULT '',
      bank_account_number TEXT NOT NULL DEFAULT '',
      bank_ifsc TEXT NOT NULL DEFAULT '',
      pan_number TEXT NOT NULL DEFAULT '',
      aadhaar_number TEXT NOT NULL DEFAULT '',
      uan_number TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 6. Promotions, Demotions & Position History
    CREATE TABLE IF NOT EXISTS employee_position_history (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL CHECK (
        change_type IN (
          'Promotion', 'Demotion', 'Role Change', 'Designation Change',
          'Department Transfer', 'Branch Transfer', 'Reporting Manager Change', 'Temporary Assignment'
        )
      ),
      old_role TEXT,
      new_role TEXT,
      old_designation TEXT,
      new_designation TEXT,
      old_department TEXT,
      new_department TEXT,
      old_branch_id TEXT REFERENCES branches(id),
      new_branch_id TEXT REFERENCES branches(id),
      old_manager_name TEXT,
      new_manager_name TEXT,
      old_annual_ctc REAL,
      new_annual_ctc REAL,
      effective_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending Approval' CHECK (status IN ('Pending Approval', 'Approved', 'Applied', 'Rejected')),
      approved_by TEXT,
      approved_at TEXT,
      remarks TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 7. Attendance & Shifts
    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      branch_id TEXT REFERENCES branches(id),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      grace_minutes INTEGER NOT NULL DEFAULT 15,
      weekly_offs_json TEXT NOT NULL DEFAULT '["Sunday"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      holiday_date TEXT NOT NULL,
      branch_id TEXT REFERENCES branches(id),
      holiday_type TEXT NOT NULL DEFAULT 'Public',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shift_assignments (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      shift_id TEXT NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
      effective_date TEXT NOT NULL,
      assigned_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      shift_id TEXT REFERENCES shifts(id) ON DELETE SET NULL,
      work_date TEXT NOT NULL,
      punch_in TEXT,
      punch_out TEXT,
      status TEXT NOT NULL DEFAULT 'Present',
      working_hours REAL NOT NULL DEFAULT 0,
      overtime_hours REAL NOT NULL DEFAULT 0,
      late_minutes INTEGER NOT NULL DEFAULT 0,
      early_leaving_minutes INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT 'Office',
      location TEXT NOT NULL DEFAULT '',
      correction_reason TEXT,
      approved_by TEXT,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(employee_id, work_date)
    );

    -- 8. Leave Balances & Leave Requests
    CREATE TABLE IF NOT EXISTS leave_balances (
      employee_id TEXT PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
      casual_total REAL NOT NULL DEFAULT 12,
      casual_used REAL NOT NULL DEFAULT 0,
      sick_total REAL NOT NULL DEFAULT 10,
      sick_used REAL NOT NULL DEFAULT 0,
      earned_total REAL NOT NULL DEFAULT 18,
      earned_used REAL NOT NULL DEFAULT 0,
      comp_off_balance REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      leave_type TEXT NOT NULL,
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      days REAL NOT NULL,
      is_half_day INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
      balance_deducted INTEGER NOT NULL DEFAULT 0,
      reviewed_by TEXT,
      reviewed_at TEXT,
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 9. Gate Pass Workflow (Super Admin Only Approval)
    CREATE TABLE IF NOT EXISTS gate_passes (
      id TEXT PRIMARY KEY,
      pass_number TEXT NOT NULL UNIQUE,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      visit_type TEXT NOT NULL CHECK (visit_type IN ('Personal Visit', 'Customer Visit', 'Branch Visit')),
      destination TEXT NOT NULL,
      purpose TEXT NOT NULL,
      planned_out_time TEXT NOT NULL,
      expected_return_time TEXT NOT NULL,
      actual_out_time TEXT,
      actual_return_time TEXT,
      out_gps_lat REAL,
      out_gps_lng REAL,
      return_gps_lat REAL,
      return_gps_lng REAL,
      status TEXT NOT NULL DEFAULT 'Pending Super Admin Approval' CHECK (
        status IN (
          'Draft',
          'Pending Super Admin Approval',
          'Approved',
          'Rejected',
          'Out / Active',
          'Pending Super Admin Verification',
          'Completed'
        )
      ),
      created_by TEXT NOT NULL,
      approved_by TEXT,
      approved_at TEXT,
      verified_by TEXT,
      verified_at TEXT,
      rejection_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 10. Payroll, Adjustments, Company Banks & Salary Payments
    CREATE TABLE IF NOT EXISTS company_bank_accounts (
      id TEXT PRIMARY KEY,
      account_name TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL UNIQUE,
      ifsc_code TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      account_type TEXT NOT NULL DEFAULT 'Current',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payroll_runs (
      id TEXT PRIMARY KEY,
      month_year TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'Prepared' CHECK (status IN ('Prepared', 'Reviewed', 'Approved', 'Locked', 'Ready to Pay', 'Paid')),
      employee_count INTEGER NOT NULL DEFAULT 0,
      total_gross REAL NOT NULL DEFAULT 0,
      total_deductions REAL NOT NULL DEFAULT 0,
      total_net REAL NOT NULL DEFAULT 0,
      prepared_by TEXT,
      approved_by TEXT,
      locked_by TEXT,
      locked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payroll_records (
      id TEXT PRIMARY KEY,
      payroll_run_id TEXT REFERENCES payroll_runs(id) ON DELETE SET NULL,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      month_year TEXT NOT NULL,
      gross_salary REAL NOT NULL DEFAULT 0,
      total_deductions REAL NOT NULL DEFAULT 0,
      net_salary REAL NOT NULL DEFAULT 0,
      pf_employee REAL NOT NULL DEFAULT 0,
      pf_employer REAL NOT NULL DEFAULT 0,
      esi_employee REAL NOT NULL DEFAULT 0,
      esi_employer REAL NOT NULL DEFAULT 0,
      pt REAL NOT NULL DEFAULT 0,
      tds REAL NOT NULL DEFAULT 0,
      loan_recovery REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Prepared',
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(employee_id, month_year)
    );

    CREATE TABLE IF NOT EXISTS salary_payments (
      id TEXT PRIMARY KEY,
      payroll_record_id TEXT NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_bank_account_id TEXT REFERENCES company_bank_accounts(id) ON DELETE SET NULL,
      month_year TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Bank Transfer', 'Cash', 'Cheque')),
      payment_status TEXT NOT NULL DEFAULT 'Ready to Pay' CHECK (
        payment_status IN ('Ready to Pay', 'Processing', 'Paid', 'Failed', 'Returned', 'Cancelled')
      ),
      payment_date TEXT,
      utr_number TEXT,
      transaction_id TEXT,
      receipt_ref TEXT,
      failure_reason TEXT,
      remarks TEXT NOT NULL DEFAULT '',
      confirmed_by TEXT,
      confirmed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 11. Assets, Asset History, Loans, Expenses, Travel, Exit & Documents
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      asset_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      serial_number TEXT NOT NULL UNIQUE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      assigned_employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL,
      condition TEXT NOT NULL DEFAULT 'Good',
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Allocated', 'Under Repair', 'Lost', 'Retired')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS asset_history (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      condition TEXT NOT NULL DEFAULT 'Good',
      remarks TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS travel_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      destination TEXT NOT NULL,
      purpose TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      advance_amount REAL NOT NULL DEFAULT 0,
      claimed_amount REAL NOT NULL DEFAULT 0,
      settled_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (
        status IN ('Pending', 'Approved', 'Rejected', 'Claim Submitted', 'Settled')
      ),
      reviewed_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id TEXT PRIMARY KEY,
      employee_id TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      document_type TEXT NOT NULL DEFAULT 'Other Document',
      original_name TEXT NOT NULL,
      stored_filename TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'Verified', 'Rejected')),
      uploaded_by TEXT NOT NULL,
      verified_by TEXT,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      principal_amount REAL NOT NULL,
      interest_rate REAL NOT NULL DEFAULT 0,
      installments INTEGER NOT NULL,
      monthly_emi REAL NOT NULL,
      remaining_balance REAL NOT NULL,
      start_date TEXT NOT NULL,
      applied_months_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Active', 'Closed', 'Rejected')),
      approved_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      expense_type TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      receipt_file_id TEXT REFERENCES uploaded_files(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Reimbursed')),
      reviewed_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exit_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      resignation_date TEXT NOT NULL,
      last_working_day TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      asset_clearance_status TEXT NOT NULL DEFAULT 'Pending',
      finance_clearance_status TEXT NOT NULL DEFAULT 'Pending',
      fnf_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Notice Period' CHECK (status IN ('Resigned', 'Notice Period', 'Clearance', 'Completed', 'Withdrawn')),
      completed_by TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 12. Notifications & Immutable Audit Logs
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_employee_id TEXT,
      recipient_role TEXT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      record_id TEXT NOT NULL DEFAULT '',
      old_value_json TEXT,
      new_value_json TEXT,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 13. Synchronized Enterprise Module Collections (Server-side SQL persistence replacing localStorage)
    CREATE TABLE IF NOT EXISTS hrms_collections (
      collection_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 14. Configurable Company Salary Structure Policy & Persistent Salary Revisions
    CREATE TABLE IF NOT EXISTS company_salary_policy (
      id TEXT PRIMARY KEY,
      basic_mode TEXT NOT NULL DEFAULT 'percentage_of_gross' CHECK (basic_mode IN ('percentage_of_gross', 'fixed')),
      basic_value REAL NOT NULL DEFAULT 50,
      hra_mode TEXT NOT NULL DEFAULT 'percentage_of_basic' CHECK (hra_mode IN ('percentage_of_basic', 'percentage_of_gross', 'fixed')),
      hra_value REAL NOT NULL DEFAULT 50,
      conveyance_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (conveyance_mode IN ('percentage_of_gross', 'fixed')),
      conveyance_value REAL NOT NULL DEFAULT 1600,
      medical_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (medical_mode IN ('percentage_of_gross', 'fixed')),
      medical_value REAL NOT NULL DEFAULT 1250,
      other_allowances_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (other_allowances_mode IN ('percentage_of_gross', 'fixed')),
      other_allowances_value REAL NOT NULL DEFAULT 0,
      special_allowance_mode TEXT NOT NULL DEFAULT 'balancing' CHECK (special_allowance_mode IN ('balancing', 'percentage_of_gross', 'fixed')),
      special_allowance_value REAL NOT NULL DEFAULT 0,
      effective_from TEXT NOT NULL DEFAULT '2026-04-01',
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS salary_revisions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      revision_type TEXT NOT NULL DEFAULT 'Salary Revision',
      effective_from TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Effective',
      previous_ctc REAL NOT NULL DEFAULT 0,
      new_ctc REAL NOT NULL DEFAULT 0,
      previous_monthly_gross REAL NOT NULL DEFAULT 0,
      new_monthly_gross REAL NOT NULL DEFAULT 0,
      previous_structure_json TEXT NOT NULL DEFAULT '{}',
      new_structure_json TEXT NOT NULL DEFAULT '{}',
      reason TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      approved_by TEXT,
      approval_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Useful relational indexes
    CREATE INDEX IF NOT EXISTS idx_employees_branch ON employees(branch_id);
    CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
    CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance_records(employee_id, work_date);
    CREATE INDEX IF NOT EXISTS idx_leave_emp_status ON leave_requests(employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_gate_pass_status ON gate_passes(status, branch_id);
    CREATE INDEX IF NOT EXISTS idx_payroll_month ON payroll_records(month_year, employee_id);
    CREATE INDEX IF NOT EXISTS idx_salary_rev_emp_eff ON salary_revisions(employee_id, effective_from);
    CREATE INDEX IF NOT EXISTS idx_audit_module_time ON audit_logs(module, created_at);
  `);

  // Safe migration: upgrade existing salary_payments CHECK constraint to include Returned & Cancelled
  const spMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'salary_payments'`)
    .get() as { sql?: string } | undefined;
  if (spMeta?.sql && !spMeta.sql.includes("'Returned'")) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      ALTER TABLE salary_payments RENAME TO salary_payments_old;
      CREATE TABLE salary_payments (
        id TEXT PRIMARY KEY,
        payroll_record_id TEXT NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
        employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        company_bank_account_id TEXT REFERENCES company_bank_accounts(id) ON DELETE SET NULL,
        month_year TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Bank Transfer', 'Cash', 'Cheque')),
        payment_status TEXT NOT NULL DEFAULT 'Ready to Pay' CHECK (
          payment_status IN ('Ready to Pay', 'Processing', 'Paid', 'Failed', 'Returned', 'Cancelled')
        ),
        payment_date TEXT,
        utr_number TEXT,
        transaction_id TEXT,
        receipt_ref TEXT,
        failure_reason TEXT,
        remarks TEXT NOT NULL DEFAULT '',
        confirmed_by TEXT,
        confirmed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO salary_payments SELECT * FROM salary_payments_old;
      DROP TABLE salary_payments_old;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

  // Attendance regularization & comp-off requests + deduplicated automation reminder log
  db.exec(`
    CREATE TABLE IF NOT EXISTS attendance_regularizations (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      date TEXT NOT NULL,
      request_type TEXT NOT NULL CHECK(request_type IN ('Missed Punch-In', 'Missed Punch-Out', 'Time Correction', 'Comp-Off Credit')),
      requested_punch_in TEXT,
      requested_punch_out TEXT,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
      reviewed_by TEXT,
      reviewed_at TEXT,
      review_remarks TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS automation_reminder_log (
      id TEXT PRIMARY KEY,
      dedupe_key TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      recipient_user_id TEXT,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Performance indexes for large enterprise datasets
    CREATE INDEX IF NOT EXISTS idx_employees_branch_status ON employees(branch_id, status);
    CREATE INDEX IF NOT EXISTS idx_employees_code ON employees(employee_code);
    CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance_records(employee_id, work_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_reg_emp_status ON attendance_regularizations(employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_leaves_emp_status ON leave_requests(employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_payroll_emp_month ON payroll_records(employee_id, month_year);
    CREATE INDEX IF NOT EXISTS idx_payroll_status ON payroll_records(status);
    CREATE INDEX IF NOT EXISTS idx_payments_payroll_status ON salary_payments(payroll_record_id, payment_status);
    CREATE INDEX IF NOT EXISTS idx_assets_emp_status ON assets(assigned_employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_asset_history_asset ON asset_history(asset_id);
    CREATE INDEX IF NOT EXISTS idx_gate_passes_emp_status ON gate_passes(employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_module_created ON audit_logs(module, created_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(recipient_employee_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id, revoked_at);
  `);

  // Idempotent column migrations for granular salary components on employees & payroll_records
  const ensureColumn = (table: string, column: string, definition: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  ensureColumn('employees', 'monthly_gross', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'basic_salary', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'hra', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'conveyance_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'medical_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'special_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'other_allowances', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('employees', 'salary_structure_configured', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('payroll_records', 'basic_salary', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'hra', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'conveyance_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'medical_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'special_allowance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'other_earnings', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('payroll_records', 'other_deductions', 'REAL NOT NULL DEFAULT 0');

  migrateToFiveCanonicalRoles(db);
}

/**
 * Idempotent, transactional RBAC migration:
 * 1. Renames finance_payroll / accounts_admin ("Finance / Payroll") -> finance_manager ("Finance Manager")
 *    while preserving existing accounts, employee IDs, payroll records, and audit logs.
 * 2. Retires training_manager from active roles without deleting user/employee/training history
 *    and without promoting retired-role users; flags them with role_reassignment_required = 1 and is_active = 0
 *    until an authorized Super Administrator explicitly selects one of the 5 active roles.
 * 3. Ensures HR Manager manages Training & Development / LMS in persisted permissions.
 */
function migrateToFiveCanonicalRoles(db: DatabaseSync): void {
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('role_reassignment_required')) {
    db.exec('ALTER TABLE users ADD COLUMN role_reassignment_required INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('former_role_id')) {
    db.exec('ALTER TABLE users ADD COLUMN former_role_id TEXT');
  }

  const hasLegacyFinance = Boolean(
    db.prepare(`SELECT id FROM roles WHERE id = 'finance_payroll'`).get() ||
      db.prepare(`SELECT id FROM users WHERE role_id = 'finance_payroll' OR hrms_role = 'accounts_admin'`).get()
  );
  const hasLegacyTraining = Boolean(
    db.prepare(`SELECT id FROM roles WHERE id = 'training_manager'`).get() ||
      db.prepare(`SELECT id FROM users WHERE role_id = 'training_manager' OR hrms_role = 'training_manager'`).get()
  );

  if (!hasLegacyFinance && !hasLegacyTraining) {
    // Still ensure HR Manager & Finance Manager labels/descriptions stay canonical
    db.prepare(`
      UPDATE roles
      SET label = 'Finance Manager',
          short_label = 'Finance Manager',
          hrms_role = 'finance_manager',
          description = 'Payroll cycles, salary payments, allowances, expenses, loans, travel claims, F&F settlements & finance reports.',
          updated_at = datetime('now')
      WHERE id = 'finance_manager'
    `).run();
    db.prepare(`
      UPDATE roles
      SET description = 'HR lifecycle, recruitment, onboarding, attendance, leave, training & development, performance & HR reports.',
          updated_at = datetime('now')
      WHERE id = 'hr_manager'
    `).run();
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Ensure canonical 'finance_manager' role row exists
    db.prepare(`
      INSERT OR REPLACE INTO roles (id, hrms_role, label, short_label, tier, description, data_scope, is_system, updated_at)
      VALUES (
        'finance_manager',
        'finance_manager',
        'Finance Manager',
        'Finance Manager',
        'Finance · Payroll',
        'Payroll cycles, salary payments, allowances, expenses, loans, travel claims, F&F settlements & finance reports.',
        'limited',
        1,
        datetime('now')
      )
    `).run();

    // Update HR Manager description to reflect Training & Development ownership
    db.prepare(`
      UPDATE roles
      SET description = 'HR lifecycle, recruitment, onboarding, attendance, leave, training & development, performance & HR reports.',
          updated_at = datetime('now')
      WHERE id = 'hr_manager'
    `).run();

    // 2. Migrate Finance / Payroll users, employees, role_permissions & notifications -> Finance Manager
    const financeUsers = db
      .prepare(`SELECT id, employee_id, name FROM users WHERE role_id = 'finance_payroll' OR hrms_role = 'accounts_admin'`)
      .all() as Array<{ id: string; employee_id: string; name: string }>;

    db.prepare(`
      UPDATE users
      SET role_id = 'finance_manager',
          hrms_role = 'finance_manager',
          designation = CASE WHEN designation = 'Finance & Statutory Payroll Lead' THEN 'Finance Manager' ELSE designation END,
          updated_at = datetime('now')
      WHERE role_id = 'finance_payroll' OR hrms_role = 'accounts_admin'
    `).run();

    db.prepare(`
      UPDATE employees
      SET hrms_role = 'finance_manager', updated_at = datetime('now')
      WHERE hrms_role = 'accounts_admin'
    `).run();

    const legacyFinPerm = db
      .prepare(`SELECT permissions_json, updated_by FROM role_permissions WHERE role_id = 'finance_payroll'`)
      .get() as { permissions_json: string; updated_by: string | null } | undefined;
    if (legacyFinPerm) {
      db.prepare(`
        INSERT OR IGNORE INTO role_permissions (role_id, permissions_json, updated_by, updated_at)
        VALUES ('finance_manager', ?, ?, datetime('now'))
      `).run(legacyFinPerm.permissions_json, legacyFinPerm.updated_by || 'System Migration');
    }
    db.prepare(`DELETE FROM role_permissions WHERE role_id = 'finance_payroll'`).run();
    db.prepare(`UPDATE notifications SET recipient_role = 'finance_manager' WHERE recipient_role = 'finance_payroll'`).run();

    for (const fu of financeUsers) {
      db.prepare(`
        INSERT INTO role_history (id, employee_id, old_role, new_role, effective_date, changed_by, reason)
        VALUES (?, ?, 'Finance / Payroll', 'Finance Manager', date('now'), 'System Migration', 'Canonical role rename from Finance / Payroll to Finance Manager')
      `).run(`RH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, fu.employee_id);
    }

    // 3. Identify & safely hold existing Training Manager accounts for authorized Super Administrator reassignment
    //    (Never delete account/employee/training history, and never promote to Super Admin or elevated role)
    const retiredTrainingUsers = db
      .prepare(`SELECT id, employee_id, name, email FROM users WHERE role_id = 'training_manager' OR hrms_role = 'training_manager'`)
      .all() as Array<{ id: string; employee_id: string; name: string; email: string }>;

    for (const tu of retiredTrainingUsers) {
      db.prepare(`
        UPDATE users
        SET role_id = 'employee',
            hrms_role = 'employee',
            is_active = 0,
            role_reassignment_required = 1,
            former_role_id = 'training_manager',
            updated_at = datetime('now')
        WHERE id = ?
      `).run(tu.id);

      // Revoke active refresh tokens so retired role session cannot continue before admin reassignment
      db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`).run(tu.id);

      db.prepare(`
        INSERT INTO role_history (id, employee_id, old_role, new_role, effective_date, changed_by, reason)
        VALUES (?, ?, 'Training Manager', 'Pending Authorized Reassignment', date('now'), 'System Migration', 'Training Manager role retired; awaiting authorized Super Administrator role reassignment')
      `).run(`RH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, tu.employee_id);
    }

    db.prepare(`
      UPDATE employees
      SET hrms_role = 'employee', updated_at = datetime('now')
      WHERE hrms_role = 'training_manager'
    `).run();

    db.prepare(`UPDATE notifications SET recipient_role = 'hr_manager' WHERE recipient_role = 'training_manager'`).run();
    db.prepare(`DELETE FROM role_permissions WHERE role_id = 'training_manager'`).run();
    db.prepare(`DELETE FROM roles WHERE id IN ('training_manager', 'finance_payroll')`).run();

    // 4. Migrate persisted hrms_collections.rolePermissions JSON if present
    const storedCol = db
      .prepare(`SELECT payload_json FROM hrms_collections WHERE collection_key = 'rolePermissions'`)
      .get() as { payload_json: string } | undefined;
    if (storedCol?.payload_json) {
      try {
        const parsed = JSON.parse(storedCol.payload_json) as Record<string, Record<string, unknown>>;
        if (parsed && typeof parsed === 'object') {
          if (parsed.finance_payroll && !parsed.finance_manager) {
            parsed.finance_manager = {
              ...parsed.finance_payroll,
              roleId: 'finance_manager',
              label: 'Finance Manager',
              shortLabel: 'Finance Manager',
            };
          }
          delete parsed.finance_payroll;
          delete parsed.training_manager;
          if (parsed.hr_manager && typeof parsed.hr_manager.modules === 'object' && parsed.hr_manager.modules) {
            const hrMods = parsed.hr_manager.modules as Record<string, Record<string, boolean>>;
            hrMods.training_development = { view: true, create: true, edit: true, delete: true, approve: false, reject: false, export: false, manage: true };
            hrMods.lms = { view: true, create: true, edit: true, delete: true, approve: false, reject: false, export: false, manage: true };
          }
          db.prepare(`
            UPDATE hrms_collections
            SET payload_json = ?, updated_by = 'System Migration', updated_at = datetime('now')
            WHERE collection_key = 'rolePermissions'
          `).run(JSON.stringify(parsed));
        }
      } catch {
        // Ignore malformed legacy collection payload
      }
    }

    // 5. Migrate employees collection JSON if present (accounts_admin -> finance_manager)
    const storedEmps = db
      .prepare(`SELECT payload_json FROM hrms_collections WHERE collection_key = 'employees'`)
      .get() as { payload_json: string } | undefined;
    if (storedEmps?.payload_json) {
      try {
        const parsedEmps = JSON.parse(storedEmps.payload_json) as Array<Record<string, unknown>>;
        if (Array.isArray(parsedEmps)) {
          let dirty = false;
          for (const e of parsedEmps) {
            if (e.hrmsRole === 'accounts_admin') {
              e.hrmsRole = 'finance_manager';
              dirty = true;
            } else if (e.hrmsRole === 'training_manager') {
              e.hrmsRole = 'employee';
              dirty = true;
            }
          }
          if (dirty) {
            db.prepare(`
              UPDATE hrms_collections
              SET payload_json = ?, updated_by = 'System Migration', updated_at = datetime('now')
              WHERE collection_key = 'employees'
            `).run(JSON.stringify(parsedEmps));
          }
        }
      } catch {
        // Ignore malformed legacy payload
      }
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function seedCanonicalBaseline(db: DatabaseSync): void {
  // 1. Seed the exact 3 canonical active Odisha branches
  const insertBranch = db.prepare(`
    INSERT OR IGNORE INTO branches (id, code, name, city, state, address, status, is_headquarters)
    VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)
  `);
  insertBranch.run(
    'LCJDV01',
    'LCJDV01',
    'Lightcircle Jaidev Vihar',
    'Bhubaneswar',
    'Odisha',
    'Plot 42, Jayadev Vihar Square, Bhubaneswar, Odisha 751013',
    1
  );
  insertBranch.run(
    'BBSR01',
    'BBSR01',
    'Lightcircle Bapuji Nagar',
    'Bhubaneswar',
    'Odisha',
    'Bapuji Nagar Main Road, Bhubaneswar, Odisha 751009',
    0
  );
  insertBranch.run(
    'ZHBN01',
    'ZHBN01',
    'Zumia Homes Bapuji Nagar',
    'Bhubaneswar',
    'Odisha',
    'Zumia Homes Arcade, Bapuji Nagar, Bhubaneswar, Odisha 751009',
    0
  );

  // 2. Seed canonical 5 active RBAC roles
  const insertRole = db.prepare(`
    INSERT OR IGNORE INTO roles (id, hrms_role, label, short_label, tier, description, data_scope, is_system)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const rolesSeed: Array<[string, string, string, string, string, string, string]> = [
    ['super_admin', 'super_admin', 'Super Administrator', 'Super Admin', 'Tier 0 · Root', 'Full access across all modules, branches, payroll, RBAC, and system settings.', 'all'],
    ['hr_manager', 'hr_admin', 'HR Manager', 'HR Manager', 'Tier 3 · HR Control', 'HR lifecycle, recruitment, onboarding, attendance, leave, training & development, performance & HR reports.', 'hr_company'],
    ['manager', 'project_manager', 'Manager', 'Manager', 'Tier 2 · Team Lead', 'Authorized branch operations, team attendance, leave review, performance & branch reports.', 'team'],
    ['finance_manager', 'finance_manager', 'Finance Manager', 'Finance Manager', 'Finance · Payroll', 'Payroll cycles, salary payments, allowances, expenses, loans, travel claims, F&F settlements & finance reports.', 'limited'],
    ['employee', 'employee', 'Employee', 'Employee', 'Tier 1 · Self-Service', 'Personal attendance, leave requests, payslips, documents, assigned training & helpdesk.', 'self'],
  ];
  for (const r of rolesSeed) {
    insertRole.run(...r);
  }

  // 3. Seed canonical company bank account
  db.prepare(`
    INSERT OR IGNORE INTO company_bank_accounts (id, account_name, bank_name, account_number, ifsc_code, branch_name, account_type, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    'CBA-001',
    'ZKC INDIA PRIVATE LIMITED — SALARY DISBURSEMENT A/C',
    'HDFC Bank',
    '50200078912345',
    'HDFC0001228',
    'Jayadev Vihar, Bhubaneswar',
    'Current'
  );

  // 4. Seed canonical departments & default shift
  const insertDept = db.prepare(`INSERT OR IGNORE INTO departments (id, name, code) VALUES (?, ?, ?)`);
  const depts: Array<[string, string, string]> = [
    ['DEPT-EXEC', 'Executive Management', 'EXEC'],
    ['DEPT-HR', 'Human Resources', 'HR'],
    ['DEPT-LD', 'Learning & Development', 'LND'],
    ['DEPT-ENG', 'Substation Engineering', 'ENG'],
    ['DEPT-FIN', 'Finance & Accounts', 'FIN'],
    ['DEPT-LAB', 'Electrical Engineering & Lab', 'LAB'],
    ['DEPT-OPS', 'Field Testing & Operations', 'OPS'],
  ];
  for (const d of depts) insertDept.run(...d);

  db.prepare(`
    INSERT OR IGNORE INTO shifts (id, name, branch_id, start_time, end_time, grace_minutes, weekly_offs_json)
    VALUES ('SHF-GEN', 'General Day Shift (09:30 - 18:30)', 'LCJDV01', '09:30', '18:30', 15, '["Sunday"]')
  `).run();

  // 5. Seed canonical users (salted scrypt hashes) + corresponding canonical employees
  const demoUsers: Array<{
    userId: string;
    empId: string;
    empCode: string;
    name: string;
    email: string;
    password: string;
    phone: string;
    department: string;
    designation: string;
    branchId: string;
    branchName: string;
    roleId: string;
    hrmsRole: string;
    annualCtc: number;
    bankVerified: number;
  }> = [
    {
      userId: 'USR-1001',
      empId: 'EMP-1001',
      empCode: 'ZKC-1001',
      name: 'Rajesh Sharma',
      email: 'admin@zkcindia.com',
      password: process.env.SEED_SUPER_ADMIN_PASSWORD || 'Admin@123',
      phone: '9845011001',
      department: 'Executive Management',
      designation: 'Chief Executive & Managing Director',
      branchId: 'LCJDV01',
      branchName: 'Lightcircle Jaidev Vihar',
      roleId: 'super_admin',
      hrmsRole: 'super_admin',
      annualCtc: 3600000,
      bankVerified: 1,
    },
    {
      userId: 'USR-1002',
      empId: 'EMP-1002',
      empCode: 'ZKC-1002',
      name: 'Priya Narayanan',
      email: 'hr@zkcindia.com',
      password: process.env.SEED_HR_PASSWORD || 'HR@123',
      phone: '9845011002',
      department: 'Human Resources',
      designation: 'Head of Human Resources',
      branchId: 'LCJDV01',
      branchName: 'Lightcircle Jaidev Vihar',
      roleId: 'hr_manager',
      hrmsRole: 'hr_admin',
      annualCtc: 1800000,
      bankVerified: 1,
    },
    {
      userId: 'USR-1005',
      empId: 'EMP-1005',
      empCode: 'ZKC-1005',
      name: 'Vikramaditya Verma',
      email: 'manager@zkcindia.com',
      password: process.env.SEED_MANAGER_PASSWORD || 'Manager@123',
      phone: '9845011005',
      department: 'Substation Engineering',
      designation: 'Senior Project Manager',
      branchId: 'BBSR01',
      branchName: 'Lightcircle Bapuji Nagar',
      roleId: 'manager',
      hrmsRole: 'project_manager',
      annualCtc: 1680000,
      bankVerified: 1,
    },
    {
      userId: 'USR-1006',
      empId: 'EMP-1006',
      empCode: 'ZKC-1006',
      name: 'Sneha Kulkarni',
      email: 'finance@zkcindia.com',
      password: process.env.SEED_FINANCE_PASSWORD || 'Finance@123',
      phone: '9845011006',
      department: 'Finance & Accounts',
      designation: 'Finance Manager',
      branchId: 'LCJDV01',
      branchName: 'Lightcircle Jaidev Vihar',
      roleId: 'finance_manager',
      hrmsRole: 'finance_manager',
      annualCtc: 1560000,
      bankVerified: 1,
    },
    {
      userId: 'USR-1008',
      empId: 'EMP-TEST-001',
      empCode: 'EMP-TEST-001',
      name: 'Rahul Sharma',
      email: 'employee@zkcindia.com',
      password: process.env.SEED_EMPLOYEE_PASSWORD || 'Employee@123',
      phone: '9845011008',
      department: 'Electrical Engineering & Lab',
      designation: 'Electrical Testing Engineer',
      branchId: 'BBSR01',
      branchName: 'Lightcircle Bapuji Nagar',
      roleId: 'employee',
      hrmsRole: 'employee',
      annualCtc: 720000,
      bankVerified: 1,
    },
  ];

  const checkUser = db.prepare('SELECT id FROM users WHERE email = ?');
  const insertUser = db.prepare(`
    INSERT INTO users (
      id, employee_id, employee_code, name, email, phone,
      department, designation, branch_id, role_id, hrms_role, password_hash, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  // Seed default configurable company salary structure policy (singleton)
  db.prepare(`
    INSERT OR IGNORE INTO company_salary_policy (
      id, basic_mode, basic_value, hra_mode, hra_value,
      conveyance_mode, conveyance_value, medical_mode, medical_value,
      other_allowances_mode, other_allowances_value,
      special_allowance_mode, special_allowance_value, effective_from, updated_by
    ) VALUES (
      'DEFAULT', 'percentage_of_gross', 50, 'percentage_of_basic', 50,
      'fixed', 1600, 'fixed', 1250,
      'fixed', 0,
      'balancing', 0, '2026-04-01', 'System Seed'
    )
  `).run();

  const defaultPolicy = loadCompanySalaryPolicy(db);

  const insertEmp = db.prepare(`
    INSERT OR IGNORE INTO employees (
      id, employee_code, full_name, email, phone, department, designation,
      branch_id, branch_name, reporting_manager_name, joining_date, employment_type,
      status, hrms_role, annual_ctc, monthly_ctc, monthly_gross,
      basic_salary, hra, conveyance_allowance, medical_allowance, special_allowance, other_allowances,
      salary_structure_configured, pf_applicable, esi_applicable, bank_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2024-04-01', 'Full-Time', 'Active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?)
  `);

  const insertBalance = db.prepare(`
    INSERT OR IGNORE INTO leave_balances (employee_id, casual_total, casual_used, sick_total, sick_used, earned_total, earned_used)
    VALUES (?, 12, 0, 10, 0, 18, 0)
  `);

  for (const u of demoUsers) {
    const existing = checkUser.get(u.email);
    if (!existing) {
      insertUser.run(
        u.userId,
        u.empId,
        u.empCode,
        u.name,
        u.email,
        u.phone,
        u.department,
        u.designation,
        u.branchId,
        u.roleId,
        u.hrmsRole,
        hashPasswordSync(u.password)
      );
    }
    const monthlyGross = Math.round(u.annualCtc / 12);
    const breakdown = computeSalaryStructureFromPolicy(monthlyGross, defaultPolicy);
    insertEmp.run(
      u.empId,
      u.empCode,
      u.name,
      u.email,
      u.phone,
      u.department,
      u.designation,
      u.branchId,
      u.branchName,
      u.empId === 'EMP-1001' ? 'Board of Directors' : 'Rajesh Sharma',
      u.hrmsRole,
      u.annualCtc,
      monthlyGross,
      breakdown.grossSalary,
      breakdown.basicSalary,
      breakdown.hra,
      breakdown.conveyanceAllowance,
      breakdown.medicalAllowance,
      breakdown.specialAllowance,
      breakdown.otherComponents,
      u.bankVerified
    );
    insertBalance.run(u.empId);
  }

  // Safe non-destructive sync of SQL employee salary component columns from already-configured hrms_collections
  // (NEVER modifies approved/locked payroll_records and NEVER invents components for misallocated employees)
  try {
    const empColRow = db
      .prepare("SELECT payload_json FROM hrms_collections WHERE collection_key = 'employees'")
      .get() as { payload_json?: string } | undefined;
    const collectionEmpMap = new Map<string, Record<string, unknown>>();
    if (empColRow?.payload_json) {
      const parsed = JSON.parse(empColRow.payload_json);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && typeof item.id === 'string') {
            collectionEmpMap.set(item.id, item as Record<string, unknown>);
          }
        }
      }
    }

    const unpopulatedRows = db
      .prepare(
        `SELECT id, annual_ctc, monthly_ctc, basic_salary, salary_structure_configured, payload_json
         FROM employees
         WHERE basic_salary = 0 AND salary_structure_configured = 0`
      )
      .all() as Array<{
        id: string;
        annual_ctc: number;
        monthly_ctc: number;
        basic_salary: number;
        salary_structure_configured: number;
        payload_json: string;
      }>;

    const updateEmpStruct = db.prepare(`
      UPDATE employees
      SET monthly_gross = ?, basic_salary = ?, hra = ?, conveyance_allowance = ?,
          medical_allowance = ?, special_allowance = ?, other_allowances = ?,
          salary_structure_configured = ?, payload_json = ?, updated_at = datetime('now')
      WHERE id = ?
    `);

    const demoIds = new Set(demoUsers.map((u) => u.empId));
    for (const row of unpopulatedRows) {
      const colEmp = collectionEmpMap.get(row.id);
      const colBasic = Number(colEmp?.basicSalary || 0);
      const colHra = Number(colEmp?.hra || 0);
      const colConv = Number(colEmp?.conveyanceAllowance || 0);
      const colMed = Number(colEmp?.medicalAllowance || 0);
      const colSpec = Number(colEmp?.specialAllowance || 0);
      const colOther = Number(colEmp?.otherAllowances || 0);

      if (colBasic > 0) {
        const gross = colBasic + colHra + colConv + colMed + colSpec + colOther;
        let payload: Record<string, unknown> = {};
        try {
          payload = row.payload_json ? JSON.parse(row.payload_json) : {};
        } catch {
          payload = {};
        }
        payload = {
          ...payload,
          basicSalary: colBasic,
          hra: colHra,
          conveyanceAllowance: colConv,
          medicalAllowance: colMed,
          specialAllowance: colSpec,
          otherAllowances: colOther,
          grossSalary: gross,
          salaryStructureConfigured: true,
        };
        updateEmpStruct.run(
          gross,
          colBasic,
          colHra,
          colConv,
          colMed,
          colSpec,
          colOther,
          1,
          JSON.stringify(payload),
          row.id
        );
      } else if (demoIds.has(row.id) && row.annual_ctc > 0) {
        const monthlyGross = Math.round(row.annual_ctc / 12);
        const bd = computeSalaryStructureFromPolicy(monthlyGross, defaultPolicy);
        let payload: Record<string, unknown> = {};
        try {
          payload = row.payload_json ? JSON.parse(row.payload_json) : {};
        } catch {
          payload = {};
        }
        payload = {
          ...payload,
          basicSalary: bd.basicSalary,
          hra: bd.hra,
          conveyanceAllowance: bd.conveyanceAllowance,
          medicalAllowance: bd.medicalAllowance,
          specialAllowance: bd.specialAllowance,
          otherAllowances: bd.otherComponents,
          grossSalary: bd.grossSalary,
          salaryStructureConfigured: true,
        };
        updateEmpStruct.run(
          bd.grossSalary,
          bd.basicSalary,
          bd.hra,
          bd.conveyanceAllowance,
          bd.medicalAllowance,
          bd.specialAllowance,
          bd.otherComponents,
          1,
          JSON.stringify(payload),
          row.id
        );
      }
    }
  } catch {
    // Non-fatal: leave unconfigured rows flagged for HR review
  }
}

export interface BackendCompanySalaryPolicy {
  id: string;
  basicMode: 'percentage_of_gross' | 'fixed';
  basicValue: number;
  hraMode: 'percentage_of_basic' | 'percentage_of_gross' | 'fixed';
  hraValue: number;
  conveyanceMode: 'percentage_of_gross' | 'fixed';
  conveyanceValue: number;
  medicalMode: 'percentage_of_gross' | 'fixed';
  medicalValue: number;
  otherAllowancesMode: 'percentage_of_gross' | 'fixed';
  otherAllowancesValue: number;
  specialAllowanceMode: 'balancing' | 'percentage_of_gross' | 'fixed';
  specialAllowanceValue: number;
  effectiveFrom: string;
  updatedBy?: string;
  updatedAt?: string;
}

export function loadCompanySalaryPolicy(db: DatabaseSync): BackendCompanySalaryPolicy {
  const row = db
    .prepare("SELECT * FROM company_salary_policy WHERE id = 'DEFAULT'")
    .get() as Record<string, unknown> | undefined;
  if (!row) {
    return {
      id: 'DEFAULT',
      basicMode: 'percentage_of_gross',
      basicValue: 50,
      hraMode: 'percentage_of_basic',
      hraValue: 50,
      conveyanceMode: 'fixed',
      conveyanceValue: 1600,
      medicalMode: 'fixed',
      medicalValue: 1250,
      otherAllowancesMode: 'fixed',
      otherAllowancesValue: 0,
      specialAllowanceMode: 'balancing',
      specialAllowanceValue: 0,
      effectiveFrom: '2026-04-01',
    };
  }
  return {
    id: String(row.id || 'DEFAULT'),
    basicMode: row.basic_mode === 'fixed' ? 'fixed' : 'percentage_of_gross',
    basicValue: Number(row.basic_value ?? 50),
    hraMode:
      row.hra_mode === 'fixed'
        ? 'fixed'
        : row.hra_mode === 'percentage_of_gross'
        ? 'percentage_of_gross'
        : 'percentage_of_basic',
    hraValue: Number(row.hra_value ?? 50),
    conveyanceMode: row.conveyance_mode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed',
    conveyanceValue: Number(row.conveyance_value ?? 1600),
    medicalMode: row.medical_mode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed',
    medicalValue: Number(row.medical_value ?? 1250),
    otherAllowancesMode:
      row.other_allowances_mode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed',
    otherAllowancesValue: Number(row.other_allowances_value ?? 0),
    specialAllowanceMode:
      row.special_allowance_mode === 'fixed'
        ? 'fixed'
        : row.special_allowance_mode === 'percentage_of_gross'
        ? 'percentage_of_gross'
        : 'balancing',
    specialAllowanceValue: Number(row.special_allowance_value ?? 0),
    effectiveFrom: String(row.effective_from || '2026-04-01'),
    updatedBy: row.updated_by ? String(row.updated_by) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function computeSalaryStructureFromPolicy(
  monthlyGross: number,
  policy: BackendCompanySalaryPolicy,
  overrides?: {
    basicSalary?: number;
    hra?: number;
    conveyanceAllowance?: number;
    medicalAllowance?: number;
    specialAllowance?: number;
    otherComponents?: number;
  }
) {
  const safeGross = Math.max(0, Math.round(Number(monthlyGross) || 0));
  const hasPosOverride =
    (overrides?.basicSalary !== undefined && overrides.basicSalary > 0) ||
    (overrides?.hra !== undefined && overrides.hra > 0) ||
    (overrides?.conveyanceAllowance !== undefined && overrides.conveyanceAllowance > 0) ||
    (overrides?.medicalAllowance !== undefined && overrides.medicalAllowance > 0) ||
    (overrides?.specialAllowance !== undefined && overrides.specialAllowance > 0) ||
    (overrides?.otherComponents !== undefined && overrides.otherComponents > 0);

  if (safeGross <= 0 && !hasPosOverride) {
    return {
      annualCtc: 0,
      monthlyCtc: 0,
      basicSalary: 0,
      hra: 0,
      conveyanceAllowance: 0,
      medicalAllowance: 0,
      specialAllowance: 0,
      otherComponents: 0,
      grossSalary: 0,
    };
  }

  let basicSalary =
    overrides?.basicSalary !== undefined
      ? Math.max(0, Math.round(overrides.basicSalary))
      : policy.basicMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.basicValue)) / 100)
      : Math.max(0, Math.round(policy.basicValue));
  if (overrides?.basicSalary === undefined && safeGross > 0 && basicSalary > safeGross) {
    basicSalary = safeGross;
  }

  let hra =
    overrides?.hra !== undefined
      ? Math.max(0, Math.round(overrides.hra))
      : policy.hraMode === 'percentage_of_basic'
      ? Math.round((basicSalary * Math.max(0, policy.hraValue)) / 100)
      : policy.hraMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.hraValue)) / 100)
      : Math.max(0, Math.round(policy.hraValue));
  if (overrides?.hra === undefined && safeGross > 0 && basicSalary + hra > safeGross) {
    hra = Math.max(0, safeGross - basicSalary);
  }

  let conveyanceAllowance =
    overrides?.conveyanceAllowance !== undefined
      ? Math.max(0, Math.round(overrides.conveyanceAllowance))
      : policy.conveyanceMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.conveyanceValue)) / 100)
      : Math.max(0, Math.round(policy.conveyanceValue));

  let medicalAllowance =
    overrides?.medicalAllowance !== undefined
      ? Math.max(0, Math.round(overrides.medicalAllowance))
      : policy.medicalMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.medicalValue)) / 100)
      : Math.max(0, Math.round(policy.medicalValue));

  let otherComponents =
    overrides?.otherComponents !== undefined
      ? Math.max(0, Math.round(overrides.otherComponents))
      : policy.otherAllowancesMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.otherAllowancesValue)) / 100)
      : Math.max(0, Math.round(policy.otherAllowancesValue));

  const noAllowanceOverride =
    overrides?.conveyanceAllowance === undefined &&
    overrides?.medicalAllowance === undefined &&
    overrides?.otherComponents === undefined &&
    overrides?.specialAllowance === undefined;

  if (safeGross > 0 && noAllowanceOverride && policy.specialAllowanceMode === 'balancing') {
    const remaining = Math.max(0, safeGross - basicSalary - hra);
    const fixedSum = conveyanceAllowance + medicalAllowance + otherComponents;
    if (fixedSum > remaining) {
      if (remaining === 0 || fixedSum === 0) {
        conveyanceAllowance = 0;
        medicalAllowance = 0;
        otherComponents = 0;
      } else {
        const ratio = remaining / fixedSum;
        conveyanceAllowance = Math.floor(conveyanceAllowance * ratio);
        medicalAllowance = Math.floor(medicalAllowance * ratio);
        otherComponents = Math.max(0, remaining - conveyanceAllowance - medicalAllowance);
      }
    }
  }

  const specialAllowance =
    overrides?.specialAllowance !== undefined
      ? Math.max(0, Math.round(overrides.specialAllowance))
      : policy.specialAllowanceMode === 'balancing'
      ? Math.max(0, safeGross - basicSalary - hra - conveyanceAllowance - medicalAllowance - otherComponents)
      : policy.specialAllowanceMode === 'percentage_of_gross'
      ? Math.round((safeGross * Math.max(0, policy.specialAllowanceValue)) / 100)
      : Math.max(0, Math.round(policy.specialAllowanceValue));

  const grossSalary =
    basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherComponents;

  return {
    annualCtc: grossSalary * 12,
    monthlyCtc: grossSalary,
    basicSalary,
    hra,
    conveyanceAllowance,
    medicalAllowance,
    specialAllowance,
    otherComponents,
    grossSalary,
  };
}

