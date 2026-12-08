import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useHRMS } from '../context/HRMSContext';
import { BranchLocation, CanonicalBranch, Employee, UserRole } from '../types/hrms';
import { getRoleGroupKey, normalizeToUserRole } from '../utils/rbacConfig';
import {
  DataScope,
  PermissionAction,
  RbacRoleId,
  checkRolePermission,
  getRoleDataScope,
  getScopedEmployees,
  resolveCurrentEmployeeRecord,
  resolvePermittedBranchIds,
} from '../utils/rbacPermissions';

export function useRbac() {
  const { user } = useAuth();
  const { activeRole, rolePermissions, employees, projects, branches } = useHRMS();

  // Resolve the logged-in user's canonical employee record role so any live role change
  // immediately updates permissions without retaining stale privileges.
  const canonicalUserRole: UserRole | undefined = useMemo(() => {
    if (!user) return undefined;
    const matchedEmp = employees.find(
      (e) =>
        e.id.toLowerCase() === user.id.toLowerCase() ||
        e.employeeCode.toLowerCase() === user.employeeId.toLowerCase() ||
        e.email.toLowerCase() === user.email.toLowerCase()
    );
    const empRole = normalizeToUserRole(matchedEmp?.hrmsRole);
    return empRole || user.hrmsRole;
  }, [user, employees]);

  // Authenticated non-Super-Admins are strictly bound to their canonical role.
  // Super Admin can also preview another role via header persona switcher.
  const effectiveRole: UserRole = useMemo(() => {
    if (!user) return activeRole;
    const boundRole = canonicalUserRole || user.hrmsRole;
    if (getRoleGroupKey(boundRole) !== 'super_admin') {
      return boundRole;
    }
    return activeRole || boundRole;
  }, [user, canonicalUserRole, activeRole]);

  const roleGroup: RbacRoleId = useMemo(
    () => getRoleGroupKey(effectiveRole),
    [effectiveRole]
  );

  const dataScope: DataScope = useMemo(
    () => getRoleDataScope(rolePermissions, effectiveRole),
    [rolePermissions, effectiveRole]
  );

  const can = (moduleId: string, action: PermissionAction = 'view'): boolean => {
    return checkRolePermission(rolePermissions, effectiveRole, moduleId, action);
  };

  const currentEmployee: Employee | undefined = useMemo(
    () => resolveCurrentEmployeeRecord(effectiveRole, employees, user),
    [effectiveRole, employees, user]
  );

  const scopedEmployees: Employee[] = useMemo(
    () => getScopedEmployees(effectiveRole, rolePermissions, employees, projects, user),
    [effectiveRole, rolePermissions, employees, projects, user]
  );

  const scopedEmployeeIds = useMemo(
    () => new Set(scopedEmployees.map((e) => e.id)),
    [scopedEmployees]
  );

  const scopedEmployeeNames = useMemo(
    () => new Set(scopedEmployees.map((e) => e.fullName.toLowerCase())),
    [scopedEmployees]
  );

  const activeBranches = useMemo(
    () => branches.filter((b) => b.status === 'Active'),
    [branches]
  );

  const allowedBranchIdsList = useMemo(
    () =>
      resolvePermittedBranchIds(
        effectiveRole,
        rolePermissions,
        employees,
        activeBranches.map((b) => b.id),
        user
      ),
    [effectiveRole, rolePermissions, employees, activeBranches, user]
  );

  const allowedBranchIds = useMemo(
    () => new Set<BranchLocation>(allowedBranchIdsList as BranchLocation[]),
    [allowedBranchIdsList]
  );

  const scopedBranches: CanonicalBranch[] = useMemo(
    () => activeBranches.filter((b) => allowedBranchIds.has(b.id)),
    [activeBranches, allowedBranchIds]
  );

  const isBranchInScope = (branchId?: BranchLocation | string | null): boolean => {
    if (!branchId || branchId === 'all') {
      return dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited';
    }
    return allowedBranchIds.has(branchId as BranchLocation);
  };

  const isEmployeeInScope = (empId?: string, empName?: string): boolean => {
    if (dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited') {
      return true;
    }
    if (empId && scopedEmployeeIds.has(empId)) return true;
    if (empName && scopedEmployeeNames.has(empName.toLowerCase())) return true;
    return false;
  };

  const isOwnRecord = (empId?: string, empName?: string): boolean => {
    if (!currentEmployee) return false;
    if (empId && empId === currentEmployee.id) return true;
    if (empName && empName.toLowerCase() === currentEmployee.fullName.toLowerCase()) return true;
    return false;
  };

  return {
    effectiveRole,
    roleGroup,
    dataScope,
    can,
    currentEmployee,
    scopedEmployees,
    scopedEmployeeIds,
    allowedBranchIds,
    scopedBranches,
    isBranchInScope,
    isEmployeeInScope,
    isOwnRecord,
    rolePermissions,
  };
}
