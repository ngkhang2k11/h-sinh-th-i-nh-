import React from 'react';
import { DietGroup, Season, WeatherType } from '../engine/types';

export function LittleEcosystemCrest({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 96"
      className={className}
      role="img"
      aria-label="Little Ecosystem"
      shapeRendering="crispEdges"
    >
      {/* Tiny pixel island icon badge */}
      <g transform="translate(8, 16)">
        <rect x="0" y="42" width="60" height="14" fill="#2d6e9e" />
        <rect x="4" y="34" width="52" height="10" fill="#4aa0bf" />
        <rect x="6" y="26" width="48" height="10" fill="#d4b572" />
        <rect x="8" y="18" width="44" height="12" fill="#639c44" />
        {/* Pixel Oak Tree */}
        <rect x="20" y="8" width="6" height="12" fill="#5c3d28" />
        <rect x="12" y="-2" width="22" height="12" fill="#3a752e" />
        <rect x="15" y="-6" width="16" height="8" fill="#64a846" />
        <rect x="18" y="-4" width="6" height="4" fill="#9bd66d" />
        {/* Pixel Mountain */}
        <rect x="36" y="10" width="14" height="10" fill="#7c7870" />
        <rect x="39" y="4" width="8" height="8" fill="#9e9990" />
        <rect x="41" y="2" width="4" height="4" fill="#edf4f7" />
        {/* Tiny Sun */}
        <rect x="4" y="-4" width="8" height="8" fill="#f0c358" />
        {/* Pixel Rabbit */}
        <rect x="32" y="21" width="5" height="4" fill="#f0e7d5" />
        <rect x="34" y="18" width="2" height="3" fill="#f0e7d5" />
      </g>

      {/* Title typography */}
      <text
        x="84"
        y="46"
        fontFamily="Chakra Petch, Be Vietnam Pro, sans-serif"
        fontWeight="700"
        fontSize="36"
        fill="#f7f0df"
        stroke="#221b14"
        strokeWidth="6"
        paintOrder="stroke fill"
        letterSpacing="1"
      >
        Little
      </text>
      <text
        x="84"
        y="80"
        fontFamily="Chakra Petch, Be Vietnam Pro, sans-serif"
        fontWeight="700"
        fontSize="36"
        fill="#a8d873"
        stroke="#1b2615"
        strokeWidth="6"
        paintOrder="stroke fill"
        letterSpacing="1"
      >
        Ecosystem
      </text>
    </svg>
  );
}

export function GroupPixelIcon({ group, size = 16 }: { group: DietGroup; size?: number }) {
  switch (group) {
    case DietGroup.Plant:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="7" y="9" width="2" height="5" fill="#5e4028" />
          <rect x="4" y="4" width="8" height="6" fill="#4f8f37" />
          <rect x="5" y="2" width="6" height="4" fill="#8ad05c" />
        </svg>
      );
    case DietGroup.Herbivore:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="5" y="2" width="2" height="4" fill="#ebe3d3" />
          <rect x="9" y="2" width="2" height="4" fill="#ebe3d3" />
          <rect x="4" y="6" width="8" height="6" fill="#ebe3d3" />
          <rect x="6" y="8" width="1" height="1" fill="#2b211a" />
          <rect x="9" y="8" width="1" height="1" fill="#2b211a" />
          <rect x="7" y="10" width="2" height="1" fill="#e59ea0" />
        </svg>
      );
    case DietGroup.Carnivore:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="3" y="3" width="3" height="3" fill="#d9692b" />
          <rect x="10" y="3" width="3" height="3" fill="#d9692b" />
          <rect x="3" y="6" width="10" height="6" fill="#d9692b" />
          <rect x="5" y="9" width="6" height="3" fill="#f5ebdc" />
          <rect x="5" y="7" width="1" height="2" fill="#201610" />
          <rect x="10" y="7" width="1" height="2" fill="#201610" />
        </svg>
      );
    case DietGroup.Omnivore:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="3" y="5" width="10" height="7" fill="#70513d" />
          <rect x="5" y="9" width="6" height="3" fill="#b87d76" />
          <rect x="3" y="9" width="2" height="2" fill="#f2e8d0" />
          <rect x="11" y="9" width="2" height="2" fill="#f2e8d0" />
          <rect x="5" y="7" width="1" height="1" fill="#1c140e" />
          <rect x="10" y="7" width="1" height="1" fill="#1c140e" />
        </svg>
      );
    case DietGroup.Decomposer:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="6" y="8" width="4" height="6" fill="#f5ebda" />
          <rect x="3" y="4" width="10" height="5" fill="#cc4941" />
          <rect x="5" y="5" width="2" height="2" fill="#f5ebda" />
          <rect x="9" y="6" width="2" height="1" fill="#f5ebda" />
        </svg>
      );
  }
}

export function SeasonBadgeIcon({ season, size = 16 }: { season: Season; size?: number }) {
  if (season === Season.Spring) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="6" y="2" width="4" height="4" fill="#f29cb8" />
        <rect x="2" y="6" width="4" height="4" fill="#f29cb8" />
        <rect x="10" y="6" width="4" height="4" fill="#f29cb8" />
        <rect x="6" y="10" width="4" height="4" fill="#f29cb8" />
        <rect x="6" y="6" width="4" height="4" fill="#f6d55c" />
      </svg>
    );
  }
  if (season === Season.Summer) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="5" width="6" height="6" fill="#f2bf49" />
        <rect x="7" y="1" width="2" height="3" fill="#f2bf49" />
        <rect x="7" y="12" width="2" height="3" fill="#f2bf49" />
        <rect x="1" y="7" width="3" height="2" fill="#f2bf49" />
        <rect x="12" y="7" width="3" height="2" fill="#f2bf49" />
      </svg>
    );
  }
  if (season === Season.Autumn) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="3" width="6" height="7" fill="#d97b2e" />
        <rect x="3" y="6" width="10" height="3" fill="#c95026" />
        <rect x="7" y="10" width="2" height="4" fill="#6b4426" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="2" width="2" height="12" fill="#b7e2f2" />
      <rect x="2" y="7" width="12" height="2" fill="#b7e2f2" />
      <rect x="4" y="4" width="2" height="2" fill="#e6f7fc" />
      <rect x="10" y="10" width="2" height="2" fill="#e6f7fc" />
      <rect x="10" y="4" width="2" height="2" fill="#e6f7fc" />
      <rect x="4" y="10" width="2" height="2" fill="#e6f7fc" />
    </svg>
  );
}

export function WeatherMiniDot({ weather }: { weather: WeatherType }) {
  const color =
    weather === WeatherType.Rain
      ? '#6cc0f0'
      : weather === WeatherType.Snow
        ? '#e8f5fc'
        : weather === WeatherType.Heatwave
          ? '#eb8242'
          : weather === WeatherType.Cloudy
            ? '#b5b8ba'
            : '#f0cc59';
  return (
    <span
      className="inline-block w-2 h-2 shrink-0"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
  );
}
