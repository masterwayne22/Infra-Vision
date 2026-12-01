import React, { useEffect, useState } from 'react';
import {
  Search,
  ShieldCheck,
  RotateCcw,
  Star,
  MapPin,
  Building2,
  ThumbsUp,
  History,
  CheckCircle2,
  Camera,
} from 'lucide-react';
import { CATEGORY_META, SEVERITY_META, STATUS_BADGE, fetchJSON, formatTimeAgo } from '../api';
import LifecycleStepper from './LifecycleStepper';

export default function TrackVerifyView({ complaints, selectedId, onSelectId, onUpdated }) {
  const [searchInput, setSearchInput] = useState(selectedId || '');
  const [activeComplaint, setActiveComplaint] = useState(null);
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (selectedId) {
      setSearchInput(selectedId);
      loadComplaint(selectedId);
    } else if (complaints.length > 0 && !activeComplaint) {
      const resolvedFirst = complaints.find((c) => c.status === 'RESOLVED') || complaints[0];
      setSearchInput(resolvedFirst.id);
      setActiveComplaint(resolvedFirst);
    }
  }, [selectedId, complaints]);

  async function loadComplaint(id) {
    if (!id) return;
    try {
      const data = await fetchJSON(`/api/complaints/${id.trim().toUpperCase()}`);
      setActiveComplaint(data);
      setMsg('');
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleVerify(isVerified) {
    if (!activeComplaint) return;
    setBusy(true);
    setMsg('');
    try {
      const updated = await fetchJSON(`/api/complaints/${activeComplaint.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verified: isVerified,
          citizen_name: activeComplaint.citizen_name,
          feedback: feedback.trim(),
          rating,
        }),
      });
      setActiveComplaint(updated);
      setFeedback('');
      if (onUpdated) onUpdated(updated);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpvote() {
    if (!activeComplaint) return;
    try {
      const updated = await fetchJSON(`/api/complaints/${activeComplaint.id}/upvote`, { method: 'POST' });
      setActiveComplaint(updated);
      if (onUpdated) onUpdated(updated);
    } catch {
      // ignore
    }
  }

  const sevMeta = activeComplaint ? SEVERITY_META[activeComplaint.severity] || SEVERITY_META.medium : null;
  const catMeta = activeComplaint ? CATEGORY_META[activeComplaint.category] || { label: activeComplaint.category } : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Sidebar: Search & Quick Ticket Picker */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Lookup by Complaint ID</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadComplaint(searchInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="CIVIC-2026-00122"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer"
            >
              Track
            </button>
          </form>
          {msg && <div className="text-xs text-rose-400">{msg}</div>}
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5 max-h-[600px] overflow-y-auto">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Recent Civic Complaints ({complaints.length})
          </div>
          {complaints.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setSearchInput(c.id);
                setActiveComplaint(c);
                if (onSelectId) onSelectId(c.id);
              }}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                activeComplaint?.id === c.id
                  ? 'bg-blue-600/15 border-blue-500/60'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-blue-300">{c.id}</span>
                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${STATUS_BADGE[c.status]}`}>
                  {c.status}
                </span>
              </div>
              <div className="text-sm font-medium text-white mt-1 line-clamp-1">{c.title}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-between">
                <span className="truncate">{c.ward_zone}</span>
                <span className="shrink-0 ml-2">{formatTimeAgo(c.created_at)}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right Detail: Lifecycle + Evidence + Citizen Verification + Audit Trail */}
      <div className="lg:col-span-8">
        {activeComplaint ? (
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-blue-400">{activeComplaint.id}</span>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${STATUS_BADGE[activeComplaint.status]}`}>
                    {activeComplaint.status}
                  </span>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${sevMeta.badge}`}>
                    {sevMeta.label} ({activeComplaint.severity_score}/100)
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mt-2">{activeComplaint.title}</h2>
                {activeComplaint.description && (
                  <p className="text-sm text-slate-300 mt-1">{activeComplaint.description}</p>
                )}
              </div>

              <button
                onClick={handleUpvote}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ThumbsUp className="w-3.5 h-3.5 text-blue-400" /> Support ({activeComplaint.upvotes})
              </button>
            </div>

            {/* 5-Stage Lifecycle Stepper */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
                Complaint Lifecycle (End-to-End Accountability)
              </div>
              <LifecycleStepper status={activeComplaint.status} />
            </div>

            {/* Citizen Verification Callout (when RESOLVED) */}
            {activeComplaint.status === 'RESOLVED' && (
              <div className="bg-gradient-to-br from-teal-950/60 to-slate-900 border border-teal-500/50 rounded-2xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-6 h-6 text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Authority Marked This Resolved — Citizen Verification Required
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Inspect the repair closure proof photo below. Confirm if the problem is genuinely fixed to close this ticket, or reopen it if the repair is incomplete.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-300 mr-1">Quality Rating:</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            n <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Optional verification comment (e.g., Road patched cleanly)..."
                    className="flex-1 min-w-[220px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    disabled={busy}
                    onClick={() => handleVerify(true)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Verify & Close Complaint
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleVerify(false)}
                    className="px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> Not Fixed — Reopen Issue
                  </button>
                </div>
              </div>
            )}

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-slate-400">GIS Address & Zone</div>
                  <div className="text-sm font-medium text-white mt-0.5">{activeComplaint.address}</div>
                  <div className="text-blue-300 mt-1">{activeComplaint.ward_zone}</div>
                </div>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-slate-400">Assigned Department & Crew</div>
                  <div className="text-sm font-medium text-white mt-0.5">{activeComplaint.department_name}</div>
                  <div className="text-slate-300 mt-1">
                    {activeComplaint.assigned_crew} • Category: {catMeta.label}
                  </div>
                </div>
              </div>
            </div>

            {/* Photo Evidence Comparison */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" /> Photo Evidence & Repair Proof Trail
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-1.5 text-[11px] font-semibold bg-slate-900 text-slate-300 border-b border-slate-800">
                    1. Citizen Reported Photo
                  </div>
                  <img
                    src={activeComplaint.photo_url}
                    alt="Original issue"
                    className="w-full h-44 object-cover"
                  />
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-1.5 text-[11px] font-semibold bg-slate-900 text-cyan-300 border-b border-slate-800">
                    2. AI Detection Overlay
                  </div>
                  <img
                    src={activeComplaint.annotated_photo_url || activeComplaint.photo_url}
                    alt="AI annotated"
                    className="w-full h-44 object-cover"
                  />
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-1.5 text-[11px] font-semibold bg-slate-900 text-emerald-300 border-b border-slate-800">
                    3. Authority Repair Proof
                  </div>
                  {activeComplaint.repair_proof_url ? (
                    <img
                      src={activeComplaint.repair_proof_url}
                      alt="Repair proof"
                      className="w-full h-44 object-cover"
                    />
                  ) : (
                    <div className="w-full h-44 flex items-center justify-center text-xs text-slate-500 px-4 text-center">
                      Awaiting authority repair closure photo...
                    </div>
                  )}
                </div>
              </div>
              {activeComplaint.repair_notes && (
                <div className="mt-2 text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-500/25 rounded-lg px-3 py-2">
                  <span className="font-semibold">Repair Note:</span> {activeComplaint.repair_notes}
                </div>
              )}
              {activeComplaint.citizen_feedback && (
                <div className="mt-2 text-xs text-blue-200 bg-blue-950/30 border border-blue-500/25 rounded-lg px-3 py-2">
                  <span className="font-semibold">Citizen Feedback:</span> {activeComplaint.citizen_feedback}
                </div>
              )}
            </div>

            {/* Transparent Audit Trail */}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" /> Transparent Audit Trail
              </div>
              <div className="space-y-2.5">
                {(activeComplaint.audit_trail || []).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3"
                  >
                    <div className="w-2 h-2 rounded-full bg-blue-400 mt-1.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {entry.step_status}{' '}
                          <span className="font-normal text-slate-400">
                            • {entry.actor_role} ({entry.actor_name})
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(entry.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{entry.notes}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-sm">
            Select a complaint or enter a Complaint ID to view live tracking and citizen verification.
          </div>
        )}
      </div>
    </div>
  );
}
