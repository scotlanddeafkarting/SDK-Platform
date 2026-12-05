import { FlaskConical } from 'lucide-react';
import { DEMO_NOTICE } from '@/lib/demo-data';

export function DemoBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 ${className}`}>
      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
      {DEMO_NOTICE}
    </span>
  );
}
