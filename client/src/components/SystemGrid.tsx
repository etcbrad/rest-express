
import React from 'react';
import { ANATOMY, GROUND_STRIP_HEIGHT, GROUND_STRIP_COLOR } from '../engine/constants';

interface SystemGridProps {
  visible?: boolean;
  opacity?: number;
  proportionalToFigure?: boolean;
}

export const SystemGrid: React.FC<SystemGridProps> = ({ 
  visible = true, 
  opacity = 0.3,
  proportionalToFigure = true 
}) => {
  if (!visible) return null;

  const span = 5000;
  const headUnit = 20; // 1 Head = 4 units in the grid logic? Or just using our 20px per unit.
  // In the new grid logic: 1 Head = 4 units. Total height = 32 units.
  // Our character unit is 20px. 
  // If we want it proportional to the figure:
  
  const majorGridSize = headUnit * 4; // 1 Head square
  const minorGridSize = headUnit / 2; // 8 sub-squares per head unit

  return (
    <g className="pointer-events-none" style={{ opacity }}>
      <defs>
        <pattern
          id="system-grid-minor"
          width={minorGridSize}
          height={minorGridSize}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${minorGridSize} 0 L 0 0 0 ${minorGridSize}`}
            fill="none"
            stroke="rgba(147, 112, 219, 0.3)"
            strokeWidth="0.5"
          />
        </pattern>
        <pattern
          id="system-grid-major"
          width={majorGridSize}
          height={majorGridSize}
          patternUnits="userSpaceOnUse"
        >
          <rect width={majorGridSize} height={majorGridSize} fill="url(#system-grid-minor)" />
          <path
            d={`M ${majorGridSize} 0 L 0 0 0 ${majorGridSize}`}
            fill="none"
            stroke="rgba(139, 0, 139, 0.5)"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      {/* Main Grid */}
      <rect
        x={-span}
        y={-span}
        width={span * 2}
        height={span * 2}
        fill="url(#system-grid-major)"
      />

      {/* Axis Lines */}
      <line x1={-span} y1="0" x2={span} y2="0" stroke="#006400" strokeWidth="2" opacity="0.8" />
      <line x1="0" y1={-span} x2="0" y2={span} stroke="#006400" strokeWidth="2" opacity="0.8" />

      {/* Vitruvian Rings */}
      {[1, 2, 3, 4, 5, 6].map((r) => (
        <circle
          key={`ring-${r}`}
          cx="0"
          cy="0"
          r={r * majorGridSize}
          fill="none"
          stroke="#006400"
          strokeWidth={r === 6 ? 2 : 1}
          opacity={0.5 + (r / 12)}
        />
      ))}

      {/* Floor Line */}
      <line 
        x1={-span} y1={16 * 20} x2={span} y2={16 * 20} 
        stroke="#006400" strokeWidth="2" opacity="0.9"
      />
    </g>
  );
};
