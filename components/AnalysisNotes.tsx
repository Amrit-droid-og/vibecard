import { ACCURACY_NOTE, depthNote } from "@/lib/export";
import type { ScoreResult } from "@/lib/types";

/** The depth note and the accuracy caution. No hooks, so server pages render it without client code. */
export function AnalysisNotes({ depth }: { depth: ScoreResult["depth"] }) {
  return (
    <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed sm:grid-cols-2">
      <p className="rounded-xl border border-sky-500/15 bg-sky-500/[0.04] px-4 py-3 text-sky-100/80">
        <span className="font-medium text-sky-200">Analysis depth. </span>
        {depthNote(depth)}
      </p>
      <p className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] px-4 py-3 text-amber-100/80">
        <span className="font-medium text-amber-200">Accuracy. </span>
        {ACCURACY_NOTE}
      </p>
    </div>
  );
}
