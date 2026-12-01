import React from 'react';
import { X, Users, Layers, Cpu, Database, MapPin, ShieldCheck } from 'lucide-react';
import { TEAM_MEMBERS } from '../api';

export default function TeamArchitectureModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-6 space-y-6 shadow-2xl my-8">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              CivicTech / Smart Cities / AI + GIS
            </span>
            <h2 className="text-xl font-bold text-white mt-0.5">
              INFRAVISION — Architecture & Project Team
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              “Report it once, route it correctly, track it till resolved.”
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Architecture Flow (Slide 8) */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-cyan-400" /> System Architecture & Technology Stack
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
            <span className="px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-200 border border-blue-500/30">
              Citizen App (React)
            </span>
            <span className="text-slate-500">↔</span>
            <span className="px-3 py-1.5 rounded-lg bg-indigo-500/20 text-indigo-200 border border-indigo-500/30">
              API Backend (Python FastAPI)
            </span>
            <span className="text-slate-500">↔</span>
            <span className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-500/30">
              AI / GIS (YOLO + OpenCV + OSM)
            </span>
            <span className="text-slate-500">↔</span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
              Database (Spatial / PostGIS)
            </span>
            <span className="text-slate-500">↔</span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-500/30">
              Authority Dashboard
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" /> AI / Computer Vision
              </div>
              <p className="text-slate-400 mt-1">
                OpenCV structural defect detector + YOLOv8 hook for road damage, potholes, cracks, water leaks, and waste.
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <div className="font-semibold text-rose-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Maps & GIS Routing
              </div>
              <p className="text-slate-400 mt-1">
                OpenStreetMap tiles, Nominatim reverse geocoding, ward mapping, duplicate detection & hotspot clustering.
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Closure
              </div>
              <p className="text-slate-400 mt-1">
                5-stage lifecycle with repair closure proof and mandatory citizen verification audit trail.
              </p>
            </div>
          </div>
        </div>

        {/* Team Members (Slide 2) */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-blue-400" /> Team Members
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {TEAM_MEMBERS.map((m) => (
              <div
                key={m.id}
                className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between"
              >
                <span className="text-xs font-bold text-white">{m.name}</span>
                <span className="font-mono text-xs text-blue-300 bg-blue-500/10 border border-blue-500/30 px-2 py-0.5 rounded">
                  {m.id}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
