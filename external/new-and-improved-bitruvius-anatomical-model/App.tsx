
import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Pose, PartName, PartSelection, PartVisibility, AnchorName, partNameToPoseKey, JointConstraint, RenderMode, Vector2D, GlobalSyncMode, RotationStartInfo } from './types';
import { ANATOMY, RESET_POSE, GROUND_PLANE_Y, JOINT_LIMITS, IK_DRAG_THRESHOLD, PHYSICS, PHYSICS_V3, OOB_MARGIN } from './constants'; 
import { getJointPositions, solveArmIK, solveLegIK, getShortestAngleDiffDeg, distance } from './utils/kinematics'; 
import { applySagittalMirroring, getSymmetricPart } from './utils/mirroring'; 
import { Scanlines, SystemGuides } from './components/SystemGrid';
import { Mannequin } from './components/Mannequin'; 
import { DraggablePanel } from './components/DraggablePanel';
import { poseToString } from './utils/pose-parser'; 

type ViewMode = 'zoomed' | 'default' | 'lotte' | 'wide';
type KineticLogic = 'clay' | 'elastic' | 'aquatic' | 'snap' | 'slow mo' | 'string' | 'ragdoll';

interface PanelRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
}

const isLimbEffector = (part: PartName) => [PartName.RWrist, PartName.LWrist, PartName.RAnkle, PartName.LAnkle].includes(part);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const App: React.FC = () => {
  // Enforced Defaults: Clay mode, Air Mode ON, Waist Pin
  const [targetPose, setTargetPose] = useState<Pose>(RESET_POSE);
  const [activePose, setActivePose] = useState<Pose>(RESET_POSE);
  
  const velocities = useRef<Record<string, number>>(
    Object.keys(partNameToPoseKey).reduce((acc, k) => ({ ...acc, [k]: 0 }), {})
  );

  const [kineticsMode, setKineticsMode] = useState<KineticLogic>('clay');
  const [gravitySlider, setGravitySlider] = useState(0.5); 
  const [showCoM, setShowCoM] = useState(false);
  const [oobSentinel, setOobSentinel] = useState(false); 

  const rootVelocityY = useRef<number>(0);
  const [strainedParts] = useState<Record<string, boolean>>({});
  
  const [viewMode] = useState('default' as ViewMode);
  const [activePin, setActivePin] = useState<AnchorName>(PartName.Waist); 
  const [focusSide, setFocusSide] = useState<'left' | 'right' | 'center'>('center');
  const [renderMode] = useState<RenderMode>('grayscale'); 
  const [tennisBallMode] = useState(false);
  const [hoveredPart, setHoveredPart] = useState<PartName | null>(null);

  const [isAirMode, setIsAirMode] = useState(true); // Default ON
  const [isCraneActive, setIsCraneActive] = useState(false);
  const [isLimitlessMode] = useState(false); 
  const [globalSyncMode] = useState<GlobalSyncMode>(null);

  const [selectedParts] = useState<PartSelection>(() => {
    const initialSelection: PartSelection = Object.values(PartName).reduce((acc, name) => ({ ...acc, [name]: false }), {} as PartSelection);
    initialSelection[PartName.Waist] = true; 
    return initialSelection;
  });

  const [visibility] = useState<PartVisibility>(() => Object.values(PartName).reduce((acc, name) => ({ ...acc, [name]: true }), {} as PartVisibility));

  // Lock the rest: Default to FK for all joints
  const [jointModes] = useState<Record<PartName, JointConstraint>>(() => 
    Object.values(PartName).reduce((acc, name) => ({ ...acc, [name]: 'fk' }), {} as Record<PartName, JointConstraint>)
  );

  const rotationStartInfo = useRef<RotationStartInfo | null>(null);
  const svgRef = useRef<SVGSVGElement>(null); 
  const isDraggingRef = useRef(false);
  const draggedPartRef = useRef<PartName | null>(null);
  const isCurrentlyIKRef = useRef(false); 

  const [panelZIndices, setPanelZIndices] = useState<Record<string, number>>({
    'pin-control-panel': 102, 'scalar-hub-panel': 101, 'viewport-optics-panel': 100, 
    'system-status-panel': 102, 'command-log-panel': 101, 'pose-data-terminal-panel': 100,
  });
  const nextZIndex = useRef<number>(103); 

  const bringPanelToFront = useCallback((id: string) => {
    setPanelZIndices(prev => {
      const newZIndices = { ...prev };
      newZIndices[id] = nextZIndex.current++;
      return newZIndices;
    });
  }, []);

  const [panelRects, setPanelRects] = useState<Record<string, PanelRect>>({
    'pin-control-panel': { id: 'pin-control-panel', x: 16, y: 16, width: 224, height: 140, minimized: false }, 
    'scalar-hub-panel': { id: 'scalar-hub-panel', x: 16, y: 172, width: 224, height: 420, minimized: false }, 
    'viewport-optics-panel': { id: 'viewport-optics-panel', x: 16, y: 608, width: 224, height: 160, minimized: false }, 
    'system-status-panel': { id: 'system-status-panel', x: window.innerWidth - 240, y: 16, width: 224, height: 250, minimized: false }, 
    'command-log-panel': { id: 'command-log-panel', x: window.innerWidth - 240, y: 282, width: 224, height: 250, minimized: false }, 
    'pose-data-terminal-panel': { id: 'pose-data-terminal-panel', x: window.innerWidth - 240, y: 548, width: 224, height: 150, minimized: false }, 
  });

  const updatePanelRect = useCallback((id: string, newRect: Omit<PanelRect, 'x' | 'y'>) => {
    setPanelRects(prev => ({ ...prev, [id]: { ...prev[id], ...newRect } }));
  }, []);

  const updatePanelPosition = useCallback((id: string, newX: number, newY: number, minimized: boolean) => {
    setPanelRects(prev => ({ ...prev, [id]: { ...prev[id], x: newX, y: newY, minimized: minimized } }));
  }, []);

  const autoViewBox = useMemo(() => {
    const joints = getJointPositions(activePose, activePin);
    const waistY = joints.waist?.y || GROUND_PLANE_Y;
    const baseConfigs = {
      zoomed: { width: 1800, height: 1550 },
      default: { width: 2225, height: 2212.5 },
      lotte: { width: 2650, height: 2875 },
      wide: { width: 3500, height: 4200 }
    };
    let config = baseConfigs[viewMode];
    return {
      x: -config.width / 2 + (focusSide === 'left' ? -config.width * 0.2 : focusSide === 'right' ? config.width * 0.2 : 0),
      y: waistY - config.height / 2,
      width: config.width,
      height: config.height
    };
  }, [viewMode, activePose, focusSide, activePin]);

  useEffect(() => {
    let frame: number;
    const tick = () => {
      setActivePose(prevActive => {
        const nextActive = { ...prevActive };
        const isDragging = isDraggingRef.current;
        const isRagdoll = kineticsMode === 'ragdoll';
        const isClay = kineticsMode === 'clay';
        
        const slowMoWeight = Math.max(0, 0.45 - gravitySlider) / 0.45;
        const collapseWeight = Math.max(0, gravitySlider - 0.55) / 0.45;

        const gravityForce = PHYSICS_V3.GRAVITY;
        rootVelocityY.current = (rootVelocityY.current + gravityForce) * (isRagdoll ? 0.7 : PHYSICS_V3.AIR_RESISTANCE);

        Object.keys(partNameToPoseKey).forEach(partKey => {
          const part = partKey as PartName;
          const key = partNameToPoseKey[part];
          const targetVal = (targetPose as any)[key] as number;
          const activeVal = (prevActive as any)[key] as number;
          if (typeof targetVal !== 'number') return;

          let stiffness = PHYSICS.ELASTIC_STIFFNESS;
          let damping = PHYSICS.ELASTIC_DAMPING;

          if (isRagdoll) { 
            stiffness = PHYSICS.RAGDOLL_STIFFNESS; 
            damping = PHYSICS.RAGDOLL_DAMPING; 
          } else if (isClay) {
            // Clay Mode: High resistance, high damping, low spring
            stiffness = 0.4;
            damping = 0.95;
          }
          
          if (slowMoWeight > 0.01) {
              stiffness = lerp(stiffness, PHYSICS.SLOW_MO_STIFFNESS, slowMoWeight);
              damping = lerp(damping, PHYSICS.SLOW_MO_DAMPING, slowMoWeight);
          }

          let effectiveTarget = targetVal;
          if (collapseWeight > 0.01 && part !== draggedPartRef.current) {
              const resetVal = (RESET_POSE as any)[key] || 0;
              effectiveTarget = lerp(targetVal, resetVal, collapseWeight);
              stiffness = lerp(stiffness, PHYSICS.COLLAPSE_STIFFNESS, collapseWeight);
              damping = lerp(damping, PHYSICS.COLLAPSE_DAMPING, collapseWeight);
          }

          const force = (effectiveTarget - activeVal) * stiffness;
          velocities.current[partKey] = (velocities.current[partKey] + force) * (1 - damping);
          const nextVal = activeVal + velocities.current[partKey];

          (nextActive as any)[key] = Math.abs(nextVal - activeVal) > PHYSICS.SETTLE_THRESHOLD ? nextVal : effectiveTarget;
        });

        nextActive.root.x = targetPose.root.x;
        nextActive.root.y = prevActive.root.y + rootVelocityY.current;

        if (!isAirMode) {
          const jointsAfter = getJointPositions(nextActive, activePin);
          const maxJointY = Math.max(jointsAfter.lFootTip.y, jointsAfter.rFootTip.y);
          if (maxJointY > GROUND_PLANE_Y) {
            const dy = maxJointY - GROUND_PLANE_Y;
            nextActive.root.y -= dy;
            rootVelocityY.current = 0;
          }
        }

        if (oobSentinel && !isDragging) {
           const vb = autoViewBox;
           const threshold = OOB_MARGIN;
           if (nextActive.root.x < vb.x - threshold || nextActive.root.x > vb.x + vb.width + threshold) {
             nextActive.root.x = lerp(nextActive.root.x, 0, 0.4);
           }
        }

        return nextActive;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [targetPose, kineticsMode, activePin, gravitySlider, oobSentinel, autoViewBox, isAirMode]);

  const validateAndApplyPoseUpdate = useCallback((proposed: Partial<Pose>, part: PartName | null) => {
    setTargetPose(prev => {
      let next = { ...prev, ...proposed };
      if (globalSyncMode === 'sagittal' && part && getSymmetricPart(part)) {
        const delta = (proposed as any)[partNameToPoseKey[part]] - ((prev as any)[partNameToPoseKey[part]] || 0);
        Object.assign(next, applySagittalMirroring(prev, part, delta));
      }
      return next;
    });
  }, [globalSyncMode]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!svgRef.current || !isDraggingRef.current || !draggedPartRef.current || !rotationStartInfo.current) return;
    const pt = svgRef.current.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const tp = pt.matrixTransform(svgRef.current.getScreenCTM()!.inverse());
    const draggedPart = draggedPartRef.current;
    
    if (draggedPart === PartName.Waist && activePin === 'root') {
        validateAndApplyPoseUpdate({ root: { x: tp.x, y: tp.y } }, draggedPart);
        return;
    }

    if (isLimbEffector(draggedPart) && distance({ x: rotationStartInfo.current.pointerX, y: rotationStartInfo.current.pointerY }, tp) > IK_DRAG_THRESHOLD) isCurrentlyIKRef.current = true;

    if (isCurrentlyIKRef.current) {
      let res = null;
      if (draggedPart === PartName.RWrist) res = solveArmIK(tp, true, targetPose, jointModes, isLimitlessMode);
      else if (draggedPart === PartName.LWrist) res = solveArmIK(tp, false, targetPose, jointModes, isLimitlessMode);
      else if (draggedPart === PartName.RAnkle) res = solveLegIK(tp, true, targetPose, jointModes, isLimitlessMode);
      else if (draggedPart === PartName.LAnkle) res = solveLegIK(tp, false, targetPose, jointModes, isLimitlessMode);
      if (res) validateAndApplyPoseUpdate(res as any, draggedPart);
    } else {
      const joints = getJointPositions(targetPose, activePin);
      const pivot = joints[draggedPart];
      if (!pivot) return;
      const angle = Math.atan2(tp.y - pivot.y, tp.x - pivot.x) * 180 / Math.PI;
      const delta = getShortestAngleDiffDeg(angle, rotationStartInfo.current.startAngle);
      let val = rotationStartInfo.current.startRotationValue + delta;
      const lim = JOINT_LIMITS[partNameToPoseKey[draggedPart]];
      if (!isLimitlessMode && lim) val = Math.max(lim.min, Math.min(lim.max, val));
      validateAndApplyPoseUpdate({ [partNameToPoseKey[draggedPart]]: val }, draggedPart);
    }
  }, [targetPose, activePin, validateAndApplyPoseUpdate, jointModes, isLimitlessMode]);

  const handleDrop = useCallback(() => {
    if (isDraggingRef.current && !isAirMode) {
        setTargetPose(prev => {
           const joints = getJointPositions(prev, activePin);
           const maxJointY = Math.max(joints.lFootTip.y, joints.rFootTip.y);
           if (maxJointY > GROUND_PLANE_Y) {
               return { ...prev, root: { ...prev.root, y: prev.root.y - (maxJointY - GROUND_PLANE_Y) } };
           }
           return prev;
        });
    }
    isDraggingRef.current = false; draggedPartRef.current = null; isCurrentlyIKRef.current = false;
  }, [isAirMode, activePin]);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleDrop);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleDrop); };
  }, [handleMouseMove, handleDrop]);

  return (
    <div className="w-full h-full bg-mono-darker shadow-2xl flex flex-col relative touch-none fixed inset-0 z-50 overflow-hidden text-ink font-mono">
      <div className="relative flex h-full w-full">
        <DraggablePanel id="pin-control-panel" title="PIN_CONTROL" x={panelRects['pin-control-panel'].x} y={panelRects['pin-control-panel'].y} minimized={panelRects['pin-control-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['pin-control-panel']} isDragging={isDraggingRef.current}>
           <div className="flex flex-col gap-1 w-full text-left">
            <span className="text-mono-mid text-[8px] uppercase">Active_Pin</span>
            <div className="grid grid-cols-2 gap-1">
              {([PartName.Waist, PartName.LAnkle, 'lFootTip', 'root'] as AnchorName[]).map(pinOption => (
                <button key={pinOption} onClick={() => setActivePin(pinOption)} className={`text-[9px] text-left px-2 py-1 border ${activePin === pinOption ? 'bg-accent-red/30 border-accent-red text-accent-red font-bold' : 'bg-mono-dark/50 border-transparent text-mono-mid hover:bg-mono-dark/70'}`}>
                  {pinOption === PartName.Waist ? 'WAIST' : pinOption === PartName.LAnkle ? 'LEFT ANKLE' : pinOption === 'lFootTip' ? 'TIPTOE' : 'ROOT'}
                </button>
              ))}
            </div>
          </div>
        </DraggablePanel>

        <DraggablePanel id="scalar-hub-panel" title="GRAVITY_HUB" x={panelRects['scalar-hub-panel'].x} y={panelRects['scalar-hub-panel'].y} minimized={panelRects['scalar-hub-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['scalar-hub-panel']} isDragging={isDraggingRef.current}>
          <div className="flex flex-col gap-4 w-full text-left">
            <div className="flex justify-between items-center text-[8px] uppercase text-mono-mid"><span>Slow-Mo</span><span>Normal</span><span>Collapse</span></div>
            <input type="range" min="0" max="1" step="0.01" value={gravitySlider} onChange={(e) => setGravitySlider(parseFloat(e.target.value))} className="w-full h-1 bg-mono-dark accent-selection cursor-pointer" />
            <span className="text-mono-mid text-[8px] uppercase">Engine_Logic</span>
            <div className="grid grid-cols-2 gap-1">
              {(['clay', 'elastic', 'aquatic', 'ragdoll', 'slow mo', 'string'] as KineticLogic[]).map(mode => (
                <button key={mode} onClick={() => setKineticsMode(mode)} className={`text-[9px] px-2 py-1 border ${kineticsMode === mode ? 'bg-selection/30 border-selection text-selection font-bold' : 'bg-mono-dark/50 border-transparent text-mono-mid'}`}>{mode.toUpperCase()}</button>
              ))}
            </div>
            <button onClick={() => setIsAirMode(!isAirMode)} className={`mt-2 text-[9px] px-2 py-1 border ${isAirMode ? 'bg-accent-green/30 border-accent-green text-accent-green' : 'bg-mono-dark/50 border-transparent text-mono-mid'}`}>AIR_MODE: {isAirMode ? 'ACTIVE' : 'OFF'}</button>
          </div>
        </DraggablePanel>

        <DraggablePanel id="viewport-optics-panel" title="OPTICS_HUB" x={panelRects['viewport-optics-panel'].x} y={panelRects['viewport-optics-panel'].y} minimized={panelRects['viewport-optics-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['viewport-optics-panel']} isDragging={isDraggingRef.current}>
           <div className="flex flex-col gap-1 w-full text-left">
            <span className="text-mono-mid text-[8px] uppercase">Viewport_Focus</span>
            <div className="flex gap-1">{(['left', 'center', 'right'] as const).map(side => (<button key={side} onClick={() => setFocusSide(side)} className={`flex-1 text-[9px] px-2 py-1 border transition-all ${focusSide === side ? 'bg-selection/30 border-selection text-selection' : 'bg-mono-dark/50 border-transparent text-mono-mid'}`}>{side.toUpperCase()}</button>))}</div>
            <button onClick={() => setShowCoM(!showCoM)} className={`mt-2 text-[9px] px-2 py-1 border ${showCoM ? 'bg-yellow-500/30 border-yellow-500 text-yellow-500' : 'bg-mono-dark/50 border-transparent text-mono-mid'}`}>TRACK CoM: {showCoM ? 'ON' : 'OFF'}</button>
          </div>
        </DraggablePanel>

        <DraggablePanel id="system-status-panel" title="STATUS_MONITOR" x={panelRects['system-status-panel'].x} y={panelRects['system-status-panel'].y} minimized={panelRects['system-status-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['system-status-panel']} isDragging={isDraggingRef.current}>
          <div className="flex flex-col gap-2 text-[9px]">
            <div className="flex justify-between border-b border-white/5 pb-1"><span className="text-mono-mid">Engine</span><span className="text-accent-green uppercase">{kineticsMode}</span></div>
            <div className="flex justify-between border-b border-white/5 pb-1"><span className="text-mono-mid">Field</span><span className="text-selection uppercase">{gravitySlider < 0.45 ? 'VISCOUS' : gravitySlider > 0.55 ? 'COLLAPSE' : 'NEUTRAL'}</span></div>
            <div className="flex justify-between border-b border-white/5 pb-1"><span className="text-mono-mid">Sentinel</span><button onClick={() => setOobSentinel(!oobSentinel)} className={`text-[8px] px-1 border ${oobSentinel ? 'border-accent-green text-accent-green' : 'border-white/20 text-mono-mid'}`}>{oobSentinel ? 'ON' : 'OFF'}</button></div>
          </div>
        </DraggablePanel>

        <DraggablePanel id="command-log-panel" title="COMMAND_LOG" x={panelRects['command-log-panel'].x} y={panelRects['command-log-panel'].y} minimized={panelRects['command-log-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['command-log-panel']} isDragging={isDraggingRef.current}>
           <div className="h-32 overflow-y-auto custom-scrollbar text-[8px] text-mono-mid flex flex-col gap-1">
              <div className="text-selection-light">> Initialization: PRODUCTION_MODE.</div>
              <div className="text-mono-mid">> Engine Logic: CLAY (Damped).</div>
              <div className="text-mono-mid">> Air Mode: ACTIVE.</div>
              <div className="text-mono-mid">> Pin: WAIST (Default).</div>
              <div className="text-mono-mid">> Constraints: ALL JOINTS LOCKED (FK).</div>
              {gravitySlider < 0.45 && <div className="text-selection">> Slow-Mo (Viscous) logic engaged.</div>}
              {gravitySlider > 0.55 && <div className="text-accent-red">> Joint Collapse field active.</div>}
           </div>
        </DraggablePanel>

        <DraggablePanel id="pose-data-terminal-panel" title="POSE_DATA_SERIAL" x={panelRects['pose-data-terminal-panel'].x} y={panelRects['pose-data-terminal-panel'].y} minimized={panelRects['pose-data-terminal-panel'].minimized} onUpdateRect={updatePanelRect} onUpdatePosition={updatePanelPosition} allPanelRects={Object.values(panelRects)} onBringToFront={bringPanelToFront} currentZIndex={panelZIndices['pose-data-terminal-panel']} isDragging={isDraggingRef.current}>
           <div className="flex flex-col gap-2">
              <textarea readOnly className="w-full h-16 bg-black/50 border border-white/10 text-[7px] p-1 text-selection break-all" value={poseToString(activePose)} />
              <button className="text-[9px] py-1 border border-white/20 hover:bg-white/5 uppercase" onClick={() => navigator.clipboard.writeText(poseToString(activePose))}>Copy String</button>
           </div>
        </DraggablePanel>

        <div className="w-full h-full bg-selection-super-light bg-triangle-grid flex items-center justify-center relative">
          <Scanlines />
          <svg ref={svgRef} width="100%" height="100%" viewBox={`${autoViewBox.x} ${autoViewBox.y} ${autoViewBox.width} ${autoViewBox.height}`} className="overflow-visible relative z-10">
            <SystemGuides groundY={GROUND_PLANE_Y} toeY={GROUND_PLANE_Y + 50} isAirMode={isAirMode} />
            <Mannequin 
              pose={activePose} selectedParts={selectedParts} visibility={visibility} pin={activePin} isAirMode={isAirMode}
              onToggleCrane={() => setIsCraneActive(!isCraneActive)} isCraneActive={isCraneActive}
              jointModes={jointModes} bodyRotation={activePose.bodyRotation} hoveredPart={hoveredPart}
              onHoverOnPart={setHoveredPart} tennisBallMode={tennisBallMode}
              showCoM={showCoM} strainedParts={strainedParts}
              onMouseDownOnPart={(part, e) => {
                 const pt = svgRef.current!.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
                 const tp = pt.matrixTransform(svgRef.current!.getScreenCTM()!.inverse());
                 isDraggingRef.current = true; draggedPartRef.current = part;
                 const pivot = getJointPositions(targetPose, activePin)[part];
                 rotationStartInfo.current = { 
                   startAngle: Math.atan2(tp.y - (pivot?.y || 0), tp.x - (pivot?.x || 0)) * 180 / Math.PI, 
                   startRotationValue: (targetPose as any)[partNameToPoseKey[part]] || 0, 
                   pointerX: tp.x, pointerY: tp.y, initialPinnedPos: null, isInitialGrab: true 
                 };
              }} 
            />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default App;
