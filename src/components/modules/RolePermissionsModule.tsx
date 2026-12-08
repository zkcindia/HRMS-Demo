import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { apiRequest } from '../../api/client';
import { AccessDeniedView } from './RoleDashboardView';
import {
  PERMISSION_ACTIONS,
  PermissionAction,
  RBAC_MODULE_DEFINITIONS,
  RBAC_ROLES,
  RbacRoleId,
  RoleModulePermissions,
} from '../../utils/rbacPermissions';
import {
  ShieldCheck,
  Check,
  X,
  Users,
  Lock,
  CheckCircle2,
  Save,
  RotateCcw,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';

interface PendingReassignmentUser {
  id: string;
  employee_id: string;
  employee_code: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  branch_id: string;
  former_role_id: string | null;
  updated_at: string;
}

export const RolePermissionsModule: React.FC = () => {
  const { rolePermissions, updateRolePermissions, resetRolePermissions, showToast, setActiveModule } = useHRMS();
  const { can, effectiveRole, roleGroup } = useRbac();

  const [selectedRole, setSelectedRole] = useState<RbacRoleId>('super_admin');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [draftModules, setDraftModules] = useState<RoleModulePermissions>(() =>
    JSON.parse(JSON.stringify(rolePermissions.super_admin.modules))
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingUsers, setPendingUsers] = useState<PendingReassignmentUser[]>([]);
  const [replacementChoices, setReplacementChoices] = useState<Record<string, RbacRoleId>>({});
  const [reassigningUserId, setReassigningUserId] = useState<string | null>(null);

  const loadPendingReassignments = useCallback(async () => {
    if (roleGroup !== 'super_admin') return;
    const res = await apiRequest<{ count: number; users: PendingReassignmentUser[] }>(
      '/api/v1/roles/pending-reassignment'
    );
    if (res.ok && Array.isArray(res.data?.users)) {
      setPendingUsers(res.data.users);
      setReplacementChoices((prev) => {
        const next = { ...prev };
        res.data.users.forEach((u) => {
          if (!next[u.id]) next[u.id] = 'hr_manager';
        });
        return next;
      });
    }
  }, [roleGroup]);

  useEffect(() => {
    loadPendingReassignments();
  }, [loadPendingReassignments]);

  // Load ONLY the selected role's independent permission state whenever selectedRole or saved rolePermissions changes
  useEffect(() => {
    const savedForRole = rolePermissions[selectedRole]?.modules;
    if (savedForRole) {
      setDraftModules(JSON.parse(JSON.stringify(savedForRole)));
      setHasUnsavedChanges(false);
    }
  }, [selectedRole, rolePermissions]);

  const selectedRoleMeta =
    RBAC_ROLES.find((r) => r.id === selectedRole) || RBAC_ROLES[0];

  const categories = useMemo(
    () => Array.from(new Set(RBAC_MODULE_DEFINITIONS.map((m) => m.category))),
    []
  );

  const visibleModules = useMemo(() => {
    if (categoryFilter === 'all') return RBAC_MODULE_DEFINITIONS;
    return RBAC_MODULE_DEFINITIONS.filter((m) => m.category === categoryFilter);
  }, [categoryFilter]);

  const canModifyPermissions = can('permissions', 'edit') || can('permissions', 'manage');

  if (!can('permissions', 'view') && !can('users', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/permissions"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleToggleCell = (moduleId: string, action: PermissionAction) => {
    if (!canModifyPermissions) {
      showToast('error', 'You do not have permission to edit RBAC privileges.', 'Access Denied');
      return;
    }

    if (selectedRole === 'super_admin' && moduleId === 'permissions' && (action === 'view' || action === 'edit' || action === 'manage')) {
      showToast(
        'warning',
        'Super Administrator retains mandatory root access to RBAC governance.',
        'Protected Privilege'
      );
      return;
    }

    setDraftModules((prev) => {
      const currentMod = prev[moduleId] || {
        view: false,
        create: false,
        edit: false,
        delete: false,
        approve: false,
        reject: false,
        export: false,
        manage: false,
      };
      const nextVal = !currentMod[action];
      const updatedMod = {
        ...currentMod,
        [action]: nextVal,
      };

      // If turning ON any write/action permission, ensure View is enabled; if turning OFF View, clear dependent actions
      if (action !== 'view' && nextVal) {
        updatedMod.view = true;
      } else if (action === 'view' && !nextVal) {
        PERMISSION_ACTIONS.forEach((a) => {
          updatedMod[a.id] = false;
        });
      }

      return {
        ...prev,
        [moduleId]: updatedMod,
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleSaveRolePermissions = () => {
    if (!canModifyPermissions) {
      showToast('error', 'You do not have permission to save RBAC changes.', 'Access Denied');
      return;
    }
    updateRolePermissions(selectedRole, draftModules);
    setHasUnsavedChanges(false);
    showToast(
      'success',
      `Permissions saved independently for ${selectedRoleMeta.label}. Sidebar, routes, actions, and data scopes updated.`,
      'RBAC Saved'
    );
  };

  const handleResetSelectedRole = () => {
    if (!canModifyPermissions) return;
    resetRolePermissions(selectedRole);
    setHasUnsavedChanges(false);
    showToast(
      'info',
      `${selectedRoleMeta.label} permissions restored to enterprise defaults.`,
      'Defaults Restored'
    );
  };

  const handleReassignRetiredUser = async (user: PendingReassignmentUser) => {
    const targetRoleId = replacementChoices[user.id] || 'hr_manager';
    const targetRoleMeta = RBAC_ROLES.find((r) => r.id === targetRoleId);
    setReassigningUserId(user.id);
    const res = await apiRequest('/api/v1/roles/reassign-user', {
      method: 'POST',
      body: {
        userId: user.id,
        replacementRoleId: targetRoleId,
        reason: `Super Administrator reassigned retired Training Manager account to ${targetRoleMeta?.label || targetRoleId}`,
      },
    });
    setReassigningUserId(null);
    if (res.ok) {
      showToast(
        'success',
        `${user.name} (${user.employee_code}) reassigned to ${targetRoleMeta?.label || targetRoleId} and reactivated.`,
        'Role Reassigned'
      );
      await loadPendingReassignments();
    } else {
      showToast('error', res.error || 'Failed to reassign user role.', 'Reassignment Error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[10px] font-mono tracking-widest text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
              ROLE-BASED ACCESS CONTROL (RBAC)
            </span>
            <span className="text-xs text-slate-400">
              · Independent Per-Role Permission Matrix &amp; Data Scope
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Enterprise Role Permissions Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Editing role:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {selectedRoleMeta.label}
            </strong>{' '}
            ({selectedRoleMeta.dataScopeLabel}) — {selectedRoleMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="rbac-role-selector"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Role:
            </label>
            <select
              id="rbac-role-selector"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as RbacRoleId)}
              className="px-3.5 py-2 rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs font-bold text-blue-700 dark:text-blue-300 shadow-xs focus:outline-none"
            >
              {RBAC_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter module category"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleResetSelectedRole}
            disabled={!canModifyPermissions}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={handleSaveRolePermissions}
            disabled={!canModifyPermissions}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Save Permissions
          </button>
        </div>
      </div>

      {/* 5 Independent Enterprise Roles Directory */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {RBAC_ROLES.map((role) => {
          const isSelected = selectedRole === role.id;
          const isCurrentSessionRole = roleGroup === role.id;
          const roleMods = rolePermissions[role.id]?.modules || {};
          const grantedModulesCount = RBAC_MODULE_DEFINITIONS.filter(
            (def) => Boolean(roleMods[def.id]?.view)
          ).length;

          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRole(role.id)}
              className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                isSelected
                  ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 dark:border-blue-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                    {role.tier}
                  </span>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                      <CheckCircle2 className="w-3 h-3" /> Selected
                    </span>
                  ) : isCurrentSessionRole ? (
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      You
                    </span>
                  ) : null}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{role.label}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                  {role.dataScopeLabel}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Modules
                </span>
                <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {grantedModulesCount} / {RBAC_MODULE_DEFINITIONS.length}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Super Administrator Review: Users Requiring Role Reassignment */}
      {roleGroup === 'super_admin' && pendingUsers.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-amber-100 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Accounts Pending Authorized Role Reassignment ({pendingUsers.length})</span>
            </div>
            <span className="text-[11px] text-amber-700 dark:text-amber-400">
              Preserved employee records from retired roles — sign-in held until assigned one of the 5 active roles
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingUsers.map((user) => (
              <div
                key={user.id}
                className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {user.name}{' '}
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      ({user.employee_code} · {user.email})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {user.designation} · {user.department} · Branch {user.branch_id} · Former Role:{' '}
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      {user.former_role_id === 'training_manager' ? 'Retired Role' : user.former_role_id || 'Unassigned'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Replacement role for ${user.name}`}
                    value={replacementChoices[user.id] || 'hr_manager'}
                    onChange={(e) =>
                      setReplacementChoices((prev) => ({
                        ...prev,
                        [user.id]: e.target.value as RbacRoleId,
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {RBAC_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleReassignRetiredUser(user)}
                    disabled={reassigningUserId === user.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {reassigningUserId === user.id ? 'Assigning...' : 'Assign Role'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Independent Per-Role Granular Permissions Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              Permission Matrix for <span className="text-blue-600 dark:text-blue-400">{selectedRoleMeta.label}</span>
            </span>
            {hasUnsavedChanges && (
              <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                Unsaved Changes
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            Data Scope: {selectedRoleMeta.dataScopeLabel} · {visibleModules.length} Modules
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <th className="p-3.5 font-bold min-w-[250px] sticky left-0 bg-slate-50 dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800">
                  Module / Privilege
                </th>
                {PERMISSION_ACTIONS.map((act) => (
                  <th
                    key={act.id}
                    className="p-3 font-bold text-center whitespace-nowrap min-w-[80px]"
                  >
                    {act.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleModules.map((modDef) => {
                const flags = draftModules[modDef.id] || {
                  view: false,
                  create: false,
                  edit: false,
                  delete: false,
                  approve: false,
                  reject: false,
                  export: false,
                  manage: false,
                };
                const scopeHint = modDef.scopeHintByRole?.[selectedRole];

                return (
                  <tr
                    key={modDef.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="p-3.5 font-semibold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span>{modDef.label}</span>
                        {scopeHint && (
                          <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {scopeHint}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 uppercase mt-0.5">
                        {modDef.category}
                      </div>
                    </td>

                    {PERMISSION_ACTIONS.map((act) => {
                      const isSupported = modDef.supportedActions.includes(act.id);
                      if (!isSupported) {
                        return (
                          <td key={act.id} className="p-3 text-center text-slate-300 dark:text-slate-700">
                            —
                          </td>
                        );
                      }

                      const granted = Boolean(flags[act.id]);
                      return (
                        <td key={act.id} className="p-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleCell(modDef.id, act.id)}
                            aria-label={`${selectedRoleMeta.label} ${modDef.label} ${act.label}: ${
                              granted ? 'Enabled' : 'Disabled'
                            }`}
                            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors ${
                              granted
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                            }`}
                            title={`${selectedRoleMeta.label} · ${modDef.label} · ${act.label}: ${
                              granted ? 'Granted' : 'Restricted'
                            }`}
                          >
                            {granted ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
