
import React from 'react';
import { Vector2D } from '../types'; 
import { ANATOMY, GROUND_PLANE_Y, TOE_PLANE_Y, GROUND_STRIP_HEIGHT, GROUND_STRIP_COLOR, TOE_PLANE_COLOR, GT_ZONE_COLOR } from '../constants'; 

interface AdvancedGridProps {
  origin: Vector2D;
  gridSize: number;
  viewBox: { x: number; y: number; width: number; height: number };
}

interface SystemGuidesProps {
  groundY: number;
  toeY: number;
  isAirMode: boolean;
}

export const Scanlines: React.FC = () => (
  <svg width="100%" height="100%" className="absolute inset-0 z-10 pointer-events-none opacity-20">
    <defs>
      <pattern id="scanlines" patternUnits="userSpaceOnUse" width="1" height="4">
        <line x1="0" y1="1" x2="1" y2="1" stroke="#A0A0A0" strokeWidth="1" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#scanlines)" />
  </svg>
);

export const AdvancedGrid: React.FC<AdvancedGridProps> = ({ origin, gridSize, viewBox }) => {
  if (gridSize <= 0) return null;

  const lines: React.ReactNode[] = [];
  const minorGridSize = gridSize / 4;

  const startX = Math.floor((viewBox.x - origin.x) / minorGridSize) * minorGridSize + origin.x;
  const endX = viewBox.x + viewBox.width;
  for (let x = startX; x <= endX; x += minorGridSize) {
    const isMajor = Math.abs(Math.round((x - origin.x) / minorGridSize)) % 4 === 0;
    lines.push(
      <line
        key={`v-${x}`}
        x1={x}
        y1={viewBox.y}
        x2={x}
        y2={viewBox.y + viewBox.height}
        stroke={isMajor ? 'rgba(100, 100, 100, 0.3)' : 'rgba(100, 100, 100, 0.15)'}
        strokeWidth={isMajor ? 1 : 0.5}
      />
    );
  }

  const startY = Math.floor((viewBox.y - origin.y) / minorGridSize) * minorGridSize + origin.y;
  const endY = viewBox.y + viewBox.height;
  for (let y = startY; y <= endY; y += minorGridSize) {
    const isMajor = Math.abs(Math.round((y - origin.y) / minorGridSize)) % 4 === 0;
    lines.push(
      <line
        key={`h-${y}`}
        x1={viewBox.x}
        y1={y}
        x2={viewBox.x + viewBox.width}
        y2={y}
        stroke={isMajor ? 'rgba(100, 100, 100, 0.3)' : 'rgba(100, 100, 100, 0.15)'}
        strokeWidth={isMajor ? 1 : 0.5}
      />
    );
  }

  return <g className="pointer-events-none">{lines}</g>;
};

export const SystemGuides: React.FC<SystemGuidesProps> = ({ groundY, toeY, isAirMode }) => {
  const guideColor = 'rgba(150, 150, 150, 0.25)'; 
  const span = 4000; 

  return (
    <g className="pointer-events-none">
      {/* Center Y-axis guide */}
      <line x1="0" y1={-span} x2="0" y2={span} stroke={guideColor} strokeWidth="1" opacity="0.15" strokeDasharray="10 5" />

      {!isAirMode && (
        <g style={{ transition: 'all 0.2s ease-in-out' }}>
          {/* GT ZONE: Recovery area background */}
          <rect
            x={-span}
            y={groundY}
            width={span * 2}
            height={toeY - groundY}
            fill={GT_ZONE_COLOR}
          />

          {/* GROUND PLANE: Where ankles rest */}
          <line x1={-span} y1={groundY} x2={span} y2={groundY} stroke={guideColor} strokeWidth={1} opacity="0.6" strokeDasharray="4 4" />
          
          {/* TOE PLANE (TP): The absolute limit strip */}
          <rect
            x={-span}
            y={toeY}
            width={span * 2}
            height={span}
            fill={TOE_PLANE_COLOR}
            opacity="0.95"
          />
          <line x1={-span} y1={toeY} x2={span} y2={toeY} stroke="rgba(255,68,68,0.3)" strokeWidth={2} />
          
          {/* Ground Strip Decoration */}
          <rect
            x={-ANATOMY.FOOT}
            y={toeY - GROUND_STRIP_HEIGHT}
            width={ANATOMY.FOOT * 2}
            height={GROUND_STRIP_HEIGHT}
            fill={GROUND_STRIP_COLOR}
            opacity="0.8"
          />
        </g>
      )}
    </g>
  );
};
