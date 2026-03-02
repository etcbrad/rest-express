
// Fix: Re-import clamp as it's used by the globally defined helper functions.
import { WalkingEnginePose, WalkingEngineGait, WalkingEnginePivotOffsets, WalkingEngineProportions, Vector2D, JointModesState, IdleSettings, PartName, GaitPresetTemplate, IdlePresetTemplate, GroundingResults, LotteSettings, PhysicsControls, ParameterRange } from './types';
import { ANATOMY_RAW_RELATIVE_TO_BASE_HEAD_UNIT, MANNEQUIN_LOCAL_FLOOR_Y, TIMING, UI } from './constants'; 
import { Mannequin } from './components/Mannequin';
import { lerp, easeInOutQuint, easeInQuint, solve2DJointIK, clamp } from './utils/kinematics';
import { SystemLogger } from './components/SystemLogger';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import saveAs from 'file-saver';
import JSZip from 'jszip';

// === Type Imports ===
// (Already imported above: WalkingEnginePose, WalkingEngineGait, WalkingEnginePivotOffsets, WalkingEngineProportions, JointModesState, IdleSettings, LotteSettings, PhysicsControls, PartName, ParameterRange, GaitPresetTemplate, IdlePresetTemplate, GroundingResults)

// === Constant Imports ===
// (Already imported above: ANATOMY_RAW_RELATIVE_TO_BASE_HEAD_UNIT, MANNEQUIN_LOCAL_FLOOR_Y, TIMING, UI)
import { IDLE_PHYSICS, GROUNDING_PHYSICS } from './constants'; // Also import GROUNDING_PHYSICS

// === Component Imports ===
// (Already imported above: Mannequin, SystemLogger)

// === Engine Imports ===
import { 
  LocomotionState, 
  INITIAL_LOCOMOTION_STATE, 
  updateLocomotionPhysics,
  GAIT_PHYSICS, 
  STOMP_PHYSICS, 
  calculateFootTipGlobalPosition // Now calculateFootTipGlobalPosition
} from './utils/locomotionEngine';

import { 
  updateIdlePhysics,
} from './utils/idleEngine';

import { applyFootGrounding } from './utils/groundingEngine'; // New: Import grounding engine


// Default Constants Redefinition for Self-Sufficiency (moved to the top for global access)
const DEFAULT_RESTING_POSE: WalkingEnginePose = { bodyRotation: 0, waist: 0, neck: 0, collar: 0, torso: 0, [PartName.LShoulder]: 15, [PartName.RShoulder]: -15, [PartName.LElbow]: 0, [PartName.RElbow]: 0, [PartName.LWrist]: 0, [PartName.RWrist]: 0, [PartName.LThigh]: 0, [PartName.RThigh]: 0, [PartName.LKnee]: 0, [PartName.RKnee]: 0, [PartName.LAnkle]: -90, [PartName.RAnkle]: -90, [PartName.LToe]: 0, [PartName.RToe]: 0, stride_phase: 0, y_offset: 0, x_offset: 0 };
const DEFAULT_IDLE_SETTINGS: IdleSettings = { 
  breathing: 0.5, 
  weightShift: 0.3, 
  gazeSway: 0.4, 
  tension: 0.2, 
  fidgetFrequency: 0.3, 
  transitionSpeed: 0.3, // Adjusted default idle speed
  posture: 0.0,
  idlePinnedFeet: 'none', // Default to no feet pinned
};

// Defined DEFAULT_LOTTE_SETTINGS to resolve build errors
const DEFAULT_LOTTE_SETTINGS: LotteSettings = { enabled: false, frameStepping: true, cutoutSnap: true, paperJitter: true, shadowBlur: false, profileLock: false };
const DEFAULT_PHYSICS_CONTROLS: PhysicsControls = { motionSmoothing: 0.85, jointElasticity: 0.8, stabilization: 0.75, impactDamping: 0.2, bodyMass: 0.5, pendulumDrag: 0.3, bounceIntensity: 0.5 };
// Fix: Corrected typo PartName.超級Elbow to PartName.LElbow and ensured default initialization.
const DEFAULT_PIVOT_OFFSETS: WalkingEnginePivotOffsets = { neck: 0, collar: 0, torso: 0, waist: 0, [PartName.LShoulder]: 0, [PartName.RShoulder]: 0, [PartName.LElbow]: 0, [PartName.RElbow]: 0, [PartName.LWrist]: 0, [PartName.RWrist]: 0, [PartName.LThigh]: 0, [PartName.RThigh]: 0, [PartName.LKnee]: 0, [PartName.RKnee]: 0, [PartName.LAnkle]: 0, [PartName.RAnkle]: 0, [PartName.LToe]: 0, [PartName.RToe]: 0 };
const DEFAULT_PROPORTIONS: WalkingEngineProportions = { head: { w: 1, h: 1 }, collar: { w: 1, h: 1 }, torso: { w: 1, h: 1 }, waist: { w: 1, h: 1 }, l_upper_arm: { w: 1, h: 1 }, l_lower_arm: { w: 1, h: 1 }, l_hand: { w: 0.5, h: 1 }, r_upper_arm: { w: 1, h: 1 }, r_lower_arm: { w: 1, h: 1 }, r_hand: { w: 0.5, h: 1 }, l_upper_leg: { w: 1, h: 1 }, l_lower_leg: { w: 1, h: 1 }, l_foot: { w: 1, h: 1 }, l_toe: { w: 1, h: 1 }, r_upper_leg: { w: 1, h: 1 }, r_lower_leg: { w: 1, h: 1 }, r_foot: { w: 1, h: 1 }, r_toe: { w: 1, h: 1 } };
const DEFAULT_GAIT_SETTINGS: WalkingEngineGait = {
  intensity: 1, frequency: 1, stride: 1, lean: 0, upper_body_lean: 0,
  hip_sway: 0, waist_twist: 0, arm_swing: 1, elbow_bend: 1, arm_spread: 0,
  gravity: 0.5, verticality: 0.5, kick_up_force: 0.5, foot_roll: 0.5, hover_height: 0.5,
  toe_bend: 0.5, torso_swivel: 0.5, head_spin: 0, footDrag: 0.5, footSpring: 0.5,
  headAutoBend: 0, headAutoStretch: 0, handsAutoBend: 0, handsAutoStretch: 0,
  feetAutoBend: 0, feetAutoStretch: 0, heavyStomp: 0, headVelocitySensitivity: 0.5,
  elbowFlexibility: 0.5, elbowMinBend: -5, elbowMaxBend: 150
};

// =============================================================================
// GAIT SLIDER CONFIGURATION (Moved here for correct order)
// =============================================================================

const gaitSliderConfig: Partial<Record<keyof WalkingEngineGait, { 
  min: number; 
  max: number; 
  step: number; 
  label: string;
  category?: 'primary' | 'body' | 'arms' | 'legs' | 'effects' | 'auto';
}>> = {
  intensity: { min: 0, max: 2, step: 0.01, label: 'Intensity', category: 'primary' },
  frequency: { min: 0.1, max: 3, step: 0.01, label: 'Frequency', category: 'primary' },
  stride: { min: 0, max: 1.8, step: 0.01, label: 'Stride Length', category: 'primary' },
  lean: { min: -1.2, max: 1.2, step: 0.01, label: 'Body Lean', category: 'body' },
  upper_body_lean: { min: -1.2, max: 1.2, step: 0.01, label: 'Upper Body Lean', category: 'body' },
  hip_sway: { min: 0, max: 1.5, step: 0.01, label: 'Hip Sway', category: 'body' },
  waist_twist: { min: 0, max: 2.0, step: 0.01, label: 'Waist Twist', category: 'body' },
  torso_swivel: { min: 0, max: 1.5, step: 0.01, label: 'Torso Swivel', category: 'body' },
  arm_swing: { min: 0, max: 1.8, step: 0.01, label: 'Arm Swing', category: 'arms' },
  arm_spread: { min: 0, max: 1.5, step: 0.01, label: 'Arm Spread', category: 'arms' },
  elbow_bend: { min: 0, max: 1.6, step: 0.01, label: 'Elbow Base Bend', category: 'arms' }, // Updated label
  elbowFlexibility: { min: 0, max: 1, step: 0.01, label: 'Elbow Flexibility', category: 'arms' }, // New
  elbowMinBend: { min: -30, max: 0, step: 1, label: 'Elbow Min Bend (Hyperextension)', category: 'arms' }, // New
  elbowMaxBend: { min: 90, max: 180, step: 1, label: 'Elbow Max Bend (Flexion)', category: 'arms' }, // New
  gravity: { min: 0, max: 1, step: 0.01, label: 'Gravity / Crouch', category: 'legs' },
  verticality: { min: 0, max: 1, step: 0.01, label: 'Verticality', category: 'legs' },
  kick_up_force: { min: 0, max: 1, step: 0.01, label: 'Kick Up Force', category: 'legs' },
  foot_roll: { min: 0, max: 1, step: 0.01, label: 'Foot Roll', category: 'legs' },
  hover_height: { min: 0, max: 1, step: 0.01, label: 'Hover Height', category: 'legs' },
  toe_bend: { min: 0, max: 1.8, step: 0.01, label: 'Toe Bend', category: 'legs' },
  heavyStomp: { min: 0, max: 1, step: 0.01, label: 'Heavy Stomp', category: 'effects' },
  footDrag: { min: 0, max: 1, step: 0.01, label: 'Foot Drag', category: 'effects' },
  footSpring: { min: 0, max: 1, step: 0.01, label: 'Foot Spring', category: 'effects' },
  headAutoBend: { min: 0, max: 1, step: 0.01, label: 'Head Auto-Bend', category: 'auto' },
  headAutoStretch: { min: 0, max: 1, step: 0.01, label: 'Head Auto-Stretch', category: 'auto' },
  handsAutoBend: { min: 0, max: 1, step: 0.01, label: 'Hands Auto-Bend', category: 'auto' },
  handsAutoStretch: { min: 0, max: 1, step: 0.01, label: 'Hands Auto-Stretch', category: 'auto' },
  feetAutoBend: { min: 0, max: 1, step: 0.01, label: 'Feet Auto-Bend', category: 'auto' },
  feetAutoStretch: { min: 0, max: 1, step: 0.01, label: 'Feet Auto-Stretch', category: 'auto' },
  headVelocitySensitivity: { min: 0, max: 1, step: 0.01, label: 'Head Velocity Sensitivity', category: 'body' },
};


// =============================================================================
// GLOBAL HELPER FUNCTIONS (Declared after constants and config)
// =============================================================================

// New randomization function for Gait presets
const generateRandomGait = (template: GaitPresetTemplate): WalkingEngineGait => {
  const newGait: Partial<WalkingEngineGait> = {};
  for (const key in DEFAULT_GAIT_SETTINGS) { // Iterate over all possible gait keys
    const param = template.settings[key as keyof WalkingEngineGait];
    const config = gaitSliderConfig[key as keyof WalkingEngineGait];

    if (typeof param === 'number') {
      // Fixed value in template
      (newGait as any)[key] = param;
    } else if (param && typeof param === 'object' && 'base' in param && 'range' in param) {
      // Randomize within base +/- range
      let value = (param as ParameterRange).base + (Math.random() * 2 - 1) * (param as ParameterRange).range;
      // Clamp within overall slider config min/max
      if (config) {
        value = clamp(value, config.min, config.max);
      }
      (newGait as any)[key] = value;
    } else {
      // Fallback to default if not defined in template
      (newGait as any)[key] = (DEFAULT_GAIT_SETTINGS as any)[key];
    }
  }
  return newGait as WalkingEngineGait;
};

// New randomization function for Idle presets
const generateRandomIdle = (template: IdlePresetTemplate): IdleSettings => {
  const newIdle: Partial<IdleSettings> = {};
  for (const key in DEFAULT_IDLE_SETTINGS) {
    const param = template.settings[key as keyof IdleSettings];
    // Define broad min/max bounds for idle settings if not implicitly available
    const min = key === 'posture' ? -1 : 0;
    const max = key === 'posture' ? 1 : 1;
    // Special handling for transitionSpeed (Idle Speed) min/max
    const currentMin = key === 'transitionSpeed' ? 0.1 : min;
    const currentMax = key === 'transitionSpeed' ? 0.5 : max; // Max idle speed 0.5

    if (key === 'idlePinnedFeet') {
      // Directly assign if it's a valid string literal, otherwise fallback to default
      (newIdle as any)[key] = (template.settings.idlePinnedFeet === 'left' || template.settings.idlePinnedFeet === 'right' || template.settings.idlePinnedFeet === 'both' || template.settings.idlePinnedFeet === 'none')
        ? template.settings.idlePinnedFeet
        : DEFAULT_IDLE_SETTINGS.idlePinnedFeet; // Fallback to default
    } else if (typeof param === 'number') {
      (newIdle as any)[key] = param;
    } else if (param && typeof param === 'object' && 'base' in param && 'range' in param) {
      let value = (param as ParameterRange).base + (Math.random() * 2 - 1) * (param as ParameterRange).range;
      value = clamp(value, currentMin, currentMax);
      (newIdle as any)[key] = value;
    } else {
      (newIdle as any)[key] = (DEFAULT_IDLE_SETTINGS as any)[key];
    }
  }
  return newIdle as IdleSettings;
};


// =============================================================================
// PRESETS (Now with randomization ranges)
// =============================================================================

const gaitPresets: GaitPresetTemplate[] = [
  { 
    name: "Normal Walk",
    settings: {
      intensity: { base: 0.8, range: 0.1 }, frequency: { base: 1.2, range: 0.2 }, stride: { base: 0.7, range: 0.15 }, 
      lean: { base: 0.1, range: 0.05 }, upper_body_lean: { base: 0, range: 0.02 }, hip_sway: { base: 0.4, range: 0.1 }, 
      waist_twist: { base: 0.3, range: 0.08 }, arm_swing: { base: 0.6, range: 0.1 }, elbow_bend: { base: 0.7, range: 0.15 }, 
      arm_spread: { base: 0.1, range: 0.05 }, gravity: { base: 0.3, range: 0.05 }, verticality: { base: 0.1, range: 0.05 }, 
      kick_up_force: { base: 0.4, range: 0.1 }, foot_roll: { base: 0.6, range: 0.1 }, hover_height: { base: 0.1, range: 0.05 },
      toe_bend: { base: 0.8, range: 0.1 }, head_spin: { base: 0, range: 5 }, torso_swivel: { base: 0.3, range: 0.05 }, 
      footDrag: { base: 0.5, range: 0.1 }, footSpring: { base: 0.5, range: 0.1 }, headAutoBend: { base: 0.2, range: 0.05 }, 
      headAutoStretch: { base: 0.2, range: 0.05 }, handsAutoBend: { base: 0.3, range: 0.08 }, handsAutoStretch: { base: 0.3, range: 0.08 },
      feetAutoBend: { base: 0.4, range: 0.1 }, feetAutoStretch: { base: 0.4, range: 0.1 }, heavyStomp: { base: 0, range: 0.02 }, 
      headVelocitySensitivity: { base: 0.2, range: 0.05 }, elbowFlexibility: { base: 0.5, range: 0.1 }, 
      elbowMinBend: { base: -5, range: 2 }, elbowMaxBend: { base: 150, range: 5 }
    }
  },
  { 
    name: "Run",
    settings: {
      intensity: { base: 1.0, range: 0.15 }, frequency: { base: 1.8, range: 0.25 }, stride: { base: 1.0, range: 0.2 }, 
      lean: { base: 0.2, range: 0.08 }, upper_body_lean: { base: 0.1, range: 0.05 }, hip_sway: { base: 0.2, range: 0.05 }, 
      waist_twist: { base: 0.2, range: 0.05 }, arm_swing: { base: 0.9, range: 0.1 }, elbow_bend: { base: 0.9, range: 0.1 }, 
      arm_spread: { base: 0.2, range: 0.08 }, gravity: { base: 0.5, range: 0.1 }, verticality: { base: 0.4, range: 0.1 }, 
      kick_up_force: { base: 0.8, range: 0.1 }, foot_roll: { base: 0.8, range: 0.1 }, hover_height: { base: 0.4, range: 0.1 },
      toe_bend: { base: 1.0, range: 0.05 }, head_spin: { base: 0, range: 8 }, torso_swivel: { base: 0.5, range: 0.1 }, 
      footDrag: { base: 0.7, range: 0.1 }, footSpring: { base: 0.8, range: 0.1 }, headAutoBend: { base: 0.4, range: 0.08 }, 
      headAutoStretch: { base: 0.4, range: 0.08 }, handsAutoBend: { base: 0.6, range: 0.1 }, handsAutoStretch: { base: 0.6, range: 0.1 },
      feetAutoBend: { base: 0.8, range: 0.1 }, feetAutoStretch: { base: 0.8, range: 0.1 }, heavyStomp: { base: 0.1, range: 0.05 }, 
      headVelocitySensitivity: { base: 0.5, range: 0.1 }, elbowFlexibility: { base: 0.7, range: 0.1 } } },
  { 
    name: "Sneak",
    settings: {
      intensity: { base: 0.4, range: 0.08 }, frequency: { base: 0.8, range: 0.15 }, stride: { base: 0.4, range: 0.1 }, 
      lean: { base: 0.3, range: 0.05 }, upper_body_lean: { base: 0.2, range: 0.05 }, hip_sway: { base: 0.1, range: 0.03 }, 
      waist_twist: { base: 0.1, range: 0.03 }, arm_swing: { base: 0.2, range: 0.05 }, elbow_bend: { base: 1.2, range: 0.1 }, 
      arm_spread: { base: 0.3, range: 0.05 }, gravity: { base: 0.9, range: 0.05 }, verticality: { base: 0.05, range: 0.02 }, 
      kick_up_force: { base: 0.1, range: 0.03 }, foot_roll: { base: 0.9, range: 0.05 }, hover_height: { base: 0.5, range: 0.1 },
      toe_bend: { base: 0.4, range: 0.08 }, head_spin: { base: 0, range: 10 }, torso_swivel: { base: 0.6, range: 0.1 }, 
      footDrag: { base: 0.9, range: 0.05 }, footSpring: { base: 0.2, range: 0.05 }, headAutoBend: { base: 0.6, range: 0.1 }, 
      headAutoStretch: { base: 0.1, range: 0.03 }, handsAutoBend: { base: 0.8, range: 0.1 }, handsAutoStretch: { base: 0.1, range: 0.03 },
      feetAutoBend: { base: 0.2, range: 0.05 }, feetAutoStretch: { base: 0.1, range: 0.03 }, heavyStomp: { base: 0.5, range: 0.1 }, 
      headVelocitySensitivity: { base: 0.1, range: 0.03 } 
    }
  },
  { 
    name: "Youthful",
    settings: {
      intensity: { base: 0.6, range: 0.1 }, frequency: { base: 1.0, range: 0.15 }, stride: { base: 0.5, range: 0.1 }, 
      lean: { base: 0.05, range: 0.02 }, upper_body_lean: { base: -0.05, range: 0.02 }, hip_sway: { base: 0.3, range: 0.08 }, 
      waist_twist: { base: 0.4, range: 0.08 }, arm_swing: { base: 0.7, range: 0.1 }, elbow_bend: { base: 0.5, range: 0.1 }, 
      arm_spread: { base: 0.15, range: 0.05 }, gravity: { base: 0.4, range: 0.05 }, verticality: { base: 0.2, range: 0.05 }, 
      kick_up_force: { base: 0.6, range: 0.1 }, foot_roll: { base: 0.5, range: 0.1 }, hover_height: { base: 0.3, range: 0.08 },
      toe_bend: { base: 0.6, range: 0.1 }, head_spin: { base: 0, range: 3 }, torso_swivel: { base: 0.4, range: 0.08 }, 
      footDrag: { base: 0.3, range: 0.08 }, footSpring: { base: 0.7, range: 0.1 }, headAutoBend: { base: 0.3, range: 0.05 }, 
      headAutoStretch: { base: 0.3, range: 0.05 }, handsAutoBend: { base: 0.4, range: 0.1 }, handsAutoStretch: { base: 0.4, range: 0.1 },
      feetAutoBend: { base: 0.6, range: 0.1 }, feetAutoStretch: { base: 0.6, range: 0.1 }, heavyStomp: { base: 0, range: 0.01 }, 
      headVelocitySensitivity: { base: 0.3, range: 0.08 }, elbowFlexibility: { base: 0.8, range: 0.1 }, 
      elbowMinBend: { base: -15, range: 5 }, elbowMaxBend: { base: 175, range: 5 }
    }
  },
  { 
    name: "Elderly",
    settings: {
      intensity: { base: 0.5, range: 0.08 }, frequency: { base: 0.7, range: 0.1 }, stride: { base: 0.3, range: 0.08 }, 
      lean: { base: 0.1, range: 0.05 }, upper_body_lean: { base: 0.08, range: 0.04 }, hip_sway: { base: 0.15, range: 0.05 }, 
      waist_twist: { base: 0.1, range: 0.03 }, arm_swing: { base: 0.3, range: 0.05 }, elbow_bend: { base: 0.3, range: 0.05 }, 
      arm_spread: { base: 0.05, range: 0.02 }, gravity: { base: 0.7, range: 0.05 }, verticality: { base: 0.05, range: 0.02 }, 
      kick_up_force: { base: 0.2, range: 0.05 }, foot_roll: { base: 0.3, range: 0.08 }, hover_height: { base: 0.2, range: 0.05 },
      toe_bend: { base: 0.2, range: 0.05 }, head_spin: { base: 0, range: 2 }, torso_swivel: { base: 0.1, range: 0.03 }, 
      footDrag: { base: 0.2, range: 0.05 }, footSpring: { base: 0.2, range: 0.05 }, headAutoBend: { base: 0.1, range: 0.03 }, 
      headAutoStretch: { base: 0.1, range: 0.03 }, handsAutoBend: { base: 0.2, range: 0.05 }, handsAutoStretch: { base: 0.2, range: 0.05 },
      feetAutoBend: { base: 0.3, range: 0.08 }, feetAutoStretch: { base: 0.3, range: 0.08 }, heavyStomp: { base: 0.05, range: 0.02 }, 
      headVelocitySensitivity: { base: 0.05, range: 0.01 }, elbowFlexibility: { base: 0.2, range: 0.05 }, 
      elbowMinBend: { base: 10, range: 2 }, elbowMaxBend: { base: 110, range: 5 }
    }
  },
];

const idlePresets: IdlePresetTemplate[] = [
  { 
    name: "Relaxed", 
    settings: { 
      breathing: { base: 0.4, range: 0.05 }, weightShift: { base: 0.2, range: 0.05 }, gazeSway: { base: 0.1, range: 0.03 }, 
      tension: { base: 0.05, range: 0.01 }, fidgetFrequency: { base: 0.05, range: 0.01 }, 
      transitionSpeed: { base: 0.25, range: 0.05 }, posture: { base: 0.0, range: 0.05 }, 
      idlePinnedFeet: 'none' 
    } 
  },
  { 
    name: "Anxious", 
    settings: { 
      breathing: { base: 0.7, range: 0.1 }, weightShift: { base: 0.5, range: 0.1 }, gazeSway: { base: 0.5, range: 0.08 }, 
      tension: { base: 0.4, range: 0.08 }, fidgetFrequency: { base: 0.4, range: 0.08 }, 
      transitionSpeed: { base: 0.4, range: 0.08 }, posture: { base: -0.2, range: 0.08 }, 
      idlePinnedFeet: 'none' 
    } 
  },
  { 
    name: "Attentive", 
    settings: { 
      breathing: { base: 0.1, range: 0.03 }, weightShift: { base: 0.05, range: 0.02 }, gazeSway: { base: 0.05, range: 0.01 }, 
      tension: { base: 0.01, range: 0.005 }, fidgetFrequency: { base: 0.01, range: 0.005 }, 
      transitionSpeed: { base: 0.15, range: 0.03 }, posture: { base: 0.7, range: 0.08 }, 
      idlePinnedFeet: 'both' 
    } 
  },
  { 
    name: "Playful", 
    settings: { 
      breathing: { base: 0.5, range: 0.08 }, weightShift: { base: 0.6, range: 0.1 }, gazeSway: { base: 0.3, range: 0.05 }, 
      tension: { base: 0.2, range: 0.05 }, fidgetFrequency: { base: 0.1, range: 0.03 }, 
      transitionSpeed: { base: 0.3, range: 0.05 }, posture: { base: 0.1, range: 0.05 }, 
      idlePinnedFeet: 'none' 
    } 
  },
];


const physicsPresets: PhysicsControls[] = [
  DEFAULT_PHYSICS_CONTROLS,
  { motionSmoothing: 0.75, jointElasticity: 0.6, stabilization: 0.6, impactDamping: 0.4, bodyMass: 0.4, pendulumDrag: 0.2, bounceIntensity: 1.2 },
  { motionSmoothing: 0.95, jointElasticity: 0.9, stabilization: 0.9, impactDamping: 0.1, bodyMass: 0.8, pendulumDrag: 0.8, bounceIntensity: 0.2 },
];

const CollapsibleSection: React.FC<{ title: string; children: React.ReactNode; defaultOpen?: boolean; disabled?: boolean; }> = ({ title, children, defaultOpen = true, disabled = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div className={`flex flex-col gap-2 p-4 border rounded shadow-lg transition-all ${disabled ? 'border-ridge bg-mono-darker/50 opacity-50' : 'border-ridge bg-mono-dark'}`}>
      <button onClick={() => !disabled && setIsOpen(!isOpen)} className={`flex justify-between items-center w-full text-[10px] font-bold tracking-[0.2em] uppercase cursor-pointer transition-colors ${disabled ? 'text-mono-mid cursor-not-allowed' : `hover:text-ink text-selection`}`} disabled={disabled}>
        <span>{title}</span><span className="text-mono-mid transform transition-transform duration-200">{isOpen ? '▲' : '▼'}</span>
      </button>
      <div className={`overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}><div className="pt-2">{children}</div></div>
    </div>
  );
};

type ExportFormat = 'zip' | 'webm' | 'png';

const App: React.FC = () => {
  const [showPivots, setShowPivots] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isIkEnabled, setIsIkEnabled] = useState(true);
  const [isSlowMoActive, setIsSlowMoActive] = useState(false);
  const [targetFps, setTargetFps] = useState(TIMING.DEFAULT_TARGET_FPS);
  const [isConsoleVisible, setIsConsoleVisible] = useState(true);
  const [isLoggerVisible, setIsLoggerVisible] = useState(true);
  const [zoomIndex, setZoomIndex] = useState(UI.DEFAULT_ZOOM_INDEX);
  const [viewBox, setViewBox] = useState(`${UI.BASE_VIEWBOX.x} ${UI.BASE_VIEWBOX.y} ${UI.BASE_VIEWBOX.width} ${UI.BASE_VIEWBOX.height}`);
  const [poseDataString, setPoseDataString] = useState('');
  const [isPoseDataValid, setIsPoseDataValid] = useState(true);
  const [copyButtonText, setCopyButtonText] = useState('Copy');
  const [systemLogs, setSystemLogs] = useState<{ timestamp: string; message: string }[]>([]);
  const H = 150;
  const [animationSpeed, setAnimationSpeed] = useState(1.0);
  const [engineMode, setEngineMode] = useState<'locomotion' | 'idle'>('locomotion');
  const engineModeRef = useRef(engineMode);
  useEffect(() => { engineModeRef.current = engineMode; }, [engineMode]);
  const locomotionWeightRef = useRef(1.0);
  const transitionStartWeightRef = useRef(1.0);
  const transitionEndWeightRef = useRef(1.0);
  const modeTransitionStartTimeRef = useRef(0);
  const [activePins, setActivePins] = useState<string[]>([]);
  const [pinnedSlideOffset, setPinnedSlideOffset] = useState(150);
  const [bodyRotation, setBodyRotation] = useState(0);
  const [gravityCenter, setGravityCenter] = useState<'left' | 'center' | 'right'>('center');
  const [tensions, setTensions] = useState<Record<string, number>>({});
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const shakeOffsetRef = useRef({ x: 0, y: 0 });

  const [gait, setGait] = useState<WalkingEngineGait>(generateRandomGait(gaitPresets[0]));
  const [smoothedGait, setSmoothedGait] = useState<WalkingEngineGait>(gait);
  const [activePresetIndex, setActivePresetIndex] = useState(0);
  const gaitRef = useRef(gait);
  const smoothedGaitRef = useRef(smoothedGait);
  useEffect(() => { gaitRef.current = gait; }, [gait]);
  useEffect(() => { smoothedGaitRef.current = smoothedGait; }, [smoothedGait]);
  
  const [physicsControls, setPhysicsControls] = useState<PhysicsControls>(DEFAULT_PHYSICS_CONTROLS);
  const [smoothedPhysicsControls, setSmoothedPhysicsControls] = useState<PhysicsControls>(physicsControls);
  const physicsControlsRef = useRef(physicsControls);
  const smoothedPhysicsControlsRef = useRef(smoothedPhysicsControls);
  useEffect(() => { physicsControlsRef.current = physicsControls; }, [physicsControls]);
  useEffect(() => { smoothedPhysicsControlsRef.current = smoothedPhysicsControls; }, [smoothedPhysicsControls]);

  const [idleSettings, setIdleSettings] = useState<IdleSettings>(generateRandomIdle(idlePresets[0]));
  const [smoothedIdleSettings, setSmoothedIdleSettings] = useState<IdleSettings>(idleSettings);
  const [activeIdlePresetIndex, setActiveIdlePresetIndex] = useState(0);
  const idleSettingsRef = useRef(idleSettings);
  const smoothedIdleSettingsRef = useRef(smoothedIdleSettings);
  useEffect(() => { idleSettingsRef.current = idleSettings; }, [idleSettings]);
  useEffect(() => { smoothedIdleSettingsRef.current = smoothedIdleSettings; }, [smoothedIdleSettings]);

  const [lotteSettings, setLotteSettings] = useState<LotteSettings>(DEFAULT_LOTTE_SETTINGS);
  const lotteSettingsRef = useRef(lotteSettings);
  useEffect(() => { lotteSettingsRef.current = lotteSettings; }, [lotteSettings]);

  const [pose, setPose] = useState<WalkingEnginePose>(DEFAULT_RESTING_POSE);
  const [pivotOffsets, setPivotOffsets] = useState<WalkingEnginePivotOffsets>(DEFAULT_PIVOT_OFFSETS);
  const [props, setProps] = useState<WalkingEngineProportions>(DEFAULT_PROPORTIONS);
  const [jointModes, setJointModes] = useState<JointModesState>({});
  const jointModesRef = useRef(jointModes);
  useEffect(() => { jointModesRef.current = jointModes; }, [jointModes]);

  const locomotionStateRef = useRef<LocomotionState>({ ...INITIAL_LOCOMOTION_STATE });
  const [isTransitioningToRest, setIsTransitioningToRest] = useState(false);
  const transitionStartTimeRef = useRef(0);
  const initialPoseOnPauseRef = useRef<WalkingEnginePose | null>(null);

  const [exportFormat, setExportFormat] = useState<ExportFormat>('zip');
  const [syncToCycle, setSyncToCycle] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [recordFrameCount, setRecordFrameCount] = useState(60);
  
  const framesRecordedRef = useRef(0);
  const capturedFramesRef = useRef<string[]>([]);
  const pivotsOnBeforeRecord = useRef(false);
  const labelsOnBeforeRecord = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastPhaseRef = useRef(0);
  const hasStartedCycleCaptureRef = useRef(false);
  const isWebmRecorderStartedRef = useRef(false);

  const [draggingBoneKey, setDraggingBoneKey] = useState<keyof WalkingEnginePivotOffsets | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastFrameTimeRef = useRef(0);

  useEffect(() => { 
    const zoom = UI.ZOOM_LEVELS[zoomIndex];
    const newWidth = UI.BASE_VIEWBOX.width / zoom;
    const newHeight = UI.BASE_VIEWBOX.height / zoom;
    setViewBox(`${UI.BASE_VIEWBOX.x - (newWidth - UI.BASE_VIEWBOX.width) / 2} ${UI.BASE_VIEWBOX.y - (newHeight - UI.BASE_VIEWBOX.height) / 2} ${newWidth} ${newHeight}`);
  }, [zoomIndex]);

  useEffect(() => {
    if (!isPaused || isPoseDataValid) {
      setPoseDataString(JSON.stringify(pose, (key, value) => typeof value === 'number' ? parseFloat(value.toFixed(1)) : value, 2));
    }
  }, [pose, isPaused, isPoseDataValid]);

  const handleAnchorClick = (boneKey: keyof WalkingEnginePivotOffsets) => {
      if (boneKey !== PartName.LAnkle && boneKey !== PartName.RAnkle) return;
      setActivePins(prev => prev.includes(boneKey) ? prev.filter(k => k !== boneKey) : [...prev, boneKey]);
  };

  const transitionToMode = (targetMode: 'locomotion' | 'idle') => {
      if (engineModeRef.current !== targetMode) { 
        transitionStartWeightRef.current = locomotionWeightRef.current;
        transitionEndWeightRef.current = targetMode === 'locomotion' ? 1.0 : 0.0;
        modeTransitionStartTimeRef.current = performance.now();
        setEngineMode(targetMode);
      }
  };

  const handleIdleChange = useCallback((key: keyof IdleSettings, val: string) => {
    setIdleSettings(prev => ({ ...prev, [key]: parseFloat(val) }));
    transitionToMode('idle');
    setActiveIdlePresetIndex(-1);
  }, []); 

  const updatePivotOffset = useCallback((key: keyof WalkingEnginePivotOffsets, val: string) => setPivotOffsets(prev => ({ ...prev, [key]: parseInt(val) })), []);

  const handleCopyPoseData = useCallback(() => {
    navigator.clipboard.writeText(poseDataString).then(() => {
      setCopyButtonText('Copied!');
      setTimeout(() => setCopyButtonText('Copy'), 1500);
    });
  }, [poseDataString]);
  
  const handleTogglePause = useCallback(() => setIsPaused(p => {
    if (!p) {
      initialPoseOnPauseRef.current = pose;
      transitionStartTimeRef.current = performance.now();
      setIsTransitioningToRest(true);
      modeTransitionStartTimeRef.current = 0; 
      transitionStartWeightRef.current = 0.0;
      transitionEndWeightRef.current = 0.0;
    } else {
      setIsTransitioningToRest(false);
      transitionStartWeightRef.current = 0.0;
      transitionEndWeightRef.current = (engineModeRef.current === 'locomotion' ? 1.0 : 0.0);
      modeTransitionStartTimeRef.now();
    }
    return !p;
  }), [pose]); 

  const handleGaitChange = useCallback((key: keyof WalkingEngineGait, value: string) => { 
    setGait(currentGait => ({ ...currentGait, [key]: parseFloat(value) })); 
    transitionToMode('locomotion');
    setActivePresetIndex(-1); 
  }, []); 

  const handlePoseDataChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newString = e.target.value;
    setPoseDataString(newString);
    if (isPaused) {
        try {
            const newPoseObject = JSON.parse(newString);
            setPose(prevPose => ({ ...prevPose, ...newPoseObject }));
            setIsPoseDataValid(true);
        } catch (error) { setIsPoseDataValid(false); }
    }
  };

  useEffect(() => {
    let frame: number;
    const animate = (time: number) => {
      frame = requestAnimationFrame(animate);
      if (isZipping) return;
      
      const lotte = lotteSettingsRef.current;
      const fpsInterval = lotte.enabled && lotte.frameStepping ? 1000 / 12 : 1000 / targetFps;
      const elapsed = time - lastFrameTimeRef.current;
      if (elapsed < fpsInterval) return;
      
      const deltaTime = elapsed;
      lastFrameTimeRef.current = time - (elapsed % fpsInterval);
      
      const targetGait = gaitRef.current;
      const targetIdle = idleSettingsRef.current;
      const targetPhysics = physicsControlsRef.current;

      const newSmoothedGait = { ...smoothedGaitRef.current };
      const newSmoothedIdle = { ...smoothedIdleSettingsRef.current };
      const newSmoothedPhysics = { ...smoothedPhysicsControlsRef.current };
      let needsGaitUpdate = false, needsIdleUpdate = false, needsPhysicsUpdate = false;
      const LERP_FACTOR = 0.2;

      for (const key in targetGait) {
          const k = key as keyof WalkingEngineGait;
          if (Math.abs(targetGait[k] - newSmoothedGait[k]) > 0.001) {
              needsGaitUpdate = true;
              newSmoothedGait[k] = lerp(newSmoothedGait[k], targetGait[k], LERP_FACTOR);
          } else { newSmoothedGait[k] = targetGait[k]; }
      }
      for (const key in targetIdle) {
          const k = key as keyof IdleSettings;
          if (k === 'idlePinnedFeet') {
              if (newSmoothedIdle[k] !== targetIdle[k]) {
                  needsIdleUpdate = true;
                  newSmoothedIdle[k] = targetIdle[k];
              }
              continue;
          }
          if (Math.abs(targetIdle[k] - newSmoothedIdle[k]) > 0.001) {
              needsIdleUpdate = true;
              newSmoothedIdle[k] = lerp(newSmoothedIdle[k], targetIdle[k], LERP_FACTOR);
          } else { newSmoothedIdle[k] = targetIdle[k]; }
      }
      for (const key in targetPhysics) {
          const k = key as keyof PhysicsControls;
          if (Math.abs(targetPhysics[k] - newSmoothedPhysics[k]) > 0.001) {
              needsPhysicsUpdate = true;
              newSmoothedPhysics[k] = lerp(newSmoothedPhysics[k], targetPhysics[k], LERP_FACTOR);
          } else { newSmoothedPhysics[k] = targetPhysics[k]; }
      }

      if (needsGaitUpdate) setSmoothedGait(newSmoothedGait);
      if (needsIdleUpdate) setSmoothedIdleSettings(newSmoothedIdle);
      if (needsPhysicsUpdate) setSmoothedPhysicsControls(newSmoothedPhysics);

      const transitionElapsed = time - modeTransitionStartTimeRef.current;
      const progress = clamp(transitionElapsed / TIMING.MODE_TRANSITION_DURATION, 0, 1);
      locomotionWeightRef.current = lerp(transitionStartWeightRef.current, transitionEndWeightRef.current, easeInOutQuint(progress));
      const locWeight = locomotionWeightRef.current;

      let animationSpeedFactor = animationSpeed;
      if (isSlowMoActive) animationSpeedFactor *= 0.3;

      if (isPaused && !isRecording) {
        if (isTransitioningToRest) {
          const t = easeInOutQuint(Math.min(1, (performance.now() - transitionStartTimeRef.current) / TIMING.PAUSE_TRANSITION_DURATION));
          setPose(prevPose => {
            const newPose = { ...DEFAULT_RESTING_POSE };
            for (const key in newPose) {
              const k = key as keyof WalkingEnginePose;
              (newPose[k] as any) = lerp((initialPoseOnPauseRef.current?.[k] || 0) as number, (DEFAULT_RESTING_POSE[k] as number), t);
            }
            return newPose;
          });
          if (t >= 1) setIsTransitioningToRest(false);
        }
        return;
      }
      
      const gaitForLocomotionPhysics = engineModeRef.current === 'idle' ? { ...newSmoothedGait, frequency: 0 } : newSmoothedGait;
      const p = (time * animationSpeedFactor * 0.005 * newSmoothedGait.frequency) % (Math.PI * 2);

      const swayLimit = gaitSliderConfig.hip_sway?.max ?? 1.5;
      const twistLimit = gaitSliderConfig.waist_twist?.max ?? 2.0;
      
      // Fixed destructuring to match return type of updateLocomotionPhysics
      const locPose = updateLocomotionPhysics(p, locomotionStateRef.current, gaitForLocomotionPhysics, newSmoothedPhysics, props, activePins, pinnedSlideOffset, gravityCenter, H, isIkEnabled, locWeight);
      const idlePose = updateIdlePhysics(time, deltaTime, newSmoothedIdle, locWeight);

      const blendedPose: Partial<WalkingEnginePose> = {};
      const allPoseKeys = new Set([...Object.keys(locPose), ...Object.keys(idlePose), ...Object.keys(DEFAULT_RESTING_POSE)]) as Set<keyof WalkingEnginePose>;
      allPoseKeys.forEach(key => {
        const lVal = (locPose as any)[key] ?? 0;
        const iVal = (idlePose as any)[key] ?? 0;
        if (key === 'x_offset') blendedPose.x_offset = lerp(iVal, locPose.x_offset ?? 0, locWeight);
        else if (key === 'y_offset') blendedPose.y_offset = lerp(iVal, locPose.y_offset ?? 0, locWeight);
        else (blendedPose as any)[key] = lerp(iVal, lVal, locWeight);
      });

      const { adjustedPose, tensions: groundTensions } = applyFootGrounding(blendedPose, props, H, newSmoothedPhysics, activePins, newSmoothedIdle, gravityCenter, locWeight, deltaTime);
      setTensions(groundTensions);
      setPose(adjustedPose as WalkingEnginePose);
    };
    frame = requestAnimationFrame(animate); return () => cancelAnimationFrame(frame);
  }, [isPaused, engineMode, animationSpeed, isIkEnabled, isSlowMoActive, targetFps, pinnedSlideOffset, gravityCenter, activePins, isRecording, props, bodyRotation]);

  const poseableParts = [
    { key: 'neck', label: 'Head' }, { key: 'collar', label: 'Collar' }, { key: 'torso', label: 'Torso' }, { key: 'waist', label: 'Waist' },
    { key: PartName.LShoulder, label: 'L.Shoulder' }, { key: PartName.RShoulder, label: 'R.Shoulder' }, { key: PartName.LElbow, label: 'L.Elbow' }, { key: PartName.RElbow, label: 'R.Elbow' },
    { key: PartName.LWrist, label: 'L.Hand' }, { key: PartName.RWrist, label: 'R.Hand' }, { key: PartName.LThigh, label: 'L.Thigh' }, { key: PartName.RThigh, label: 'R.Thigh' },
    { key: PartName.LKnee, label: 'L.Knee' }, { key: PartName.RKnee, label: 'R.Knee' }, { key: PartName.LAnkle, label: 'L.Ankle' }, { key: PartName.RAnkle, label: 'R.Ankle' },
  ];

  return (
    <div className="w-full h-full flex bg-paper select-none overflow-hidden font-mono text-ink">
      {isConsoleVisible && (
        <div className="w-80 border-r border-ridge bg-mono-darker p-4 flex flex-col gap-3 custom-scrollbar overflow-y-auto shrink-0 z-20">
          <h1 className="text-xl font-archaic tracking-widest border-b border-ridge pb-2 text-ink uppercase italic">Bitruvius.Kinetic</h1>
          
          <div className="flex flex-col gap-2">
            <button onClick={handleTogglePause} className={`text-[9px] px-3 py-1 border transition-all ${isPaused ? 'bg-accent-red/20 text-accent-red border-accent-red/50' : 'bg-paper/10 border-ridge hover:bg-ridge'}`}>{isPaused ? 'RESUME' : 'PAUSE'}</button>
            <button onClick={() => setShowPivots(!showPivots)} className={`text-[9px] px-3 py-1 border transition-all ${showPivots ? 'bg-selection text-paper' : 'bg-paper/10 border-ridge'}`}>{showPivots ? 'HIDE ANCHORS' : 'SHOW ANCHORS'}</button>
          </div>

          <div className="flex gap-2">
            <button onClick={() => transitionToMode('locomotion')} className={`flex-1 text-[9px] px-3 py-1 border transition-all ${engineMode === 'locomotion' ? 'bg-selection text-paper' : 'bg-paper/10 border-ridge'}`}>WALK</button>
            <button onClick={() => transitionToMode('idle')} className={`flex-1 text-[9px] px-3 py-1 border transition-all ${engineMode === 'idle' ? 'bg-selection text-paper' : 'bg-paper/10 border-ridge'}`}>IDLE</button>
          </div>

          <CollapsibleSection title="Kinetic Posing" defaultOpen={false}>
            <div className="flex flex-col border-t border-ridge divide-y divide-ridge/20">
              {poseableParts.map(part => (
                <div key={part.key} className="flex flex-col py-1">
                  <div className="flex justify-between text-[8px] font-bold uppercase text-mono-light mb-1">
                    <span>{part.label}</span>
                    <span className="text-selection">{(pivotOffsets[part.key as keyof WalkingEnginePivotOffsets] || 0)}°</span>
                  </div>
                  <input type="range" min="-180" max="180" value={pivotOffsets[part.key as keyof WalkingEnginePivotOffsets] || 0} onChange={(e) => updatePivotOffset(part.key as keyof WalkingEnginePivotOffsets, e.target.value)} className="w-full accent-selection h-1" />
                </div>
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Idle Dynamics" defaultOpen={engineMode === 'idle'}>
            <div className="flex flex-col gap-2">
              <div className="flex gap-1 overflow-x-auto pb-1 mb-1">
                {idlePresets.map((p, i) => (
                  <button key={i} onClick={() => { setIdleSettings(generateRandomIdle(p)); transitionToMode('idle'); setActiveIdlePresetIndex(i); }} className={`text-[7px] px-2 py-1 border whitespace-nowrap uppercase ${activeIdlePresetIndex === i ? 'bg-selection text-paper border-selection' : 'border-ridge bg-paper/20'}`}>{p.name}</button>
                ))}
              </div>
              {Object.keys(DEFAULT_IDLE_SETTINGS).filter(k => k !== 'idlePinnedFeet').map(k => (
                <div key={k}>
                  <div className="flex justify-between text-[7px] font-bold uppercase text-mono-light"><span>{k}</span>
                    <span className="text-selection">{(idleSettings[k as keyof IdleSettings] as number).toFixed(2)}</span>
                  </div>
                  <input type="range" min="0" max="1" step="0.01" value={(idleSettings as any)[k]} onChange={(e) => handleIdleChange(k as keyof IdleSettings, e.target.value)} className="w-full h-1 accent-selection" />
                </div>
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Advanced Locomotion" defaultOpen={engineMode === 'locomotion'}>
            <div className="flex flex-col gap-2">
              <div className="flex gap-1 overflow-x-auto pb-1 mb-1">
                {gaitPresets.map((p, i) => (
                  <button key={i} onClick={() => { setGait(generateRandomGait(p)); transitionToMode('locomotion'); setActivePresetIndex(i); }} className={`text-[7px] px-2 py-1 border whitespace-nowrap uppercase ${activePresetIndex === i ? 'bg-selection text-paper border-selection' : 'border-ridge bg-paper/20'}`}>{p.name}</button>
                ))}
              </div>
              <div className="h-64 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                {(Object.keys(gaitSliderConfig) as Array<keyof WalkingEngineGait>).map(k => {
                  const conf = gaitSliderConfig[k]!;
                  return (
                    <div key={k}>
                      <div className="flex justify-between text-[7px] font-bold uppercase text-mono-light"><span>{conf.label}</span><span className="text-selection">{gait[k].toFixed(2)}</span></div>
                      <input type="range" min={conf.min} max={conf.max} step={conf.step} value={gait[k]} onChange={(e) => handleGaitChange(k, e.target.value)} className="w-full h-1 accent-selection" />
                    </div>
                  );
                })}
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Anatomical Manifest" defaultOpen={false}>
            <div className="flex flex-col gap-2">
              <span className="text-[7px] font-bold text-mono-light uppercase">Procedural JSON Interface</span>
              <textarea value={poseDataString} onChange={handlePoseDataChange} disabled={!isPaused} spellCheck={false} className={`w-full h-48 bg-mono-darker border border-ridge p-2 text-[9px] font-mono resize-none focus:outline-none transition-all ${isPaused ? 'text-ink border-selection' : 'text-mono-mid opacity-60'}`} />
              <div className="flex gap-1">
                <button onClick={handleCopyPoseData} className="flex-1 text-[8px] py-1 border border-ridge uppercase font-bold">{copyButtonText}</button>
                <button onClick={() => { setPose(DEFAULT_RESTING_POSE); setIsPaused(true); }} className="flex-1 text-[8px] py-1 border border-ridge uppercase font-bold">Reset</button>
              </div>
            </div>
          </CollapsibleSection>
        </div>
      )}

      <div className={`flex-1 relative overflow-hidden cursor-crosshair`}>
        <button onClick={() => setIsConsoleVisible(!isConsoleVisible)} className="absolute top-4 left-4 z-50 p-2 bg-mono-darker/50 hover:bg-mono-darker rounded-full transition-all text-ink">{isConsoleVisible ? '✕' : '☰'}</button>
        
        <svg ref={svgRef} viewBox={viewBox} className="w-full h-full relative z-10">
          <g transform={`translate(${pose.x_offset}, ${500 - (MANNEQUIN_LOCAL_FLOOR_Y * H) + pose.y_offset})`}>
            <Mannequin 
              pose={pose} bodyRotation={bodyRotation} pivotOffsets={pivotOffsets} props={props} 
              showPivots={showPivots} baseUnitH={H} onAnchorMouseDown={(k) => handleAnchorClick(k)} 
              draggingBoneKey={draggingBoneKey} isPaused={isPaused} activePins={activePins} tensions={tensions} jointModes={jointModes} lotteSettings={DEFAULT_LOTTE_SETTINGS} 
            />
          </g>
        </svg>

        <div className="absolute bottom-4 left-4 w-72 pointer-events-none opacity-80">
          <SystemLogger logs={systemLogs} isVisible={isLoggerVisible} />
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
};

export default App;
