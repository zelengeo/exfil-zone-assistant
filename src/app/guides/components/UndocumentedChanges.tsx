import { ChevronRight } from 'lucide-react';

import { compareVersions } from '@/config/gameVersion';
import { ConfidenceTag } from '@/components/ui/confidence';
import type { WipePatch } from '../utils/wipeTimeline';

interface UndocumentedChangesProps {
    patches?: readonly WipePatch[];
}

export default function UndocumentedChanges({ patches = [] }: UndocumentedChangesProps) {
    const newestFirst = patches.filter(patch => patch.changes.length > 0)
        .sort((a, b) => compareVersions(b.version, a.version));
    if (!newestFirst.length) return null;

    return (
        <details className="group border border-line bg-steel-2">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-medium text-ink focus-visible:outline-2 focus-visible:outline-ember [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-4 shrink-0 text-info group-open:rotate-90" aria-hidden="true" />
                Undocumented changes
            </summary>
            <div className="divide-y divide-line border-t border-line px-4 text-sm text-ink-muted">
                <p className="py-3">These values changed in the game files without a mention in the patch notes.</p>
                {newestFirst.map(patch => (
                    <div className="space-y-3 py-4" key={patch.version}>
                        <p className="flex flex-wrap items-baseline gap-x-2">
                            <strong className="font-mono text-ink">Patch {patch.version}</strong>
                            <span>compared with {patch.previousVersion}</span>
                        </p>
                        <ul className="space-y-3">
                            {patch.changes.map(change => (
                                <li key={change.subject} className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-ink">{change.subject}</span>
                                        {!change.verifiedInGame && <ConfidenceTag level="unverified" />}
                                    </div>
                                    <p className="tabular-nums">
                                        {change.before} <span aria-hidden="true">→</span>
                                        <span className="sr-only">to</span> {change.after}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </details>
    );
}
