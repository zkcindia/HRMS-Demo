import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { GPSEmployeeStatus } from '../../types/fieldOperations';
import {
  Activity,
  Battery,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  Navigation,
  Radio,
  Route,
  Shield,
  ShieldAlert,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

const STATUS_COLORS: Record<GPSEmployeeStatus, { bg: string; hex: string }> = {
  'On Site': { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300', hex: '#16A34A' },
  'En Route': { bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300', hex: '#2563EB' },
  Working: { bg: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-300', hex: '#0284C7' },
  'Official Movement': { bg: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950 dark:text-violet-300', hex: '#7C3AED' },
  'On Break': { bg: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300', hex: '#D97706' },
  'On Leave': { bg: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400', hex: '#64748B' },
  Offline: { bg: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-500', hex: '#94A3B8' },
};

// Project India lat/lng (lat 8..30, lng 70..89) onto SVG 760x400 canvas
function projectToMap(lat: number, lng: number): { x: number; y: number } {
  const minLng = 71.5;
  const maxLng = 87.5;
  const minLat = 11.5;
  const maxLat = 29.5;
  const x = 60 + ((lng - minLng) / (maxLng - minLng)) * 640;
  const y = 360 - ((lat - minLat) / (maxLat - minLat)) * 310;
  return {
    x: Math.max(35, Math.min(725, Math.round(x))),
    y: Math.max(35, Math.min(365, Math.round(y))),
  };
}

export const LiveTrackingModule: React.FC = () => {
  const {
    activeRole,
    employees,
    projects,
    tasks,
    sites,
    siteVisits,
    gpsTelemetry,
    gpsRouteHistory,
    geofenceEvents,
    privacyConfigs,
    updateGpsPosition,
    setActiveModule,
  } = useHRMS();

  const {
    can,
    dataScope,
    currentEmployee,
    scopedEmployees,
    effectiveRole,
  } = useRbac();

  const canManageTracking = can('live_tracking', 'manage') || can('live_tracking', 'edit');
  const defaultSelfId = currentEmployee?.id || (effectiveRole === 'employee' ? 'EMP-1008' : effectiveRole === 'team_leader' ? 'EMP-1007' : 'EMP-1001');
  const authorizedEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );
  const authorizedIds = useMemo(() => new Set(authorizedEmployees.map((e) => e.id)), [authorizedEmployees]);

  const [activeTab, setActiveTab] = useState<'map' | 'routes' | 'geofences'>('map');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(defaultSelfId);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [showSitesLayer, setShowSitesLayer] = useState(true);

  // Route History filters
  const [routeEmployeeFilter, setRouteEmployeeFilter] = useState<string>('all');
  const [routeDateFilter, setRouteDateFilter] = useState<string>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string>(gpsRouteHistory[0]?.id || '');

  // Live GPS Dispatch / Position Update Simulator
  const [dispatchSiteId, setDispatchSiteId] = useState<string>(sites[3]?.id || sites[0]?.id || '');
  const [dispatchMode, setDispatchMode] = useState<'arrive' | 'en_route' | 'exit'>('arrive');

  const visibleTelemetry = useMemo(() => {
    return gpsTelemetry.filter((g) => {
      if (!authorizedIds.has(g.employeeId)) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      return true;
    });
  }, [gpsTelemetry, authorizedIds, statusFilter]);

  const selectedNode =
    visibleTelemetry.find((g) => g.employeeId === selectedEmployeeId) || visibleTelemetry[0] || gpsTelemetry[0];
  const selectedEmp = employees.find((e) => e.id === selectedNode?.employeeId);
  const selectedProject = projects.find((p) => p.id === selectedNode?.currentProjectId);
  const selectedTask = tasks.find((t) => t.id === selectedNode?.currentTaskId);
  const selectedVisit = siteVisits.find((v) => v.id === selectedNode?.currentSiteVisitId);

  const filteredRoutes = useMemo(() => {
    return gpsRouteHistory.filter((r) => {
      if (!authorizedIds.has(r.employeeId)) return false;
      if (routeEmployeeFilter !== 'all' && r.employeeId !== routeEmployeeFilter) return false;
      if (routeDateFilter !== 'all' && r.date !== routeDateFilter) return false;
      return true;
    });
  }, [gpsRouteHistory, authorizedIds, routeEmployeeFilter, routeDateFilter]);

  const activeRoute = filteredRoutes.find((r) => r.id === selectedRouteId) || filteredRoutes[0];

  if (!can('live_tracking', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/live-tracking"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleTriggerGpsPing = () => {
    if (!canManageTracking || !selectedNode) return;
    const site = sites.find((s) => s.id === dispatchSiteId) || sites[0];
    if (!site) return;

    if (dispatchMode === 'arrive') {
      updateGpsPosition(selectedNode.employeeId, {
        lat: site.lat,
        lng: site.lng,
        locationName: site.name,
        status: 'On Site',
        speedKmh: 0,
        accuracyMeters: 7,
      });
    } else if (dispatchMode === 'en_route') {
      updateGpsPosition(selectedNode.employeeId, {
        lat: Number((site.lat - 0.045).toFixed(4)),
        lng: Number((site.lng - 0.042).toFixed(4)),
        locationName: `En Route to ${site.city} (${site.name})`,
        status: 'En Route',
        speedKmh: 38,
        accuracyMeters: 12,
      });
    } else {
      updateGpsPosition(selectedNode.employeeId, {
        lat: Number((site.lat + 0.06).toFixed(4)),
        lng: Number((site.lng + 0.05).toFixed(4)),
        locationName: `Departed ${site.name} Corridor`,
        status: 'Working',
        speedKmh: 26,
        accuracyMeters: 10,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              AUTHORIZED LIVE GPS & MULTI-SITE ROUTE ENGINE
            </span>
            <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
              Off-Duty Tracking Blocked · Scope: {dataScope.toUpperCase()}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Live GPS Telemetry, Routes & Site Geofences
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Interactive field coordinate map, multi-site route history (Site A → Site B → Site C), travel duration & automatic geofence entry/exit verification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {can('site_visits', 'view') && (
            <button
              onClick={() => setActiveModule('site_visits')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              Site Visits & OCR
            </button>
          )}
          {can('activity_monitoring', 'view') && (
            <button
              onClick={() => setActiveModule('activity_monitoring')}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1.5"
            >
              <Activity className="w-3.5 h-3.5" />
              Field Ops Dashboard
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs">
        {[
          { id: 'map', label: '1. Live Interactive Geo Map', icon: Compass },
          { id: 'routes', label: `2. Location History & Multi-Site Routes (${filteredRoutes.length})`, icon: Route },
          { id: 'geofences', label: `3. Geofence Events & Privacy Guard (${geofenceEvents.filter((g) => authorizedIds.has(g.employeeId)).length})`, icon: Radio },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3.5 py-2 rounded-lg font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE INTERACTIVE GEO MAP */}
      {activeTab === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Interactive Map Canvas (2 cols) */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="all">All Field Statuses ({visibleTelemetry.length})</option>
                  {Object.keys(STATUS_COLORS).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSitesLayer}
                    onChange={(e) => setShowSitesLayer(e.target.checked)}
                  />
                  Show Site Geofences
                </label>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setZoomScale((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] px-1.5">{Math.round(zoomScale * 100)}%</span>
                <button
                  onClick={() => setZoomScale((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
              <svg
                viewBox="0 0 760 400"
                className="w-full h-[380px] transition-transform duration-200"
                style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
              >
                {/* Coordinate Grid */}
                <defs>
                  <pattern id="zkcGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="0.8" />
                  </pattern>
                </defs>
                <rect width="760" height="400" fill="url(#zkcGrid)" />

                {/* Regional Corridor Reference Lines */}
                <path
                  d="M 110 190 Q 320 280 620 175"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="1.2"
                  strokeDasharray="5 4"
                />
                <path
                  d="M 110 190 L 315 330 L 620 175"
                  fill="none"
                  stroke="#1e3a8a"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />

                {/* Sites & Geofence Radii */}
                {showSitesLayer &&
                  sites.map((site) => {
                    const pt = projectToMap(site.lat, site.lng);
                    return (
                      <g key={site.id}>
                        {site.activeGeofence && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={Math.max(18, Math.round(site.geofenceRadiusMeters / 22))}
                            fill="#10b981"
                            fillOpacity="0.12"
                            stroke="#10b981"
                            strokeOpacity="0.55"
                            strokeDasharray="3 2"
                          />
                        )}
                        <rect x={pt.x - 4} y={pt.y - 4} width="8" height="8" rx="2" fill="#10b981" />
                        <text x={pt.x + 8} y={pt.y + 4} fontSize="9.5" fill="#94a3b8" fontFamily="monospace">
                          {site.city} ({site.id})
                        </text>
                      </g>
                    );
                  })}

                {/* Live Employee Telemetry Pins */}
                {visibleTelemetry.map((node) => {
                  const pt = projectToMap(node.lat, node.lng);
                  const emp = employees.find((e) => e.id === node.employeeId);
                  const isSelected = selectedNode?.employeeId === node.employeeId;
                  const pinColor = STATUS_COLORS[node.status]?.hex || '#2563EB';
                  const initials = emp
                    ? emp.fullName
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                    : node.employeeId.slice(-2);

                  return (
                    <g
                      key={node.employeeId}
                      onClick={() => setSelectedEmployeeId(node.employeeId)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle cx={pt.x} cy={pt.y} r="19" fill="none" stroke="#f8fafc" strokeWidth="1.5" strokeDasharray="3 2" />
                      )}
                      <circle cx={pt.x} cy={pt.y} r="13" fill={pinColor} stroke="#0f172a" strokeWidth="2" />
                      <text
                        x={pt.x}
                        y={pt.y + 3.5}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="bold"
                        fill="#ffffff"
                        fontFamily="sans-serif"
                      >
                        {initials}
                      </text>
                      <text
                        x={pt.x}
                        y={pt.y + 24}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="bold"
                        fill="#f8fafc"
                      >
                        {emp?.fullName.split(' ')[0] || node.employeeId}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Map Legend */}
              <div className="px-3 py-2 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center gap-3 text-[10px] text-slate-300 font-mono">
                {(['On Site', 'En Route', 'Working', 'Official Movement', 'On Break', 'On Leave'] as GPSEmployeeStatus[]).map((st) => (
                  <span key={st} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[st].hex }} />
                    {st}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Employee Live Card + GPS Simulator */}
          <div className="space-y-4 text-xs">
            {selectedNode && (
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                <div className="flex items-center gap-3">
                  {selectedEmp?.avatarUrl ? (
                    <img
                      src={selectedEmp.avatarUrl}
                      alt={selectedEmp.fullName}
                      className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center">
                      {selectedEmp?.fullName.slice(0, 2) || 'ZK'}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {selectedEmp?.fullName || selectedNode.employeeId}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {selectedEmp?.designation} · {selectedEmp?.employeeCode}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] border ${STATUS_COLORS[selectedNode.status].bg}`}>
                    {selectedNode.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="text-[10px] font-sans text-slate-400">GPS Accuracy</div>
                    <div className="font-bold text-slate-900 dark:text-white">±{selectedNode.accuracyMeters}m</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="text-[10px] font-sans text-slate-400">Check-In Status</div>
                    <div className="font-bold text-emerald-600">{selectedNode.checkInStatus}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="text-[10px] font-sans text-slate-400">Geofence</div>
                    <div className="font-bold text-slate-900 dark:text-white">{selectedNode.geofenceState}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="text-[10px] font-sans text-slate-400">Device Battery</div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                      <Battery className="w-3.5 h-3.5 text-emerald-500" /> {selectedNode.batteryPct}%
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div><span className="text-slate-400">Location:</span> <strong className="text-slate-800 dark:text-slate-200">{selectedNode.locationName}</strong></div>
                  <div><span className="text-slate-400">Last Update:</span> <strong className="font-mono">{selectedNode.lastUpdate}</strong></div>
                  <div><span className="text-slate-400">Active Project:</span> <strong className="text-blue-600">{selectedProject ? `${selectedProject.code} · ${selectedProject.name}` : 'None'}</strong></div>
                  <div><span className="text-slate-400">Current Task:</span> <strong>{selectedTask ? `${selectedTask.id} · ${selectedTask.title}` : 'None'}</strong></div>
                  <div><span className="text-slate-400">Active Site Visit:</span> <strong>{selectedVisit ? `${selectedVisit.id} (${selectedVisit.status})` : 'None'}</strong></div>
                </div>

                {/* Live Geofence / Position Simulator */}
                {canManageTracking && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-bold text-[11px] text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-blue-600" />
                      Simulate / Log Live GPS Check-In & Geofence
                    </div>
                    <select
                      value={dispatchSiteId}
                      onChange={(e) => setDispatchSiteId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                      ))}
                    </select>
                    <div className="flex gap-1.5">
                      {(['arrive', 'en_route', 'exit'] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setDispatchMode(m)}
                          className={`flex-1 py-1 rounded text-[11px] font-semibold capitalize border ${
                            dispatchMode === m ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {m === 'arrive' ? 'Arrive Site' : m === 'en_route' ? 'En Route' : 'Exit Site'}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={handleTriggerGpsPing}
                      className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    >
                      Dispatch GPS Telemetry Update
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Quick Directory of Tracked Employees */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="font-bold text-slate-900 dark:text-white">Field Staff Directory ({visibleTelemetry.length})</div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {visibleTelemetry.map((g) => {
                  const emp = employees.find((e) => e.id === g.employeeId);
                  return (
                    <button
                      key={g.employeeId}
                      onClick={() => setSelectedEmployeeId(g.employeeId)}
                      className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                        selectedNode?.employeeId === g.employeeId
                          ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{emp?.fullName || g.employeeId}</div>
                        <div className="text-[10px] text-slate-500 truncate">{g.locationName}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${STATUS_COLORS[g.status].bg}`}>
                        {g.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOCATION HISTORY & MULTI-SITE ROUTES */}
      {activeTab === 'routes' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <select
              value={routeEmployeeFilter}
              onChange={(e) => setRouteEmployeeFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Authorized Field Staff</option>
              {authorizedEmployees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName}</option>
              ))}
            </select>
            <select
              value={routeDateFilter}
              onChange={(e) => setRouteDateFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            >
              <option value="all">All Dates</option>
              {Array.from(new Set(gpsRouteHistory.map((r) => r.date))).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="space-y-3">
              {filteredRoutes.map((route) => (
                <button
                  key={route.id}
                  onClick={() => setSelectedRouteId(route.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors space-y-2 ${
                    activeRoute?.id === route.id
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/30 border-emerald-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-emerald-600">{route.date}</span>
                    <span className="font-mono font-bold text-blue-600">{route.distanceKm} KM</span>
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">{route.employeeName}</div>
                  <div className="text-[11px] text-slate-500">
                    {route.startLocation} → {route.endLocation}
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono text-slate-500 pt-1">
                    <span>Travel: {route.travelDurationMinutes}m</span>
                    <span>On-Site: {route.visitDurationMinutes}m</span>
                    <span>Stops: {route.stopsCount}</span>
                  </div>
                </button>
              ))}
            </div>

            {activeRoute && (
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      Multi-Site Route Playback: {activeRoute.employeeName} ({activeRoute.date})
                    </h4>
                    <p className="text-slate-500">
                      Total Field Time: <strong>{activeRoute.travelDurationMinutes + activeRoute.visitDurationMinutes} min</strong> · Avg Accuracy: <strong>±{activeRoute.avgAccuracyMeters}m</strong>
                    </p>
                  </div>
                  <span className="font-mono font-bold text-emerald-600 text-sm">
                    {activeRoute.distanceKm} KM · {activeRoute.stopsCount} Stops
                  </span>
                </div>

                {/* SVG Route Polyline */}
                <div className="rounded-xl bg-slate-950 p-3 border border-slate-800">
                  <svg viewBox="0 0 680 180" className="w-full h-44">
                    <polyline
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="3"
                      strokeDasharray="6 4"
                      points={activeRoute.points
                        .map((_, idx) => {
                          const x = 60 + (idx * 560) / Math.max(1, activeRoute.points.length - 1);
                          const y = idx % 2 === 0 ? 75 : 110;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    {activeRoute.points.map((pt, idx) => {
                      const x = 60 + (idx * 560) / Math.max(1, activeRoute.points.length - 1);
                      const y = idx % 2 === 0 ? 75 : 110;
                      return (
                        <g key={`${pt.timestamp}-${idx}`}>
                          <circle cx={x} cy={y} r="9" fill={pt.siteId ? '#16A34A' : '#2563EB'} stroke="#0f172a" strokeWidth="2" />
                          <text x={x} y={y + 3} textAnchor="middle" fontSize="8.5" fill="#fff" fontWeight="bold">
                            {idx + 1}
                          </text>
                          <text x={x} y={y - 16} textAnchor="middle" fontSize="9.5" fill="#cbd5e1" fontFamily="monospace">
                            {pt.timestamp}
                          </text>
                          <text x={x} y={y + 24} textAnchor="middle" fontSize="9" fill="#94a3b8">
                            {pt.label.slice(0, 22)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Route Stops Breakdown */}
                <div className="space-y-2">
                  {activeRoute.points.map((pt, idx) => (
                    <div
                      key={`${pt.timestamp}-${idx}`}
                      className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-[11px]">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{pt.label}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)} · Speed: {pt.speedKmh} km/h
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-slate-500">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{pt.timestamp}</div>
                        <div>±{pt.accuracyMeters}m accuracy</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GEOFENCE EVENTS & PRIVACY GUARD */}
      {activeTab === 'geofences' && (
        <div className="space-y-5 text-xs">
          <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-4 rounded-2xl flex items-start gap-3">
            <Lock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-blue-900 dark:text-blue-200">Off-Duty & Leave Privacy Protection Active</h4>
              <p className="text-blue-800 dark:text-blue-300 mt-0.5">
                Employees on Leave or with Off-Duty Blocking enabled ({Object.values(privacyConfigs).filter((c) => c.offDutyBlocking).length} active rules) cannot have background GPS telemetry polled outside authorized field shifts.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">Automatic Geofence Entry & Exit Log</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-2">Event</th>
                    <th className="pb-2">Employee</th>
                    <th className="pb-2">Site</th>
                    <th className="pb-2">Entry Time</th>
                    <th className="pb-2">Exit Time</th>
                    <th className="pb-2">Duration</th>
                    <th className="pb-2">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {geofenceEvents
                    .filter((g) => authorizedIds.has(g.employeeId))
                    .map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              ev.eventType === 'Employee Arrived at Site'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {ev.eventType}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{ev.employeeName}</td>
                        <td className="py-2.5">{ev.siteName}</td>
                        <td className="py-2.5 font-mono">{ev.entryTime}</td>
                        <td className="py-2.5 font-mono">{ev.exitTime || 'Currently On Site'}</td>
                        <td className="py-2.5 font-mono">{ev.durationMinutes ? `${ev.durationMinutes} min` : '—'}</td>
                        <td className="py-2.5 font-mono">±{ev.accuracyMeters}m</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
