import React, { useMemo, useState } from 'react';
import {
  Building2,
  AlertOctagon,
  Clock,
  CheckCircle2,
  Wrench,
  Upload,
  Search,
  BarChart3,
  ArrowRight,
  X,
  Sparkles,
} from 'lucide-react';
import { CATEGORY_META, SEVERITY_META, STATUS_BADGE, fetchJSON, formatTimeAgo } from '../api';

export default function AuthorityDashboardView({
  complaints,
  departments,
  analytics,
  onUpdated,
  onOpenTrack,
}) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [proofModalComplaint, setProofModalComplaint] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [useSampleProof, setUseSampleProof] = useState(true);
  const [repairNotes, setRepairNotes] = useState('Damaged section repaired, compacted, and inspected by field team.');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (deptFilter !== 'ALL' && c.department_id !== deptFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !c.id.toLowerCase().includes(q) &&
          !c.title.toLowerCase().includes(q) &&
          !c.address.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [complaints, deptFilter, statusFilter, search]);

  async function advanceStatus(c, nextStatus) {
    setBusyId(c.id);
    setError('');
    try {
      const updated = await fetchJSON(`/api/complaints/${c.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          assigned_crew: c.assigned_crew,
          actor_name: 'Municipal Operations Desk',
          notes:
            nextStatus === 'ASSIGNED'
              ? `Dispatched to ${c.assigned_crew} under ${c.department_name}.`
              : `Field team arrived on site and started active repair.`,
        }),
      });
      if (onUpdated) onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function submitRepairProof(e) {
    e.preventDefault();
    if (!proofModalComplaint) return;
    setBusyId(proofModalComplaint.id);
    setError('');
    try {
      const form = new FormData();
      form.append('repair_notes', repairNotes.trim());
      form.append('actor_name', proofModalComplaint.assigned_crew || 'Field Engineering Unit');
      if (proofFile) {
        form.append('file', proofFile);
        form.append('use_sample_proof', 'false');
      } else {
        form.append('use_sample_proof', String(useSampleProof));
      }

      const updated = await fetchJSON(`/api/complaints/${proofModalComplaint.id}/repair-proof`, {
        method: 'POST',
        body: form,
      });
      setProofModalComplaint(null);
      setProofFile(null);
      if (onUpdated) onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center justify-between">
            Total Civic Reports
            <Building2 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            {analytics?.total_complaints ?? complaints.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Auto-routed via AI + GIS</div>
        </div>

        <div className="bg-slate-900/85 border border-red-500/30 rounded-2xl p-4">
          <div className="text-xs text-red-300 flex items-center justify-between">
            Critical / High Priority Open
            <AlertOctagon className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">{analytics?.critical_open ?? 0}</div>
          <div className="text-[11px] text-red-300/80 mt-1">Red alert markers on map</div>
        </div>

        <div className="bg-slate-900/85 border border-amber-500/30 rounded-2xl p-4">
          <div className="text-xs text-amber-300 flex items-center justify-between">
            Active Field Queue
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">{analytics?.in_progress_count ?? 0}</div>
          <div className="text-[11px] text-amber-300/80 mt-1">Received / Assigned / In Progress</div>
        </div>

        <div className="bg-slate-900/85 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-xs text-emerald-300 flex items-center justify-between">
            Resolved & Citizen Verified
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            {analytics?.resolved_or_verified ?? 0}
            <span className="text-xs font-normal text-slate-400 ml-2">
              ({analytics?.citizen_verified_count ?? 0} verified)
            </span>
          </div>
          <div className="text-[11px] text-emerald-300/80 mt-1">Closed with photo proof</div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/15 border border-red-500/40 text-red-200 px-4 py-2.5 rounded-xl text-xs">
          {error}
        </div>
      )}

      {/* Department Performance Scorecard */}
      {analytics?.departments && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-400" />
              Department Accountability & Response Performance
            </h3>
            <span className="text-xs text-slate-400">Click any department to filter queue</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {analytics.departments.map((d) => (
              <button
                key={d.id}
                onClick={() => setDeptFilter(deptFilter === d.id ? 'ALL' : d.id)}
                className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                  deptFilter === d.id
                    ? 'bg-blue-600/15 border-blue-500'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-blue-300">{d.short_code}</span>
                  <span className="text-xs font-semibold text-emerald-300">{d.resolution_rate_pct}%</span>
                </div>
                <div className="text-xs font-semibold text-white mt-1 line-clamp-1">{d.name}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Open: <span className="text-amber-300 font-semibold">{d.open_count}</span> • Resolved:{' '}
                  <span className="text-emerald-300 font-semibold">{d.resolved_count}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${d.resolution_rate_pct}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filter Toolbar & Complaint Queue */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Authority Work Queue ({filtered.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, title, address..."
                className="bg-slate-950 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.short_code} — {d.name.split('-')[0].trim()}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="RECEIVED">RECEIVED</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="IN PROGRESS">IN PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CITIZEN VERIFIED">CITIZEN VERIFIED</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {filtered.map((c) => {
            const sevMeta = SEVERITY_META[c.severity] || SEVERITY_META.medium;
            const catMeta = CATEGORY_META[c.category] || { label: c.category };
            const isBusy = busyId === c.id;

            return (
              <div
                key={c.id}
                className="bg-slate-950/75 border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <img
                    src={c.annotated_photo_url || c.photo_url}
                    alt={c.title}
                    className="w-20 h-20 rounded-xl object-cover border border-slate-800 shrink-0 bg-black"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-400">{c.id}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${STATUS_BADGE[c.status]}`}>
                        {c.status}
                      </span>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${sevMeta.badge}`}>
                        {sevMeta.label} ({c.severity_score}/100)
                      </span>
                      <span className="text-[11px] text-slate-400">{formatTimeAgo(c.created_at)}</span>
                    </div>
                    <h4 className="text-sm font-bold text-white mt-1 truncate">{c.title}</h4>
                    <div className="text-xs text-slate-400 mt-0.5 truncate">
                      {c.address} • <span className="text-slate-300">{c.department_name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Category: {catMeta.label} • Crew: {c.assigned_crew} • Upvotes: {c.upvotes}
                    </div>
                  </div>
                </div>

                {/* Workflow Action Controls */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {c.status === 'RECEIVED' && (
                    <button
                      disabled={isBusy}
                      onClick={() => advanceStatus(c, 'ASSIGNED')}
                      className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      Assign Crew <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {c.status === 'ASSIGNED' && (
                    <button
                      disabled={isBusy}
                      onClick={() => advanceStatus(c, 'IN PROGRESS')}
                      className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" /> Start Work (In Progress)
                    </button>
                  )}

                  {(c.status === 'IN PROGRESS' || c.status === 'ASSIGNED' || c.status === 'RECEIVED') && (
                    <button
                      disabled={isBusy}
                      onClick={() => {
                        setProofModalComplaint(c);
                        setProofFile(null);
                        setUseSampleProof(true);
                      }}
                      className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Upload Repair Proof
                    </button>
                  )}

                  <button
                    onClick={() => onOpenTrack(c.id)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Inspect Trail
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Repair Proof Upload Modal */}
      {proofModalComplaint && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitRepairProof}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-xs text-teal-400 font-bold">{proofModalComplaint.id}</span>
                <h3 className="text-lg font-bold text-white">Upload Repair & Closure Proof</h3>
                <p className="text-xs text-slate-400 mt-0.5">{proofModalComplaint.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalComplaint(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-teal-500 rounded-xl p-4 cursor-pointer bg-slate-950/60">
              <Upload className="w-6 h-6 text-teal-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-200">
                {proofFile ? proofFile.name : 'Upload after-repair site photo (optional for demo)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setProofFile(f);
                  if (f) setUseSampleProof(false);
                }}
                className="hidden"
              />
            </label>

            {!proofFile && (
              <label className="flex items-center gap-2 text-xs text-teal-300 bg-teal-950/30 border border-teal-500/30 rounded-xl px-3 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSampleProof}
                  onChange={(e) => setUseSampleProof(e.target.checked)}
                />
                <Sparkles className="w-3.5 h-3.5" />
                Use generated Repaired Site Proof photo for instant demo
              </label>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">Field Engineer Closure Notes</label>
              <textarea
                rows={3}
                value={repairNotes}
                onChange={(e) => setRepairNotes(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProofModalComplaint(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === proofModalComplaint.id}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                Mark RESOLVED & Notify Citizen
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
