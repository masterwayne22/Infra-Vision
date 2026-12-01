import React from 'react';
import { Check, Clock, ShieldCheck, Wrench, FileCheck2 } from 'lucide-react';
import { LIFECYCLE_STEPS } from '../api';

const STEP_ICONS = {
  RECEIVED: FileCheck2,
  ASSIGNED: Clock,
  'IN PROGRESS': Wrench,
  RESOLVED: Check,
  'CITIZEN VERIFIED': ShieldCheck,
};

export default function LifecycleStepper({ status, compact = false }) {
  const activeIdx = LIFECYCLE_STEPS.indexOf(status);

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-1">
        {LIFECYCLE_STEPS.map((step, idx) => {
          const Icon = STEP_ICONS[step] || Check;
          const isCompleted = idx <= activeIdx;
          const isCurrent = idx === activeIdx;

          return (
            <React.Fragment key={step}>
              <div className="flex flex-col items-center text-center min-w-0 flex-1">
                <div
                  className={`flex items-center justify-center rounded-full border transition-all ${
                    compact ? 'w-7 h-7' : 'w-9 h-9'
                  } ${
                    isCurrent
                      ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/30'
                      : isCompleted
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-500'
                  }`}
                >
                  <Icon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </div>
                {!compact && (
                  <span
                    className={`mt-1.5 text-[10px] font-semibold tracking-wide uppercase leading-tight ${
                      isCurrent ? 'text-blue-300' : isCompleted ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {step}
                  </span>
                )}
              </div>
              {idx < LIFECYCLE_STEPS.length - 1 && (
                <div
                  className={`h-0.5 flex-1 rounded-full -mt-4 ${
                    compact ? 'mt-0' : '-mt-5'
                  } ${idx < activeIdx ? 'bg-emerald-500/70' : 'bg-slate-800'}`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
