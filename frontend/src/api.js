export const API_BASE = '';

export const LIFECYCLE_STEPS = [
  'RECEIVED',
  'ASSIGNED',
  'IN PROGRESS',
  'RESOLVED',
  'CITIZEN VERIFIED',
];

export const CATEGORY_META = {
  pothole: { label: 'Road Pothole', short: 'Pothole', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  road_crack: { label: 'Road Crack / Fracture', short: 'Road Crack', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  water_leakage: { label: 'Water Leakage', short: 'Water Leak', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  garbage: { label: 'Garbage / Sanitation', short: 'Garbage', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  streetlight: { label: 'Streetlight Outage', short: 'Streetlight', badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30' },
  drainage: { label: 'Blocked Drainage', short: 'Drainage', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
};

export const SEVERITY_META = {
  critical: { label: 'Critical', badge: 'bg-red-500/20 text-red-300 border-red-500/40', dot: 'bg-red-500' },
  high: { label: 'High', badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40', dot: 'bg-orange-500' },
  medium: { label: 'Medium', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-400' },
  low: { label: 'Low', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400' },
};

export const STATUS_BADGE = {
  RECEIVED: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  ASSIGNED: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  'IN PROGRESS': 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  RESOLVED: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  'CITIZEN VERIFIED': 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50',
};

export const TEAM_MEMBERS = [
  { name: 'VISHAKHA OJHA', id: '24BEY10131' },
  { name: 'KALINDI KIRAN DESHMUKH', id: '24BEY10067' },
  { name: 'UTSAV MISHRA', id: '24BAI10564' },
  { name: 'KRISHIV SARVA', id: '24BCE10449' },
  { name: 'KUSHAGRA TEWARI', id: '24BAI10609' },
  { name: 'AYUSH SINGH', id: '24BCE11028' },
];

export async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Request failed');
  }
  return res.json();
}

export function formatTimeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
