import { ReactNode } from 'react';

export type BadgeTone = 'teal' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  teal: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
  cyan: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
  emerald: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
  slate: 'bg-slate-800/80 text-slate-300 border-slate-700',
};

export function Badge({
  children,
  tone = 'slate',
  mono = false,
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        TONE_CLASSES[tone]
      } ${mono ? 'font-mono' : ''} ${className}`}
    >
      {children}
    </span>
  );
}

export function statusToTone(status: string): BadgeTone {
  switch (status) {
    case 'COMPLETED':
    case 'APPROVED':
    case 'SUCCESS':
    case 'ALLOWED':
      return 'emerald';
    case 'AWAITING_APPROVAL':
    case 'PENDING':
    case 'CLARIFICATION_REQUIRED':
      return 'amber';
    case 'RUNNING':
    case 'VALIDATING':
    case 'VERIFYING':
    case 'RECOVERING':
      return 'cyan';
    case 'FAILED':
    case 'REJECTED':
    case 'DENIED':
      return 'rose';
    default:
      return 'slate';
  }
}
