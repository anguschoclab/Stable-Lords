import type { JSX } from 'react';
import type { WeatherType } from '@/types/shared.types';
import {
  RainEffect,
  BloodRainEffect,
  MistEffect,
  HeatEffect,
  SolarFlareEffect,
  AbyssalGloomEffect,
  CursedMiasmaEffect,
  WindEffect,
  EclipseEffect,
  BloodMoonEffect,
  SpookyNightEffect,
  SandstormEffect,
  BlizzardEffect,
  DenseFogEffect,
  ThunderstormEffect,
  AshfallEffect,
  MeteorShowerEffect,
  AcidRainEffect,
  ManaSurgeEffect,
  LocustSwarmEffect,
  TornadoEffect,
  ScorchingWindEffect,
  HailstormEffect,
  ArcaneStormEffect,
  AetherStormEffect,
  ChaoticWindsEffect,
  EmberRainEffect,
  AuroraBorealisEffect,
  MirageEffect,
  GravityAnomalyEffect,
  WildfireSmokeEffect,
  BloodFogEffect,
  RainbowEffect,
} from './effects/index';

/**
 * Exhaustive map of weather type → overlay renderer. `null` means the weather
 * is intentionally neutral (no particle effect). The compiler enforces that
 * every {@link WeatherType} has an entry.
 */
// eslint-disable-next-line react-refresh/only-export-components -- intentional registry export consumed by tests
export const WEATHER_VISUALS: Record<WeatherType, (() => JSX.Element) | null> = {
  'Cosmic Anomaly': () => <ArcaneStormEffect />,
  'Abyssal Tempest': () => <ArcaneStormEffect />,

  'Wild Magic': () => <EclipseEffect />,
  Clear: null,
  'Prismatic Rain': () => <RainEffect />,
  'Eldritch Eclipse': () => <EclipseEffect />,
  'Cursed Eclipse': () => <EclipseEffect />,
  'Moonlight Duel': null,
  'Crimson Snow': () => <BlizzardEffect />,
  Overcast: null,
  /**
   * Renders the standard rain overlay.
   */
  Rainy: () => <RainEffect />,
  /**
   * Renders the oppressive-heat overlay.
   */
  Sweltering: () => <HeatEffect />,
  /**
   * Renders a light-wind overlay.
   */
  Breezy: () => <WindEffect strong={false} />,
  'Blazing Sun': () => <HeatEffect />,
  /**
   * Renders a strong-wind overlay.
   */
  Gale: () => <WindEffect strong />,
  'Blood Moon': () => <BloodMoonEffect />,
  'Eclipse of Chaos': () => <EclipseEffect />,
  'Blood Fog': () => <BloodFogEffect />,
  /**
   * Renders the eclipse-darkness overlay.
   */
  Eclipse: () => <EclipseEffect />,
  /**
   * Renders the sandstorm overlay.
   */
  Sandstorm: () => <SandstormEffect />,
  /**
   * Renders the tornado overlay.
   */
  Tornado: () => <TornadoEffect />,
  /**
   * Renders the blizzard overlay.
   */
  Blizzard: () => <BlizzardEffect />,
  'Dense Fog': () => <DenseFogEffect />,
  /**
   * Renders the light-mist overlay.
   */
  Mist: () => <MistEffect />,
  'Dreamweavers Mist': () => <MistEffect />,
  'Glittering Frost': () => <BlizzardEffect />,
  /**
   * Renders the thunderstorm overlay.
   */
  Thunderstorm: () => <ThunderstormEffect />,
  /**
   * Renders the falling-ash overlay.
   */
  Ashfall: () => <AshfallEffect />,
  'Acid Rain': () => <AcidRainEffect />,
  'Mana Surge': () => <ManaSurgeEffect />,
  'Astral Dust': () => <MistEffect />,
  'Scorching Wind': () => <ScorchingWindEffect />,
  'Spooky Night': () => <SpookyNightEffect />,
  'Meteor Shower': () => <MeteorShowerEffect />,
  'Solar Flare': () => <SolarFlareEffect />,
  'Abyssal Gloom': () => <AbyssalGloomEffect />,
  'Cursed Miasma': () => <CursedMiasmaEffect />,
  /**
   * Renders the hailstorm overlay.
   */
  Hailstorm: () => <HailstormEffect />,
  'Arcane Storm': () => <ArcaneStormEffect />,
  'Blood Rain': () => <BloodRainEffect />,
  'Locust Swarm': () => <LocustSwarmEffect />,
  'Aurora Borealis': () => <AuroraBorealisEffect />,
  'Chaotic Winds': () => <ChaoticWindsEffect />,
  'Aether Storm': () => <AetherStormEffect />,
  /**
   * Renders the heat-mirage overlay.
   */
  Mirage: () => <MirageEffect />,
  /**
   * Renders the rainbow overlay.
   */
  Rainbow: () => <RainbowEffect />,
  'Ember Rain': () => <EmberRainEffect />,
  /**
   * Renders a gentle-zephyr overlay.
   */
  Zephyr: () => <WindEffect strong={false} />,
  'Wildfire Smoke': () => <WildfireSmokeEffect />,
  'Gravity Anomaly': () => <GravityAnomalyEffect />,
  'Shimmering Heat': () => <HeatEffect />,
  'Crystal Rain': () => <RainEffect />,
  'Rain of Frogs': () => <RainEffect />,
  'Chaos Storm': () => <ArcaneStormEffect />,
  'Whispering Winds': () => <WindEffect strong={false} />,
  'Chaos Squall': () => <ArcaneStormEffect />,
  'Prismatic Gale': () => <WindEffect strong={true} />,
  'Diamond Rain': () => <RainEffect />,
  'Temporal Rift': () => <ArcaneStormEffect />,
  'Stardust Gale': () => <WindEffect strong={false} />,
  'Mana Storm': () => <ArcaneStormEffect />,
  'Weeping Skies': () => <RainEffect />,
  'Shattered Skies': () => <ArcaneStormEffect />,
  'Winds of Chaos': () => <WindEffect strong={true} />,
  /**
   * Renders the chaotic arcane-storm overlay.
   */
  'Threads of Chaos': () => <ArcaneStormEffect />,
};

/** Renders the registered weather effect for `weather`, or nothing. */
export function WeatherOverlay({ weather }: { weather: string }) {
  return WEATHER_VISUALS[weather as WeatherType]?.() ?? null;
}
