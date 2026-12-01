import React, { useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Camera,
  ClipboardCheck,
  Building2,
  Users,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { fetchJSON } from './api';
import MapMonitoringView from './components/MapMonitoringView';
import CitizenReportView from './components/CitizenReportView';
import TrackVerifyView from './components/TrackVerifyView';
import AuthorityDashboardView from './components/AuthorityDashboardView';
import TeamArchitectureModal from './components/TeamArchitectureModal';

const TABS = [
  { id: 'map', label: 'Map & Monitoring', icon: MapIcon },
  { id: 'report', label: 'Report Issue (Citizen)', icon: Camera },
  { id: 'track', label: 'Track & Verify', icon: ClipboardCheck },
  { id: 'authority', label: 'Authority Dashboard', icon: Building2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('map');
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [teamOpen, setTeamOpen] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [cData, dData, aData] = await Promise.all([
        fetchJSON('/api/complaints'),
        fetchJSON('/api/departments'),
        fetchJSON('/api/analytics'),
      ]);
      setComplaints(cData);
      setDepartments(dData);
      setAnalytics(aData);
    } catch (err) {
      console.error('Failed to load INFRAVISION data:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function handleDataMutation(updatedOrCreated) {
    loadAll();
    if (updatedOrCreated?.id) {
      setSelectedComplaintId(updatedOrCreated.id);
    }
  }

  function handleOpenTrack(id) {
    setSelectedComplaintId(id);
    setActiveTab('track');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Command Header */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-600/25 font-black text-white text-lg">
              IV
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">INFRAVISION</h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300">
                  <Radio className="w-3 h-3 animate-pulse" /> AI + GIS LIVE
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                “Report it once, route it correctly, track it till resolved.”
              </p>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 border border-slate-800 p-1 rounded-xl">
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={loadAll}
              title="Refresh live data"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button
              onClick={() => setTeamOpen(true)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden md:inline">Team & Stack</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'map' && (
          <MapMonitoringView
            complaints={complaints}
            analytics={analytics}
            onOpenTrack={handleOpenTrack}
          />
        )}

        {activeTab === 'report' && (
          <CitizenReportView
            onCreated={handleDataMutation}
            onTrackComplaint={handleOpenTrack}
          />
        )}

        {activeTab === 'track' && (
          <TrackVerifyView
            complaints={complaints}
            selectedId={selectedComplaintId}
            onSelectId={setSelectedComplaintId}
            onUpdated={handleDataMutation}
          />
        )}

        {activeTab === 'authority' && (
          <AuthorityDashboardView
            complaints={complaints}
            departments={departments}
            analytics={analytics}
            onUpdated={handleDataMutation}
            onOpenTrack={handleOpenTrack}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/90 py-3 px-6 text-center text-[11px] text-slate-500">
        INFRAVISION — Smart Civic Infrastructure Reporting & Monitoring Platform • FastAPI + OpenCV/YOLO + OpenStreetMap GIS + React
      </footer>

      <TeamArchitectureModal open={teamOpen} onClose={() => setTeamOpen(false)} />
    </div>
  );
}
