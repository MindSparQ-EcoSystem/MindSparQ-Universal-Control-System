import { useEffect, useMemo, useState } from 'react';
import { POWER_PROFILES } from '../shared/registry.ts';
import type { HostBatteryInfo, PowerProfile } from '../shared/types.ts';

interface BrowserBatteryManager extends EventTarget {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
}

export interface BatteryRuntimeView {
  hasHardwareSensor: boolean;
  sourceLabel: string;
  levelPercent: number | null;
  charging: boolean;
  remainingLabel: string;
  remainingSubtext: string;
}

function formatDurationMinutes(totalMinutes: number): string {
  const clamped = Math.max(1, Math.round(totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function useBatteryStatus(
  profile: PowerProfile,
  hostBattery: HostBatteryInfo | null | undefined,
): BatteryRuntimeView {
  const [browserBattery, setBrowserBattery] = useState<{
    supported: boolean;
    level: number;
    charging: boolean;
    dischargingTime: number;
    chargingTime: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    let manager: BrowserBatteryManager | null = null;

    const sync = (b: BrowserBatteryManager) => {
      if (!active) return;
      setBrowserBattery({
        supported: true,
        level: Math.round(b.level * 100),
        charging: b.charging,
        dischargingTime: b.dischargingTime,
        chargingTime: b.chargingTime,
      });
    };

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BrowserBatteryManager>;
    };

    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => {
          manager = b;
          sync(b);
          const handler = () => sync(b);
          b.addEventListener('levelchange', handler);
          b.addEventListener('chargingchange', handler);
          b.addEventListener('dischargingtimechange', handler);
          b.addEventListener('chargingtimechange', handler);
        })
        .catch(() => {
          if (active) setBrowserBattery(null);
        });
    }

    return () => {
      active = false;
      if (manager) {
        // Manager listeners release when page unloads
        manager = null;
      }
    };
  }, []);

  return useMemo(() => {
    const profileMeta =
      POWER_PROFILES.find((p) => p.id === profile) ?? POWER_PROFILES[1];

    // 1. Live browser Battery Status API
    if (browserBattery?.supported) {
      if (browserBattery.charging) {
        const hasChargeTime =
          Number.isFinite(browserBattery.chargingTime) &&
          browserBattery.chargingTime > 0 &&
          browserBattery.chargingTime < 86400;
        return {
          hasHardwareSensor: true,
          sourceLabel: 'Client battery sensor',
          levelPercent: browserBattery.level,
          charging: true,
          remainingLabel: hasChargeTime
            ? `${formatDurationMinutes(browserBattery.chargingTime / 60)} to full`
            : `${browserBattery.level}% · Charging`,
          remainingSubtext: `AC connected · ${profileMeta.label} profile (${profileMeta.pollingIntervalMs / 1000}s poll)`,
        };
      }

      const hasDischargingTime =
        Number.isFinite(browserBattery.dischargingTime) &&
        browserBattery.dischargingTime > 0 &&
        browserBattery.dischargingTime < 172800;

      const estimatedMinutes = hasDischargingTime
        ? (browserBattery.dischargingTime / 60) * profileMeta.runtimeMultiplier
        : (browserBattery.level / 100) * profileMeta.estimatedBaselineHours * 60;

      return {
        hasHardwareSensor: true,
        sourceLabel: 'Client battery sensor',
        levelPercent: browserBattery.level,
        charging: false,
        remainingLabel: `~${formatDurationMinutes(estimatedMinutes)} left`,
        remainingSubtext: `${browserBattery.level}% charge · Adjusted for ${profileMeta.label}`,
      };
    }

    // 2. Host Linux /sys/class/power_supply sensor
    if (hostBattery?.present && hostBattery.percent !== null) {
      const charging = (hostBattery.status ?? '').toLowerCase() === 'charging';
      const estimatedMinutes =
        (hostBattery.percent / 100) * profileMeta.estimatedBaselineHours * 60;
      return {
        hasHardwareSensor: true,
        sourceLabel: 'Linux sysfs battery',
        levelPercent: hostBattery.percent,
        charging,
        remainingLabel: charging
          ? `${hostBattery.percent}% · Charging`
          : `~${formatDurationMinutes(estimatedMinutes)} left`,
        remainingSubtext: `${hostBattery.percent}% · ${hostBattery.status ?? 'Active'} · ${profileMeta.label}`,
      };
    }

    // 3. Honest AC / Desktop / Cloud Host fallback (no fabricated battery percentage)
    const projectedMinutes = profileMeta.estimatedBaselineHours * 60;
    return {
      hasHardwareSensor: false,
      sourceLabel: 'AC / Host power',
      levelPercent: null,
      charging: true,
      remainingLabel: `~${formatDurationMinutes(projectedMinutes)} profile est.`,
      remainingSubtext: `AC power (no battery cell) · ${profileMeta.pollingIntervalMs / 1000}s telemetry poll`,
    };
  }, [browserBattery, hostBattery, profile]);
}
