import React, { useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HRMSProvider, useHRMS } from './context/HRMSContext';
import { NotificationProvider } from './context/NotificationContext';
import { AuthPages } from './components/auth/AuthPages';
import { EnterpriseHeader } from './components/layout/EnterpriseHeader';
import { EnterpriseSidebar } from './components/layout/EnterpriseSidebar';
import { ToastContainer } from './components/common/ToastContainer';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { WebcamCaptureModal } from './components/common/WebcamCaptureModal';
import { ExportManagerModal } from './components/common/ExportManagerModal';
import { ZkcLogo } from './components/common/ZkcLogo';
import {
  getModulePath,
  getRoleDashboardRoute,
  getRoleGroupKey,
  isModuleAllowedForRole,
  mapUserRoleToRoleLabel,
  resolveRouteAccess,
} from './utils/rbacConfig';
import { useRbac } from './hooks/useRbac';

// Specialized Modules
import { DashboardModule } from './components/modules/DashboardModule';
import {
  RoleDashboardView,
  AccessDeniedView,
  AccountSettingsView,
} from './components/modules/RoleDashboardView';
import { EmployeesModule } from './components/modules/EmployeesModule';
import { EmployeeMappingModule } from './components/modules/EmployeeMappingModule';
import { EmployeeReportsModule } from './components/modules/EmployeeReportsModule';
import { ThirdPartyWorkforceModule } from './components/modules/ThirdPartyWorkforceModule';
import { AttendanceModule } from './components/modules/AttendanceModule';
import { LeaveModule } from './components/modules/LeaveModule';
import { ShiftsHolidaysModule } from './components/modules/ShiftsHolidaysModule';
import { KioskAttendanceModule } from './components/modules/KioskAttendanceModule';
import { StaffMovementModule } from './components/modules/StaffMovementModule';
import { AttendanceRulesModule } from './components/modules/AttendanceRulesModule';
import { ActivityMonitoringModule } from './components/modules/ActivityMonitoringModule';
import { SiteVisitsModule } from './components/modules/SiteVisitsModule';
import { LiveTrackingModule } from './components/modules/LiveTrackingModule';
import { TasksProjectsModule } from './components/modules/TasksProjectsModule';
import { ElectricalToolsModule } from './components/modules/ElectricalToolsModule';
import { AssetInventoryModule } from './components/modules/AssetInventoryModule';
import { PayrollModule } from './components/modules/PayrollModule';
import { AllowancesModule } from './components/modules/AllowancesModule';
import { ExpensesLoansModule } from './components/modules/ExpensesLoansModule';
import { TourExpensesModule } from './components/modules/TourExpensesModule';
import { FullAndFinalModule } from './components/modules/FullAndFinalModule';
import { RecruitmentATSModule } from './components/modules/RecruitmentATSModule';
import { OnboardingLMSModule } from './components/modules/OnboardingLMSModule';
import { ProvisioningTrackingModule } from './components/modules/ProvisioningTrackingModule';
import { TrainingDevelopmentModule } from './components/modules/TrainingDevelopmentModule';
import { ProbationTrackingModule } from './components/modules/ProbationTrackingModule';
import { PerformanceAppraisalsModule } from './components/modules/PerformanceAppraisalsModule';
import { HRLettersModule } from './components/modules/HRLettersModule';
import { AnnouncementsModule } from './components/modules/AnnouncementsModule';
import { CelebrationsModule } from './components/modules/CelebrationsModule';
import { TravelMeetingsModule } from './components/modules/TravelMeetingsModule';
import { HelpdeskGrievanceModule } from './components/modules/HelpdeskGrievanceModule';
import { ResignationExitModule } from './components/modules/ResignationExitModule';
import { ReportsAnalyticsModule } from './components/modules/ReportsAnalyticsModule';
import { HRAssistantModule } from './components/modules/HRAssistantModule';
import { RolePermissionsModule } from './components/modules/RolePermissionsModule';
import { SystemSettingsModule } from './components/modules/SystemSettingsModule';
import { NotificationsHistoryModule } from './components/modules/NotificationsHistoryModule';

const MainLayout: React.FC = () => {
  const { isAuthenticated, isHydrating, user } = useAuth();
  const {
    activeModule,
    setActiveModule,
    activeRole,
    setActiveRole,
    rolePermissions,
    isSelfiePunchOpen,
    setIsSelfiePunchOpen,
    isExportManagerOpen,
    setIsExportManagerOpen,
    recordPunch,
    selectedEmployeeForDossier,
    closeDossier,
    employees,
  } = useHRMS();
  const { can, currentEmployee, isEmployeeInScope, effectiveRole } = useRbac();

  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const lastSyncedUserRef = useRef<string | null>(null);

  useEffect(() => {
    const syncPath = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', syncPath);
    window.addEventListener('zkc-route-sync', syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener('zkc-route-sync', syncPath);
    };
  }, []);

  // Sync authenticated user role & resolve initial/navigated route
  useEffect(() => {
    if (!isAuthenticated || !user) {
      lastSyncedUserRef.current = null;
      return;
    }

    const userKey = `${user.email}:${user.hrmsRole}`;
    if (lastSyncedUserRef.current !== userKey) {
      lastSyncedUserRef.current = userKey;
      setActiveRole(user.hrmsRole, true);
    }

    const clean = currentPath.replace(/\/+$/, '') || '/';
    if (
      clean === '/' ||
      clean === '/login' ||
      clean === '/signup' ||
      clean === '/forgot-password' ||
      clean === '/reset-password'
    ) {
      const target = getRoleDashboardRoute(user.hrmsRole);
      window.history.replaceState({}, '', target);
      setCurrentPath(target);
      setActiveModule('dashboard');
      return;
    }

    const access = resolveRouteAccess(clean, effectiveRole, rolePermissions);
    if (access.allowed && access.moduleId && access.moduleId !== activeModule) {
      setActiveModule(access.moduleId);
    }
  }, [isAuthenticated, user, currentPath, effectiveRole, rolePermissions]);

  const handleNavigateModule = (moduleId: string) => {
    if (!user) return;
    setActiveModule(moduleId);
    const nextPath = getModulePath(moduleId, effectiveRole);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setCurrentPath(nextPath);
    }
  };

  const handleBackToDashboard = () => {
    if (!user) return;
    const dashRoute = getRoleDashboardRoute(effectiveRole);
    window.history.pushState({}, '', dashRoute);
    setCurrentPath(dashRoute);
    setActiveModule('dashboard');
  };

  if (isHydrating) {
    return (
      <div className="h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-4 p-6 text-slate-600 dark:text-slate-300">
        <ZkcLogo size="xl" surface="light" />
        <div className="text-center">
          <div className="text-base font-bold tracking-wider text-slate-900 dark:text-white">
            ZKC INDIA <span className="text-emerald-600 dark:text-emerald-400">HRMS</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            Validating secure session...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <>
        <AuthPages
          onLoginSuccess={() => {
            setCurrentPath(window.location.pathname);
            setActiveModule('dashboard');
          }}
        />
        <ToastContainer />
      </>
    );
  }

  const routeAccess = resolveRouteAccess(currentPath, effectiveRole, rolePermissions);
  const isModuleAuthorized = isModuleAllowedForRole(
    effectiveRole,
    activeModule,
    rolePermissions
  );

  const renderActiveModule = () => {
    if (!routeAccess.allowed || !isModuleAuthorized) {
      return (
        <AccessDeniedView
          attemptedPath={routeAccess.attemptedPath || currentPath}
          userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
          onBackToDashboard={handleBackToDashboard}
        />
      );
    }

    switch (activeModule) {
      // 1. WORKSPACE
      case 'dashboard':
        return getRoleGroupKey(effectiveRole) === 'super_admin' ? (
          <DashboardModule />
        ) : (
          <RoleDashboardView onNavigateModule={handleNavigateModule} />
        );

      // 2. PEOPLE & TALENT MANAGEMENT
      case 'employees':
        return <EmployeesModule />;
      case 'employee_mapping':
        return <EmployeeMappingModule />;
      case 'employee_reports':
        return <EmployeeReportsModule />;
      case 'third_party_workforce':
        return <ThirdPartyWorkforceModule />;
      case 'recruitment':
        return <RecruitmentATSModule />;
      case 'onboarding':
        return <OnboardingLMSModule />;
      case 'training_development':
        return <TrainingDevelopmentModule initialTab="overview" />;
      case 'lms':
        return <TrainingDevelopmentModule initialTab="courses" />;
      case 'probation':
        return <ProbationTrackingModule />;
      case 'performance':
        return <PerformanceAppraisalsModule />;
      case 'hr_documents':
        return <OnboardingLMSModule initialTab="documents" initialEmployeeSection="documents" />;
      case 'documents':
        return <HRLettersModule />;

      // 3. TIME & ATTENDANCE MANAGEMENT
      case 'attendance':
        return <AttendanceModule />;
      case 'leave':
        return <LeaveModule />;
      case 'shifts_holidays':
        return <ShiftsHolidaysModule />;
      case 'kiosk_attendance':
        return <KioskAttendanceModule />;
      case 'staff_movement':
        return <StaffMovementModule />;
      case 'attendance_rules':
        return <AttendanceRulesModule />;

      // 4. WORKFORCE MONITORING & FIELD OPERATIONS
      case 'activity_monitoring':
        return <ActivityMonitoringModule />;
      case 'site_visits':
        return <SiteVisitsModule />;
      case 'live_tracking':
        return <LiveTrackingModule />;

      // 5. PROJECTS, ENGINEERING & ASSET MANAGEMENT
      case 'tasks_projects':
        return <TasksProjectsModule />;
      case 'electrical_tools':
        return <ElectricalToolsModule />;
      case 'assets':
        return <AssetInventoryModule />;

      // 6. PAYROLL & FINANCIAL MANAGEMENT
      case 'payroll':
        return <PayrollModule />;
      case 'allowances':
        return <AllowancesModule />;
      case 'expenses_loans':
        return <ExpensesLoansModule />;
      case 'tour_expenses':
        return <TourExpensesModule />;
      case 'full_and_final':
        return <FullAndFinalModule />;

      // 7. COMMUNICATION & CORPORATE ENGAGEMENT
      case 'announcements':
        return <AnnouncementsModule />;
      case 'celebrations':
        return <CelebrationsModule />;
      case 'travel_meetings':
        return <TravelMeetingsModule />;

      // 8. EMPLOYEE SUPPORT & EXIT MANAGEMENT
      case 'helpdesk_grievance':
        return <HelpdeskGrievanceModule />;
      case 'resignation_exit':
        return <ResignationExitModule />;
      case 'provisioning_tracking':
        return <ProvisioningTrackingModule />;

      // 9. ANALYTICS, INTELLIGENCE & ADMINISTRATION
      case 'reports':
        return <ReportsAnalyticsModule />;
      case 'ai_assistant':
        return <HRAssistantModule />;
      case 'users':
      case 'permissions':
        return <RolePermissionsModule />;
      case 'settings':
        return <SystemSettingsModule />;
      case 'account_settings':
        return <AccountSettingsView onBackToDashboard={handleBackToDashboard} />;
      case 'notifications':
        return <NotificationsHistoryModule />;

      default:
        return getRoleGroupKey(effectiveRole) === 'super_admin' ? (
          <DashboardModule />
        ) : (
          <RoleDashboardView onNavigateModule={handleNavigateModule} />
        );
    }
  };

  const defaultSelfieEmployee = currentEmployee || employees[0] || null;

  return (
    <div className="h-screen overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-white">
      {/* Enterprise Header */}
      <div className="no-print">
        <EnterpriseHeader />
      </div>

      {/* Main Split Body: Collapsible Sidebar + Module Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="no-print flex">
          <EnterpriseSidebar />
        </div>

        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-[1720px] w-full mx-auto">
          {/* Official Corporate Print Letterhead (shown automatically when printing any HRMS page/report) */}
          <div className="hidden print-only mb-5 pb-3 border-b-2 border-slate-900">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ZkcLogo size="md" surface="light" />
                <div>
                  <div className="text-base font-bold tracking-wide text-slate-900 uppercase">
                    ZKC INDIA PRIVATE LIMITED
                  </div>
                  <div className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                    ZKC INDIA HRMS · Official Enterprise Document
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px] font-mono text-slate-600">
                <div>Printed: {new Date().toLocaleDateString('en-IN')}</div>
                <div>CIN: U31909OR2018PTC029412</div>
              </div>
            </div>
          </div>

          <ErrorBoundary
            resetKey={`${activeModule}:${currentPath}`}
            onBackToDashboard={handleBackToDashboard}
          >
            {renderActiveModule()}
          </ErrorBoundary>
        </main>
      </div>

      {/* Global Toast Container */}
      <ToastContainer />

      {/* Global AI Selfie Punch Modal */}
      <WebcamCaptureModal
        isOpen={isSelfiePunchOpen}
        onClose={() => setIsSelfiePunchOpen(false)}
        title="AI Biometric Selfie Clock-In"
        subTitle="Live facial geometry alignment and instant biometric verification"
        employeeName={defaultSelfieEmployee?.fullName || 'Employee'}
        onCapture={(imgUrl, score) => {
          if (defaultSelfieEmployee && can('attendance', 'create')) {
            recordPunch(defaultSelfieEmployee.id, 'selfie', {
              selfieUrl: imgUrl,
              biometricScore: score,
              location: `${defaultSelfieEmployee.branchName || 'Lightcircle Jaidev Vihar'} Biometric Reader (Selfie Verified)`,
            });
          }
        }}
      />

      {/* Global Unified Data Export Manager Modal */}
      <ExportManagerModal
        isOpen={isExportManagerOpen}
        onClose={() => setIsExportManagerOpen(false)}
      />

      {/* Global 360° Employee Dossier Slide-Over Modal */}
      {selectedEmployeeForDossier &&
        activeModule !== 'employee_reports' &&
        (can('employee_reports', 'view') || can('employees', 'view')) &&
        isEmployeeInScope(selectedEmployeeForDossier.id, selectedEmployeeForDossier.fullName) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                360° EMPLOYEE DOSSIER MODAL VIEW
              </span>
              <button
                onClick={closeDossier}
                className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                Close Dossier
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <EmployeeReportsModule />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <HRMSProvider>
        <NotificationProvider>
          <MainLayout />
        </NotificationProvider>
      </HRMSProvider>
    </AuthProvider>
  );
}
