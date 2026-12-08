import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { Car, Plane, Users, Calendar, Plus, Clock, CheckCircle2, X } from 'lucide-react';

interface ConferenceRoom {
  id: string;
  name: string;
  capacity: string;
  screen: string;
  status: string;
  bookedByEmployeeId?: string;
  by: string;
}

interface CabBooking {
  id: string;
  employeeId: string;
  rider: string;
  route: string;
  vehicle: string;
  time: string;
  status: string;
}

const DEFAULT_ROOMS: ConferenceRoom[] = [
  { id: 'RM-01', name: 'Aryabhata Executive Boardroom', capacity: '18 Persons', screen: '4K Display + Cisco Polycom', status: 'Booked (11:00 AM - 01:00 PM)', bookedByEmployeeId: 'EMP-1005', by: 'Vikramaditya Verma' },
  { id: 'RM-02', name: 'Ramanujan Engineering Lab Bench', capacity: '8 Persons', screen: 'Interactive Smartboard', status: 'Available', by: '--' },
  { id: 'RM-03', name: 'Kalam High-Voltage Seminar Hall', capacity: '50 Persons', screen: 'Dual Projection + Audio Array', status: 'Available', by: '--' },
];

const DEFAULT_CABS: CabBooking[] = [
  { id: 'CAB-901', employeeId: 'EMP-1003', rider: 'Amitabh Sen', route: 'Biju Patnaik Airport (BBI) → Lightcircle Bapuji Nagar', vehicle: 'Toyota Innova Crysta', time: '08:30 AM', status: 'Confirmed' },
  { id: 'CAB-902', employeeId: 'EMP-1001', rider: 'Rajesh Sharma', route: 'Lightcircle Jaidev Vihar → OPTCL Grid Substation', vehicle: 'Mahindra Bolero Van', time: '10:00 AM', status: 'Completed' },
];

export const TravelMeetingsModule: React.FC = () => {
  const { employees, showToast, setActiveModule } = useHRMS();
  const { can, currentEmployee, scopedEmployees, dataScope, effectiveRole } = useRbac();

  const [conferenceRooms, setConferenceRooms] = useState<ConferenceRoom[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_rooms_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_ROOMS;
  });

  const [cabBookings, setCabBookings] = useState<CabBooking[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_cabs_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_CABS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_rooms_v1', JSON.stringify(conferenceRooms));
    } catch {
      // ignore
    }
  }, [conferenceRooms]);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_cabs_v1', JSON.stringify(cabBookings));
    } catch {
      // ignore
    }
  }, [cabBookings]);

  // Modal states
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [isCabModalOpen, setIsCabModalOpen] = useState(false);

  const defaultHostId = currentEmployee?.id || scopedEmployees[0]?.id || employees[0]?.id || 'EMP-1001';

  // Room booking form
  const [selectedRoomName, setSelectedRoomName] = useState('Ramanujan Engineering Lab Bench');
  const [roomBookerId, setRoomBookerId] = useState(defaultHostId);
  const [roomSlot, setRoomSlot] = useState('02:00 PM - 04:00 PM');

  // Cab booking form
  const [riderId, setRiderId] = useState(defaultHostId);
  const [pickup, setPickup] = useState('Lightcircle Jaidev Vihar');
  const [destination, setDestination] = useState('OPTCL High Voltage Lab');
  const [cabTime, setCabTime] = useState('02:30 PM');
  const [vehicle, setVehicle] = useState('Toyota Innova Crysta (AC)');

  useEffect(() => {
    setRoomBookerId(defaultHostId);
    setRiderId(defaultHostId);
  }, [defaultHostId]);

  const resolveEmployeeName = (id?: string, fallbackName?: string) =>
    id ? employees.find((e) => e.id === id)?.fullName || fallbackName || id : fallbackName || '--';

  const canCreateBooking = can('travel_meetings', 'create');
  const availableEmployees =
    dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees;

  if (!can('travel_meetings', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/travel-meetings"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleBookRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateBooking) {
      showToast('error', 'You do not have permission to reserve conference rooms.', 'Access Denied');
      return;
    }
    if (!roomSlot.trim()) {
      showToast('error', 'Please specify a valid meeting time slot.', 'Validation Error');
      return;
    }
    const hostEmp = employees.find((x) => x.id === roomBookerId) || employees[0];
    setConferenceRooms((prev) =>
      prev.map((r) =>
        r.name === selectedRoomName
          ? {
              ...r,
              status: `Reserved (${roomSlot.trim()})`,
              bookedByEmployeeId: hostEmp?.id || roomBookerId,
              by: hostEmp?.fullName || roomBookerId,
            }
          : r
      )
    );
    showToast('success', `${selectedRoomName} reserved for ${hostEmp?.fullName || roomBookerId} (${roomSlot.trim()}).`, 'Boardroom Reserved');
    setIsRoomModalOpen(false);
  };

  const handleBookCab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateBooking) {
      showToast('error', 'You do not have permission to book corporate cabs.', 'Access Denied');
      return;
    }
    if (!pickup.trim() || !destination.trim() || !cabTime.trim()) {
      showToast('error', 'Please provide pickup location, drop location, and pickup time.', 'Validation Error');
      return;
    }
    const riderEmp = employees.find((x) => x.id === riderId) || employees[0];
    const newCab: CabBooking = {
      id: `CAB-${Date.now().toString().slice(-3)}`,
      employeeId: riderEmp?.id || riderId,
      rider: riderEmp?.fullName || riderId,
      route: `${pickup.trim()} → ${destination.trim()}`,
      vehicle,
      time: cabTime.trim(),
      status: 'Confirmed',
    };
    setCabBookings((prev) => [newCab, ...prev]);
    showToast('success', `Corporate cab #${newCab.id} confirmed for ${newCab.rider}.`, 'Fleet Dispatched');
    setIsCabModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              FACILITY & MOBILITY RESERVATIONS
            </span>
            <span className="text-xs text-slate-400">· Corporate Cabs & Boardrooms</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Car className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Travel Bookings & Conference Rooms
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Corporate fleet dispatch, airport transit, and audio-visual meeting room reservations
          </p>
        </div>

        {canCreateBooking && (
          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              onClick={() => setIsRoomModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              Reserve Room
            </button>
            <button
              onClick={() => setIsCabModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Book Corporate Cab
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Conference Rooms */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-500" />
              Conference Room Scheduler
            </h3>
            <span className="text-xs font-mono text-emerald-600 font-semibold">Smart AV Connected</span>
          </div>

          <div className="space-y-3">
            {conferenceRooms.map((room) => (
              <div
                key={room.name}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-start justify-between gap-3"
              >
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white">{room.name}</h4>
                  <div className="text-[11px] text-slate-500 mt-0.5">Capacity: {room.capacity} · {room.screen}</div>
                  <div className="text-[10px] text-slate-400 mt-1">Booked by: {resolveEmployeeName(room.bookedByEmployeeId, room.by)}</div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase inline-block ${
                      room.status === 'Available'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    {room.status.startsWith('Available') ? 'Available' : 'Reserved'}
                  </span>
                  <div className="text-[10px] font-mono text-slate-500 mt-1">{room.status}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Corporate Cabs */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Car className="w-4 h-4 text-blue-500" />
              Corporate Cab Transit Dispatch
            </h3>
            <span className="text-xs font-mono text-blue-500 font-semibold">Fleet Active</span>
          </div>

          <div className="space-y-3">
            {cabBookings.map((cab) => (
              <div
                key={cab.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                    {cab.id}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">{cab.status}</span>
                </div>
                <div className="font-bold text-slate-900 dark:text-white">{cab.route}</div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Passenger: {resolveEmployeeName(cab.employeeId, cab.rider)}</span>
                  <span className="font-mono">{cab.vehicle} · {cab.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Book Room Modal */}
      {isRoomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                Reserve Corporate Boardroom / Lab Hall
              </h3>
              <button
                onClick={() => setIsRoomModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBookRoom} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Boardroom / Conference Facility
                </label>
                <select
                  value={selectedRoomName}
                  onChange={(e) => setSelectedRoomName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {conferenceRooms.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.capacity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Organizer / Host
                </label>
                <select
                  value={roomBookerId}
                  onChange={(e) => setRoomBookerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {availableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Time Slot
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 02:00 PM - 03:30 PM"
                  value={roomSlot}
                  onChange={(e) => setRoomSlot(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRoomModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirm Reservation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Cab Modal */}
      {isCabModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Car className="w-4 h-4 text-emerald-500" />
                Book Corporate Cab / Airport Transfer
              </h3>
              <button
                onClick={() => setIsCabModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBookCab} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Passenger Staff
                </label>
                <select
                  value={riderId}
                  onChange={(e) => setRiderId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {availableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pickup Location
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lightcircle Jaidev Vihar"
                    value={pickup}
                    onChange={(e) => setPickup(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Drop Location
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kempegowda Airport (BLR)"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pickup Time
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 04:30 PM"
                    value={cabTime}
                    onChange={(e) => setCabTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={vehicle}
                    onChange={(e) => setVehicle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Toyota Innova Crysta (AC)">Toyota Innova Crysta (AC)</option>
                    <option value="Maruti Suzuki Ertiga (AC)">Maruti Suzuki Ertiga (AC)</option>
                    <option value="Sedan / Dzire (AC)">Executive Sedan (AC)</option>
                    <option value="Mahindra Bolero (Site Cargo)">Mahindra Bolero (Site Cargo)</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCabModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Car className="w-3.5 h-3.5" />
                  Dispatch Cab
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
