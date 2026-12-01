import React, { useEffect, useState } from 'react';
import {
  Camera,
  Cpu,
  MapPin,
  Navigation,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Upload,
  ThumbsUp,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { CATEGORY_META, SEVERITY_META, fetchJSON } from '../api';
import CivicMap from './CivicMap';

export default function CitizenReportView({ onCreated, onTrackComplaint }) {
  const [samples, setSamples] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedSampleKey, setSelectedSampleKey] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [lat, setLat] = useState(23.2348);
  const [lng, setLng] = useState(77.4362);
  const [gpsStatus, setGpsStatus] = useState('Default Smart City Sector (click map or Use GPS)');
  const [gisInfo, setGisInfo] = useState(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryOverride, setCategoryOverride] = useState('');
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchJSON('/api/samples').then(setSamples).catch(() => {});
    refreshGis(lat, lng, categoryOverride || 'pothole', 'high');
  }, []);

  async function refreshGis(nextLat, nextLng, cat, sev) {
    try {
      const data = await fetchJSON(
        `/api/gis/reverse?lat=${nextLat}&lng=${nextLng}&category=${cat}&severity=${sev}`
      );
      setGisInfo(data);
    } catch {
      // ignore transient error
    }
  }

  async function runAiPreview({ fileObj, sampleKey, catHint, nextLat, nextLng }) {
    setAnalyzing(true);
    setError('');
    try {
      const form = new FormData();
      if (fileObj) form.append('file', fileObj);
      if (sampleKey) form.append('sample_key', sampleKey);
      if (catHint) form.append('category_hint', catHint);
      form.append('latitude', String(nextLat ?? lat));
      form.append('longitude', String(nextLng ?? lng));

      const res = await fetchJSON('/api/analyze-preview', {
        method: 'POST',
        body: form,
      });
      setPreviewData(res);
      setCategoryOverride(res.ai.detected_category);
      setGisInfo({
        ...res.gis,
        authority: res.authority,
        nearby_duplicates: res.nearby_duplicates,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setSelectedSampleKey('');
    setSubmittedTicket(null);
    if (!title) {
      setTitle('Road / Civic Infrastructure Issue Reported');
    }
    runAiPreview({ fileObj: file, catHint: categoryOverride });
  }

  function handleSamplePick(sample) {
    setSelectedFile(null);
    setSelectedSampleKey(sample.key);
    setSubmittedTicket(null);
    setLat(sample.lat);
    setLng(sample.lng);
    setTitle(sample.default_title);
    setGpsStatus(`Sample Location: ${sample.label}`);
    runAiPreview({
      sampleKey: sample.key,
      catHint: sample.category,
      nextLat: sample.lat,
      nextLng: sample.lng,
    });
  }

  function handleUseMyGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Browser geolocation unavailable — click on map instead.');
      return;
    }
    setGpsStatus('Acquiring GPS lock...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setGpsStatus(`Live GPS Locked (±${Math.round(pos.coords.accuracy)}m)`);
        const activeCat = categoryOverride || previewData?.ai?.detected_category || 'pothole';
        const activeSev = previewData?.ai?.severity || 'high';
        refreshGis(nextLat, nextLng, activeCat, activeSev);
      },
      () => {
        setGpsStatus('GPS permission denied — drag or click pin on OpenStreetMap.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  function handleMapPick(nextLat, nextLng) {
    const rLat = Number(nextLat.toFixed(6));
    const rLng = Number(nextLng.toFixed(6));
    setLat(rLat);
    setLng(rLng);
    setGpsStatus('Custom pin placed on OpenStreetMap');
    const activeCat = categoryOverride || previewData?.ai?.detected_category || 'pothole';
    const activeSev = previewData?.ai?.severity || 'high';
    refreshGis(rLat, rLng, activeCat, activeSev);
  }

  function handleCategoryChange(newCat) {
    setCategoryOverride(newCat);
    if (selectedFile || selectedSampleKey) {
      runAiPreview({
        fileObj: selectedFile,
        sampleKey: selectedSampleKey,
        catHint: newCat,
      });
    } else {
      refreshGis(lat, lng, newCat, 'high');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedFile && !selectedSampleKey) {
      setError('Please capture/upload a photo or choose a sample civic photo first.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a short issue title.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const form = new FormData();
      form.append('title', title.trim());
      form.append('description', description.trim());
      if (categoryOverride) form.append('category_override', categoryOverride);
      form.append('latitude', String(lat));
      form.append('longitude', String(lng));
      if (gisInfo?.address) form.append('address_override', gisInfo.address);
      form.append('citizen_name', citizenName.trim() || 'Citizen Reporter');
      form.append('citizen_phone', citizenPhone.trim());

      if (selectedFile) {
        form.append('file', selectedFile);
      } else if (previewData?.photo_url) {
        form.append('existing_photo_url', previewData.photo_url);
      } else {
        form.append('sample_key', selectedSampleKey);
      }

      const created = await fetchJSON('/api/complaints', { method: 'POST', body: form });
      setSubmittedTicket(created);
      if (onCreated) onCreated(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvoteDuplicate(dupId) {
    try {
      const updated = await fetchJSON(`/api/complaints/${dupId}/upvote`, { method: 'POST' });
      if (onCreated) onCreated(updated);
      onTrackComplaint(dupId);
    } catch (err) {
      setError(err.message);
    }
  }

  if (submittedTicket) {
    const sevMeta = SEVERITY_META[submittedTicket.severity] || SEVERITY_META.medium;
    return (
      <div className="max-w-4xl mx-auto bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
            </div>
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-emerald-400">
                Complaint Registered & Auto-Routed
              </span>
              <h2 className="text-2xl font-bold text-white mt-0.5">{submittedTicket.id}</h2>
              <p className="text-sm text-slate-300 mt-1">{submittedTicket.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onTrackComplaint(submittedTicket.id)}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              Track Live Status <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setSubmittedTicket(null);
                setSelectedFile(null);
                setSelectedSampleKey('');
                setPreviewData(null);
                setTitle('');
                setDescription('');
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium cursor-pointer"
            >
              Report Another
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">AI Classification & Severity</div>
            <div className="text-base font-semibold text-white mt-1">
              {CATEGORY_META[submittedTicket.category]?.label || submittedTicket.category}
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${sevMeta.badge}`}>
                {sevMeta.label} ({submittedTicket.severity_score}/100)
              </span>
              <span className="text-xs text-slate-400">
                {Math.round(submittedTicket.ai_confidence * 100)}% confidence
              </span>
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">GIS Location & Zone</div>
            <div className="text-sm font-medium text-white mt-1 line-clamp-2">{submittedTicket.address}</div>
            <div className="text-xs text-blue-300 mt-1.5">{submittedTicket.ward_zone}</div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Routed Responsible Authority</div>
            <div className="text-sm font-semibold text-white mt-1">{submittedTicket.department_name}</div>
            <div className="text-xs text-slate-400 mt-1.5">Crew: {submittedTicket.assigned_crew}</div>
          </div>
        </div>

        {submittedTicket.annotated_photo_url && (
          <div className="mt-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              AI Computer Vision Detection Output
            </div>
            <img
              src={submittedTicket.annotated_photo_url}
              alt="AI annotated defect"
              className="w-full max-h-80 object-contain rounded-xl border border-slate-800 bg-black"
            />
          </div>
        )}
      </div>
    );
  }

  const ai = previewData?.ai;
  const auth = gisInfo?.authority;
  const duplicates = gisInfo?.nearby_duplicates || [];

  return (
    <div className="space-y-6">
      {/* Slide 7 Pipeline Strip */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-400" />
              Citizen Issue Reporting — AI + GIS Pipeline
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              PHOTO → AI DETECTION → SEVERITY → GPS → GIS → AUTHORITY
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs flex-wrap">
            {[
              { label: '1. Photo', active: Boolean(selectedFile || selectedSampleKey) },
              { label: '2. AI Vision', active: Boolean(ai) },
              { label: '3. GPS + GIS', active: Boolean(gisInfo) },
              { label: '4. Authority Routed', active: Boolean(auth) },
            ].map((step, i) => (
              <span
                key={step.label}
                className={`px-2.5 py-1 rounded-full border font-medium ${
                  step.active
                    ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
                    : 'bg-slate-800/70 border-slate-700 text-slate-400'
                }`}
              >
                {step.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/15 border border-red-500/40 text-red-200 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Photo + AI Vision + Details */}
        <div className="lg:col-span-6 space-y-5">
          {/* Step 1: Upload or Sample */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-400" />
                Step 1: Capture / Upload Issue Photo
              </h3>
              <span className="text-[11px] text-slate-400">Supports road damage, water, waste, lights</span>
            </div>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-blue-500/60 bg-slate-950/60 rounded-xl p-5 cursor-pointer transition">
              <Camera className="w-8 h-8 text-blue-400 mb-2" />
              <span className="text-sm font-medium text-slate-200">
                {selectedFile ? selectedFile.name : 'Click to upload photo or open camera'}
              </span>
              <span className="text-xs text-slate-500 mt-1">JPG, PNG — analyzed instantly by OpenCV + YOLO engine</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Or test immediately with 1-click Civic Sample Photos:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {samples.map((s) => (
                  <button
                    type="button"
                    key={s.key}
                    onClick={() => handleSamplePick(s)}
                    className={`group text-left rounded-xl border p-1.5 transition cursor-pointer ${
                      selectedSampleKey === s.key
                        ? 'border-blue-500 bg-blue-500/15'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={s.image_url}
                      alt={s.label}
                      className="w-full h-14 object-cover rounded-lg mb-1"
                    />
                    <div className="text-[11px] font-medium text-slate-200 leading-tight truncate">
                      {s.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2: Live AI Computer Vision Output */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                Step 2: AI Detection & Severity Estimation
              </h3>
              {analyzing && (
                <span className="text-xs text-cyan-300 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running CV...
                </span>
              )}
            </div>

            {ai ? (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black">
                  <img
                    src={ai.annotated_photo_url}
                    alt="AI detection bounding boxes"
                    className="w-full max-h-64 object-contain"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">Detected Type</div>
                    <div className="text-xs font-bold text-white mt-0.5">{ai.category_label}</div>
                    <div className="text-[11px] text-cyan-300 mt-1">{Math.round(ai.confidence * 100)}% confidence</div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">Severity Score</div>
                    <div className="text-base font-bold text-white mt-0.5">{ai.severity_score}/100</div>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded border ${
                        SEVERITY_META[ai.severity]?.badge
                      }`}
                    >
                      {ai.severity}
                    </span>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">Defect Metrics</div>
                    <div className="text-xs font-semibold text-white mt-0.5">Area: {ai.damage_area_pct}%</div>
                    <div className="text-[11px] text-slate-400 mt-1">Edges: {ai.edge_density_pct}%</div>
                  </div>
                </div>
                <p className="text-xs text-slate-400 bg-slate-950/50 rounded-lg px-3 py-2 border border-slate-800/80">
                  {ai.reasoning}
                </p>
              </div>
            ) : (
              <div className="text-center py-8 text-xs text-slate-500 border border-slate-800/70 rounded-xl bg-slate-950/40">
                Upload a photo or select a sample above to view real-time OpenCV bounding-box detection & severity scoring.
              </div>
            )}
          </div>

          {/* Step 3: Issue Description */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Complaint Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Issue Category</label>
                <select
                  value={categoryOverride}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Auto-detect via AI</option>
                  {Object.entries(CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Your Name (optional)</label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="e.g., Vishakha Ojha"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Issue Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Deep pothole near school crossing"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Additional Notes</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe traffic hazard, landmark, or urgency..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Right Column: GPS + GIS Map + Authority Routing + Submit */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-400" />
                Step 3: GPS Location & GIS Address (OpenStreetMap)
              </h3>
              <button
                type="button"
                onClick={handleUseMyGps}
                className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" /> Capture My GPS
              </button>
            </div>

            <CivicMap
              pickerMode
              pickerPosition={{ lat, lng }}
              onPickLocation={handleMapPick}
              heightClass="h-[300px]"
            />

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-slate-400">Coordinates</div>
                <div className="font-mono text-white mt-0.5">
                  {lat.toFixed(5)}, {lng.toFixed(5)}
                </div>
                <div className="text-[11px] text-blue-300 mt-1">{gpsStatus}</div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-slate-400">GIS Ward / Zone</div>
                <div className="font-medium text-white mt-0.5">
                  {gisInfo?.ward_zone || 'Resolving zone...'}
                </div>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
              <div className="text-xs text-slate-400">Reverse-Geocoded Street Address</div>
              <div className="text-sm text-white font-medium mt-0.5">
                {gisInfo?.address || 'Resolving OpenStreetMap address...'}
              </div>
            </div>
          </div>

          {/* Step 4: Auto Authority Mapping Preview */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              Step 4: Automated Authority Routing
            </h3>
            {auth ? (
              <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-emerald-200">{auth.department_name}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-xs font-mono">
                    {auth.short_code}
                  </span>
                </div>
                <div className="text-xs text-slate-300">
                  Head Officer: <span className="font-medium text-white">{auth.head_officer}</span> • Field Crew:{' '}
                  <span className="font-medium text-white">{auth.assigned_crew}</span>
                </div>
                <div className="text-xs text-emerald-300/90">
                  SLA Target: <span className="font-semibold">{auth.sla_hours} hours</span> • {auth.routing_reason}
                </div>
              </div>
            ) : null}

            {/* Duplicate Detection (Future Scope Slide 12) */}
            {duplicates.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase">
                  <AlertTriangle className="w-4 h-4" />
                  Duplicate Complaint Alert (within 65m)
                </div>
                <p className="text-xs text-slate-300">
                  An open ticket already exists nearby: <span className="font-semibold text-white">{duplicates[0].id}</span> (
                  {duplicates[0].distance_meters}m away, status: {duplicates[0].status}).
                </p>
                <button
                  type="button"
                  onClick={() => handleUpvoteDuplicate(duplicates[0].id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ThumbsUp className="w-3.5 h-3.5" /> Upvote Existing Ticket ({duplicates[0].upvotes})
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || analyzing}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Creating Complaint ID & Routing...
              </>
            ) : (
              <>
                Submit Civic Complaint & Generate Tracking ID <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
