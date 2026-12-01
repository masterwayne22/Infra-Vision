import React, { useMemo, useState } from 'react';
import {
  Map as MapIcon,
  Flame,
  Filter,
  X,
  ArrowUpRight,
  MapPin,
  Building2,
  ShieldAlert,
} from 'lucide-react';
import { CATEGORY_META, SEVERITY_META, STATUS_BADGE, formatTimeAgo } from '../api';
import CivicMap from './CivicMap';
import LifecycleStepper from './LifecycleStepper';

export default function MapMonitoringView({ complaints, analytics, onOpenTrack }) {
  const [selectedComplaint, setSelectedComplaint] = useState(complaints[0] || null);
  const [colorFilter, setColorFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showHotspots, setShowHotspots] = useState(true);

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (colorFilter !== 'ALL' && c.map_color !== colorFilter) return false;
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      return true;
    });
  }, [complaints, colorFilter, categoryFilter]);

  const counts = useMemo(() => {
    return {
      red: complaints.filter((c) => c.map_color === 'red').length,
      orange: complaints.filter((c) => c.map_color === 'orange').length,
      green: complaints.filter((c) => c.map_color === 'green').length,
    };
  }, [complaints]);

  const hotspots = analytics?.hotspots || [];

  return (
    <div className="space-y-4">
      {/* Legend & Filter Bar (Slide 10 Map & Monitoring View) */}
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white mr-2">
            <MapIcon className="w-4 h-4 text-blue-400" />
            Live GIS Monitoring (OpenStreetMap)
          </div>

          <button
            onClick={() => setColorFilter(colorFilter === 'red' ? 'ALL' : 'red')}
            className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
              colorFilter === 'red'
                ? 'bg-red-500/25 border-red-400 text-red-200'
                : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            Red — High / Critical ({counts.red})
          </button>

          <button
            onClick={() => setColorFilter(colorFilter === 'orange' ? 'ALL' : 'orange')}
            className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
              colorFilter === 'orange'
                ? 'bg-orange-500/25 border-orange-400 text-orange-200'
                : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
            Orange — Reported / In Progress ({counts.orange})
          </button>

          <button
            onClick={() => setColorFilter(colorFilter === 'green' ? 'ALL' : 'green')}
            className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
              colorFilter === 'green'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Green — Resolved & Verified ({counts.green})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-slate-900">All Issue Categories</option>
              {Object.entries(CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k} className="bg-slate-900">
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setShowHotspots(!showHotspots)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              showHotspots
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Hotspot Clusters ({hotspots.length})
          </button>
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={selectedComplaint ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <CivicMap
            complaints={filtered}
            hotspots={hotspots}
            showHotspots={showHotspots}
            selectedId={selectedComplaint?.id}
            onSelectComplaint={(c) => setSelectedComplaint(c)}
            heightClass="h-[560px]"
          />
        </div>

        {selectedComplaint && (
          <div className="lg:col-span-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-4 max-h-[560px] overflow-y-auto">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-400">{selectedComplaint.id}</span>
                  <h3 className="text-base font-bold text-white mt-0.5">{selectedComplaint.title}</h3>
                </div>
                <button
                  onClick={() => setSelectedComplaint(null)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${STATUS_BADGE[selectedComplaint.status]}`}>
                  {selectedComplaint.status}
                </span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                    SEVERITY_META[selectedComplaint.severity]?.badge
                  }`}
                >
                  {selectedComplaint.severity.toUpperCase()} ({selectedComplaint.severity_score}/100)
                </span>
                <span className="px-2 py-0.5 text-[11px] rounded bg-slate-800 text-slate-300">
                  {formatTimeAgo(selectedComplaint.created_at)}
                </span>
              </div>

              <img
                src={selectedComplaint.annotated_photo_url || selectedComplaint.photo_url}
                alt={selectedComplaint.title}
                className="w-full h-44 object-cover rounded-xl border border-slate-800 bg-black"
              />

              <LifecycleStepper status={selectedComplaint.status} compact />

              <div className="space-y-2 text-xs bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-200 font-medium">{selectedComplaint.address}</div>
                    <div className="text-blue-300 text-[11px]">{selectedComplaint.ward_zone}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-1 border-t border-slate-800/80">
                  <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-200 font-medium">{selectedComplaint.department_name}</div>
                    <div className="text-slate-400 text-[11px]">Crew: {selectedComplaint.assigned_crew}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-1 border-t border-slate-800/80">
                  <ShieldAlert className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                  <div className="text-slate-300">
                    AI Confidence: <span className="text-white font-semibold">{Math.round(selectedComplaint.ai_confidence * 100)}%</span>{' '}
                    • {selectedComplaint.ai_analysis?.reasoning}
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={() => onOpenTrack(selectedComplaint.id)}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Open Full Lifecycle & Proof Verification <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Identified Problem Clusters Row */}
      {hotspots.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-400" />
            GIS Spatial Hotspots — Prioritized Field Work Clusters
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {hotspots.slice(0, 3).map((hs) => (
              <div
                key={hs.cluster_id}
                className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-rose-300">
                    {hs.cluster_id} • {hs.ward_zone}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    {hs.issue_count} open issue(s) • {hs.critical_count} critical/high
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {hs.complaint_ids.join(', ')}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-bold text-white">{hs.avg_severity_score}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Avg Sev</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
