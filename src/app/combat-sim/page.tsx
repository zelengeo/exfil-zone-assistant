import { Suspense } from 'react';
import { Metadata } from 'next';
import CombatSimClient from './components/CombatSimClient';
import Layout from '@/components/layout/Layout';

export const metadata: Metadata = {
    alternates: { canonical: '/combat-sim' },
    title: 'Combat Simulator',
    description: 'Test weapon damage, TTK calculations, and combat scenarios for Contractors Showdown ExfilZone. Compare weapons and optimize your loadout.',
    keywords: ['combat simulator', 'weapon damage', 'TTK calculator', 'Contractors Showdown', 'loadout optimizer'],
    openGraph: {
        title: 'Combat Simulator | ExfilZone Assistant',
        description: 'Test weapon damage, TTK calculations, and combat scenarios. Compare weapons and optimize your loadout.',
        type: 'website',
        images: [
            {
                url: '/og/og-image-combat-sim.jpg',
                width: 1200,
                height: 630,
                alt: 'Combat Simulator showing an aimed-shot verdict and target zones',
            },
        ]
    },
};

export default function CombatSimulatorPage() {
    return (
        <Suspense fallback={
            <Layout>
                <p role="status" className="py-24 text-center text-sm text-ink-400">Loading simulator…</p>
            </Layout>
        }>
            <CombatSimClient />
        </Suspense>
    );
}
