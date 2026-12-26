'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import InfoPopover from '@/components/ui/info-popover';
import { PopoverHeading, PopoverNote, PopoverRow } from '@/components/ui/popover';
import { baseValue, formatAmount, hasBarter, isPriced, offersByLevel, payersByAmount } from '@/lib/trade';
import { vendorOrg } from '@/lib/vendors';
import type { TradeStats } from '@/types/trade';
import { offerPanelClass, VendorOffers } from './AvailabilityChip';
import type { ResolveItem } from './BarterCosts';
import BarterMark from './BarterMark';

/**
 * Money, in the one shape the app writes it.
 *
 * `Price` is the figure itself — a mono tabular number with EZD as a micro-label, at three sizes.
 * Every place that was hand-assembling `formatEZD()` into a span uses it, so a price is the same
 * object on a card, in a ledger row, in a build summary and in the combat simulator.
 *
 * Cards, sorting and filters use the base value. Show the difference explicitly when even
 * the most generous vendor pays less than that, as for the Key Case.
 */

export interface PriceProps {
    amount: number;
    size?: 'sm' | 'md' | 'lg';
    /** `hi` is the figure a block is about; `body` is a figure among others; `dim` is a footnote. */
    tone?: 'hi' | 'body' | 'dim';
    /** Drop the unit where a column header or a nearby label already carries it. */
    unit?: boolean;
    className?: string;
}

const FIGURE: Record<NonNullable<PriceProps['size']>, string> = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-xl',
};

const TONE: Record<NonNullable<PriceProps['tone']>, string> = {
    hi: 'text-ink-hi',
    body: 'text-ink-200',
    dim: 'text-ink-500',
};

export function Price({ amount, size = 'md', tone = 'hi', unit = true, className }: PriceProps) {
    return (
        <span className={cn('inline-flex items-baseline gap-1.5', className)}>
            <span className={cn('font-mono tabular leading-none', FIGURE[size], TONE[tone])}>
                {formatAmount(amount)}
            </span>
            {unit && <span className="font-mono text-[10px] uppercase text-ink-700">EZD</span>}
        </span>
    );
}

export interface ItemValueProps {
    stats: TradeStats;
    size?: PriceProps['size'];
    /** Include the payout breakdown in table view. */
    breakdown?: boolean;
    /** Enables the offer preview for items available by barter. */
    resolve?: ResolveItem;
    className?: string;
}

export function ItemValue({ stats, size = 'md', breakdown = true, resolve, className }: ItemValueProps) {
    const value = baseValue(stats);
    const payouts = payersByAmount(stats);

    if (!isPriced(stats) || value <= 0) {
        return (
            <span className={cn('font-mono text-ink-700', size === 'sm' ? 'text-xs' : 'text-sm', className)}>
                {isPriced(stats) ? 'No base value' : 'No price'}
            </span>
        );
    }

    const best = payouts[0]?.amount ?? 0;
    const barter = !!resolve && hasBarter(stats);
    const price = <Price amount={value} size={size} className={breakdown || barter ? undefined : className} />;
    const figure = value === best ? price : (
        <span className="inline-flex flex-col">
            <span className="micro-label text-ink-500">Base</span>
            {price}
        </span>
    );
    const showPayouts = breakdown && payouts.length > 0;
    if (!barter && !showPayouts) return figure;

    const payoutDetails = showPayouts && (
        <div className={cn(barter && 'mt-3 pt-2.5 border-t border-line-700')}>
            <PopoverHeading>Pays you · EZD</PopoverHeading>
            {payouts.map((payout) => (
                <PopoverRow
                    key={payout.vendor}
                    label={vendorOrg(payout.vendor)}
                    value={formatAmount(payout.amount)}
                    dim={payout.amount < best}
                />
            ))}
            <PopoverNote>
                {value === best
                    ? 'The highest payout matches the base value.'
                    : `Best payout ${formatAmount(best)} EZD · Base value ${formatAmount(value)} EZD`}
            </PopoverNote>
        </div>
    );

    return (
        <InfoPopover
            trigger={<>{figure}{barter && <BarterMark size={13} />}</>}
            label={`Base ${formatAmount(value)} EZD — ${barter ? 'vendor offers and barter' : 'see what each vendor pays'}`}
            className={cn('items-center before:top-1/2 before:h-11 before:-translate-y-1/2', className)}
            contentClassName={offerPanelClass}
            side="bottom"
            align="start"
        >
            {barter && <VendorOffers offers={offersByLevel(stats)} resolve={resolve} />}
            {payoutDetails}
        </InfoPopover>
    );
}

export default Price;
