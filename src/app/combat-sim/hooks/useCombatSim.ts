'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { getGunsmithData, type GunsmithData } from '@/services/GunsmithService';
import { useBodyModel } from '@/hooks/useBodyModel';
import { useFetchItems } from '@/hooks/useFetchItems';
import { buildTargetModel, type Defender } from '../utils/target-model';
import { runScenarios } from '../utils/scenario';
import { buildParams, editLoadout, resolveZoneId, seedFrom, type Setup } from '../utils/setup';
import type { Loadout } from '../utils/loadout';
import { isAmmunition, isBodyArmor, isFaceShield, isHelmet } from '../utils/types';

export function useCombatSim() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { items } = useFetchItems();
    const { model, error: modelError } = useBodyModel();
    const [data, setData] = useState<GunsmithData | null>(null);
    const [dataError, setDataError] = useState<string | null>(null);

    const catalogue = useMemo(() => ({
        ammo: items.filter(isAmmunition),
        vests: items.filter(isBodyArmor),
        helmets: items.filter(isHelmet),
        shields: items.filter(isFaceShield),
    }), [items]);

    useEffect(() => {
        let cancelled = false;
        getGunsmithData()
            .then((loaded) => { if (!cancelled) setData(loaded); })
            .catch((cause: unknown) => {
                if (!cancelled) {
                    setDataError(cause instanceof Error ? cause.message : 'Could not load the gunsmith data.');
                }
            });
        return () => { cancelled = true; };
    }, []);

    // Seed once, when the part index is ready. Our own subsequent URL writes must not reset edits.
    const [setup, setSetup] = useState<Setup | null>(null);
    if (!setup && data) setSetup(seedFrom(new URLSearchParams(searchParams), data, items, catalogue.ammo));

    const defender = setup?.defender;
    const target = useMemo(
        () => model && defender ? buildTargetModel(model, defender) : null,
        [model, defender],
    );
    // Reconcile a removed visor/shell before rendering or publishing a link to it.
    if (setup && target) {
        const zoneId = resolveZoneId(target, setup.selectedZoneId);
        if (zoneId !== setup.selectedZoneId) setSetup({ ...setup, selectedZoneId: zoneId });
    }

    const loadouts = setup?.loadouts;
    const range = setup?.range;
    const outcomes = useMemo(
        () => target && loadouts && range !== undefined ? runScenarios(loadouts, target, range) : [],
        [target, loadouts, range],
    );

    const query = useMemo(
        () => setup?.loadouts.length ? buildParams(setup).toString() : '',
        [setup],
    );
    // A tab or metric switch must survive an immediate reload. Keep the debounce
    // for setup edits, especially a drag through many range or durability values.
    const display = setup && `${setup.view}:${setup.metric}`;
    const previousDisplay = useRef<string | null>(null);
    useEffect(() => {
        if (!query) return;
        const publish = () => {
            if (window.location.pathname === pathname && window.location.search !== `?${query}`) {
                window.history.replaceState(null, '', `${pathname}?${query}`);
            }
        };
        if (previousDisplay.current !== display) {
            previousDisplay.current = display;
            publish();
            return;
        }
        const timer = setTimeout(publish, 400);
        return () => clearTimeout(timer);
    }, [display, pathname, query]);

    const error = modelError?.message ?? dataError;
    if (error || !data || !setup || !target) return { error, sim: null };

    function update(patch: Partial<Setup>) {
        setSetup((current) => current && { ...current, ...patch });
    }

    const setDefender = (patch: Partial<Defender>) => {
        const next = { ...setup.defender, ...patch };
        if (next.faceShield && !next.helmet?.stats.canAttach?.includes(next.faceShield.id)) {
            next.faceShield = null;
        }
        update({ defender: next });
    };

    return {
        error: null,
        sim: {
            ...setup, data, catalogue, outcomes,
            selected: outcomes.find((entry) => entry.loadoutId === setup.selectedId),
            active: setup.loadouts.find((entry) => entry.id === setup.selectedId),
            update, setDefender,
            setLoadout: (loadout: Loadout | null) => setSetup(editLoadout(setup, loadout)),
            shareLink: () => `${window.location.origin}${pathname}?${query}`,
        },
    };
}

export type CombatSimState = NonNullable<ReturnType<typeof useCombatSim>['sim']>;
