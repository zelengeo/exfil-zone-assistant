import { CalendarClock, ExternalLink, History } from 'lucide-react';

import {
  LONGEST_COMPLETED_WIPE_DAYS,
  WIPE_PERIODS,
  getWipeDurationState,
  toUtcIsoCalendarDate,
  type WipePeriod,
} from '@/app/guides/utils/wipeTimeline';
import { cn } from '@/lib/utils';
import UndocumentedChanges from '@/app/guides/components/UndocumentedChanges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfidenceTag } from '@/components/ui/confidence';
import { Progress } from '@/components/ui/progress';

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  year: 'numeric',
});

function formatDate(date: string) {
  return dateFormatter.format(new Date(`${date}T00:00:00.000Z`));
}

function getOrdinal(value: number) {
  const remainder = value % 100;

  if (remainder >= 11 && remainder <= 13) {
    return `${value}th`;
  }

  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

function getPeriodHeading(period: WipePeriod) {
  return period.kind === 'launch'
    ? period.title
    : `${getOrdinal(period.ordinal)} wipe — ${period.title}`;
}

function WipeDuration({ period, today }: { period: WipePeriod; today: string }) {
  const endDate = period.endDate ?? today;
  const state = getWipeDurationState(period.startDate, endDate);
  const isOverReference = state.status === 'past-reference';
  const durationLabel = period.endDate ? 'Duration' : `Elapsed as of ${formatDate(today)}`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4 text-xs uppercase tracking-[0.14em] text-ink-muted">
        <span>{durationLabel}</span>
        <span className={cn('font-mono', isOverReference && 'text-warn')}>
          {state.days}d
        </span>
      </div>
      <Progress
        aria-label={`${durationLabel}, ${state.days} ${state.days === 1 ? 'day' : 'days'}`}
        aria-valuemax={state.referenceDays}
        aria-valuemin={0}
        aria-valuenow={Math.min(state.days, state.referenceDays)}
        className={cn(
          'h-2 rounded-none bg-track [&_[data-slot=progress-indicator]]:bg-info',
          isOverReference && '[&_[data-slot=progress-indicator]]:bg-warn',
        )}
        value={state.progressPercentage}
      />
      {!period.endDate && isOverReference ? (
        <p className="text-xs leading-relaxed text-warn">
          {state.overflowDays} {state.overflowDays === 1 ? 'day' : 'days'} beyond the longest completed wipe-to-wipe period.
        </p>
      ) : null}
    </div>
  );
}

function WipeCard({ period, today }: { period: WipePeriod; today: string }) {
  const Heading = period.endDate ? 'h3' : 'h2';

  return (
    <Card
      className={cn(
        'rounded-none border-line bg-steel-2',
        !period.endDate && 'border-warn/50 bg-warn/5',
      )}
    >
      <CardHeader className="gap-3 border-b border-line-subtle pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="font-display text-xl uppercase tracking-[0.06em] text-ink">
            <Heading>{getPeriodHeading(period)}</Heading>
          </CardTitle>
          <Badge
            className={cn(
              'rounded-none border-line bg-steel-3 text-ink-muted',
              !period.endDate && 'border-warn/50 bg-warn/10 text-warn',
            )}
            variant="outline"
          >
            {period.endDate ? 'Completed' : 'Current wipe'}
          </Badge>
        </div>
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">
          {formatDate(period.startDate)}
          {period.endDate ? ` — ${formatDate(period.endDate)}` : ' — present'}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <ul className="space-y-2 text-sm leading-relaxed text-ink-muted">
          {period.additions.map((highlight) => {
            const { text, unverified } = typeof highlight === 'string'
              ? { text: highlight, unverified: false }
              : highlight;
            return (
              <li className="flex gap-3" key={text}>
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 bg-info" />
                <span>
                  {text}
                  {unverified && <ConfidenceTag className="ml-2 inline-block" level="unverified" />}
                </span>
              </li>
            );
          })}
        </ul>

        <WipeDuration period={period} today={today} />

        <div className="flex flex-wrap gap-2">
          {period.sources.map((source) => (
            <Button
              asChild
              className="h-auto min-h-11 max-w-full rounded-none text-center whitespace-normal"
              key={source.url}
              variant="outline"
            >
              <a href={source.url} rel="noreferrer" target="_blank">
                {source.label}
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          ))}
        </div>

        <UndocumentedChanges patches={period.undocumentedChanges} />
      </CardContent>
    </Card>
  );
}

export default function WhenIsTheWipeGuide() {
  const today = toUtcIsoCalendarDate(new Date());
  const [current, ...history] = [...WIPE_PERIODS].reverse();

  return (
    <article className="mx-auto max-w-4xl space-y-12 text-ink">
      <section aria-label="Current wipe">
        <WipeCard period={current} today={today} />
      </section>

      <section aria-labelledby="wipe-history-heading" className="space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <History aria-hidden="true" className="size-5 text-info" />
            <h2
              className="font-display text-2xl uppercase tracking-[0.06em] text-ink"
              id="wipe-history-heading"
            >
              Wipe history
            </h2>
          </div>
          <p className="max-w-3xl text-sm leading-relaxed text-ink-muted">
            The timeline starts with the public alpha launch. Numbering begins with the first
            wipe on {formatDate(WIPE_PERIODS[1].startDate)}.
          </p>
        </div>

        <div className="grid gap-5">
          {history.map((period) => (
            <WipeCard key={period.id} period={period} today={today} />
          ))}
        </div>

        <div className="flex gap-3 border-l-2 border-info bg-steel-2 p-4 text-sm leading-relaxed text-ink-muted">
          <CalendarClock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-info" />
          <p>
            The longest completed wipe-to-wipe period was {LONGEST_COMPLETED_WIPE_DAYS} days. The
            bars compare each period with that record. They don’t predict the next wipe date.
          </p>
        </div>
      </section>

      <section aria-labelledby="date-policy-heading" className="space-y-3 border-t border-line pt-8">
        <h2
          className="font-display text-xl uppercase tracking-[0.06em] text-ink"
          id="date-policy-heading"
        >
          How dates are reported
        </h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          Dates follow the release, even when the schedule changes. The second wipe moved
          from September 4 to September 25, and the fourth moved from April 23 to April 21.
        </p>
      </section>
    </article>
  );
}
