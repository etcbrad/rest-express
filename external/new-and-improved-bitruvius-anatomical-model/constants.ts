
import { PartName, Pose, Vector2D, JointLimits } from './types';

export const SCALE_FACTOR = 3.5; 

export const HEAD_UNIT = 50 * SCALE_FACTOR;

export const ANATOMY = {
  HEAD: 1.0 * HEAD_UNIT,
  HEAD_BASE_WIDTH: 0.3 * HEAD_UNIT,
  HEAD_TOP_WIDTH: 0.6 * HEAD_UNIT,
  HEAD_NECK_GAP_OFFSET: 0.1 * HEAD_UNIT,
  COLLAR: 0.25 * HEAD_UNIT, 
  COLLAR_WIDTH: 1.3 * HEAD_UNIT, 
  TORSO: 1.3 * HEAD_UNIT,
  TORSO_WIDTH: 0.9 * HEAD_UNIT, 
  WAIST: 1.1 * HEAD_UNIT,
  WAIST_WIDTH: 1.0 * HEAD_UNIT,
  UPPER_ARM: 1.8 * HEAD_UNIT,
  LOWER_ARM: 1.5 * HEAD_UNIT,
  HAND: 0.7 * HEAD_UNIT,
  LEG_UPPER: 2.3 * HEAD_UNIT,
  LEG_LOWER: 1.9 * HEAD_UNIT,
  FOOT: 0.9 * HEAD_UNIT,
  SHOULDER_WIDTH: 1.3 * HEAD_UNIT, 
  HIP_WIDTH: 1.0 * HEAD_UNIT,
  ROOT_SIZE: 0.2 * HEAD_UNIT, 
  LIMB_WIDTH_ARM: 0.25 * HEAD_UNIT,
  LIMB_WIDTH_FOREARM: 0.2 * HEAD_UNIT,
  LIMB_WIDTH_THIGH: 0.4 * HEAD_UNIT,
  LIMB_WIDTH_CALF: 0.3 * HEAD_UNIT,
  HAND_WIDTH: 0.4 * HEAD_UNIT,
  FOOT_WIDTH: 0.5 * HEAD_UNIT,
  EFFECTOR_WIDTH: 0.2 * HEAD_UNIT,
};

export const RIGGING = {
  R_SHOULDER_X_OFFSET: 0.5 * ANATOMY.COLLAR_WIDTH,
  L_SHOULDER_X_OFFSET: -0.5 * ANATOMY.COLLAR_WIDTH,
  SHOULDER_Y_LEVEL: -ANATOMY.COLLAR, 
};

export const IK_DRAG_THRESHOLD = 4;
export const OOB_MARGIN = 500 * SCALE_FACTOR; 

export const IK_MAX_ITERATIONS = 40;
export const IK_TOLERANCE = 1.0;
export const BASE_ROTATIONS: Record<string, number> = {};

export const PHYSICS_V3 = {
  GRAVITY: 0.35 * SCALE_FACTOR, 
  AIR_RESISTANCE: 0.96,
  TERMINAL_VELOCITY: 15.0 * SCALE_FACTOR,
  MASS_MAP: {
    [PartName.Torso]: 0.35,
    [PartName.Waist]: 0.35,
    [PartName.Head]: 0.08,
    [PartName.Collar]: 0.04,
    [PartName.RShoulder]: 0.02,
    [PartName.LShoulder]: 0.02,
    [PartName.RElbow]: 0.02,
    [PartName.LElbow]: 0.02,
    [PartName.RThigh]: 0.04,
    [PartName.LThigh]: 0.04,
    [PartName.RSkin]: 0.02,
    [PartName.LSkin]: 0.02,
    [PartName.RWrist]: 0.01,
    [PartName.LWrist]: 0.01,
    [PartName.RAnkle]: 0.01,
    [PartName.LAnkle]: 0.01,
  } as Record<PartName, number>
};

export const PHYSICS = {
  ELASTIC_STIFFNESS: 0.75, 
  ELASTIC_DAMPING: 0.85, 
  SLOW_MO_STIFFNESS: 0.005,
  SLOW_MO_DAMPING: 0.998,   
  RAGDOLL_STIFFNESS: 0.1,
  RAGDOLL_DAMPING: 0.4,    
  COLLAPSE_STIFFNESS: 0.3, 
  COLLAPSE_DAMPING: 0.9,   
  SETTLE_THRESHOLD: 0.05,
};

export const TIPTOE = {
  COUNTER_ROTATE_RATIO: 1.6,
  TENSION_THRESHOLD: 35,
  TENSION_PINK: "#FF00FF",
  ARCH_SCALE_MAX: 1.25,
};

export const GROUND_PLANE_Y = 1000 * SCALE_FACTOR;
export const TOE_PLANE_Y = GROUND_PLANE_Y + ANATOMY.FOOT * 1.5;

export const GROUND_STRIP_HEIGHT = 15 * SCALE_FACTOR;
export const GROUND_STRIP_COLOR = "rgba(100, 100, 100, 0.4)";
export const TOE_PLANE_COLOR = "rgba(255, 68, 68, 0.15)";
export const GT_ZONE_COLOR = "rgba(139, 195, 74, 0.05)";

export const RESET_POSE: Pose = {
  root: { x: 0, y: GROUND_PLANE_Y - (ANATOMY.LEG_UPPER + ANATOMY.LEG_LOWER) },
  bodyRotation: 0,
  waist: 0,
  torso: 0,
  collar: 0,
  head: 0,
  lShoulder: 0,
  lForearm: 0,
  lWrist: 0,
  rShoulder: 0,
  rForearm: 0,
  rWrist: 0,
  lThigh: 0,
  lCalf: 0,
  lAnkle: 0,
  rThigh: 0,
  rCalf: 0,
  rAnkle: 0,
};

export const JOINT_LIMITS: JointLimits = {
  [PartName.Waist]: { min: -45, max: 45 }, 
  [PartName.Torso]: { min: -90, max: 90 }, 
  [PartName.Collar]: { min: -60, max: 60 }, 
  [PartName.Head]: { min: -135, max: 135 }, 
  [PartName.RShoulder]: { min: -360, max: 360 }, 
  [PartName.RElbow]: { min: -170, max: 170 },         
  [PartName.RWrist]: { min: -90, max: 90 }, 
  [PartName.LShoulder]: { min: -360, max: 360 }, 
  [PartName.LElbow]: { min: -170, max: 170 },
  [PartName.LWrist]: { min: -90, max: 90 }, 
  [PartName.RThigh]: { min: -180, max: 180 }, 
  [PartName.RSkin]: { min: -170, max: 170 },           
  [PartName.RAnkle]: { min: -180, max: 180 }, 
  [PartName.LThigh]: { min: -180, max: 180 },
  [PartName.LSkin]: { min: -170, max: 170 },
  [PartName.LAnkle]: { min: -180, max: 180 },
};

export const COLORS = {
  GREEN_CURL: "#8BC34A",       
  PURPLE_STRETCH: "#99BBE0",   
  ANCHOR_RED: "#FF4444",       
  SELECTION: "#00BFFF",        
  EXTREMITY_WHITE: "#FFFFFF",   
  MEDIUM_GRAY_BICEP: "#C0C0C0",        
  DARKER_GRAY_FOREARM: "#A0A0A0",      
  DARK_GRAY_THIGH: "#B0B0B0",          
  VERY_DARK_GRAY_SHIN: "#D0D0D0",      
  OLIVE_COLLAR: "#7A8C5B",    
  CORE_MEDIUM_GRAY_TORSO: "#808080",   
  CORE_LIGHT_GRAY_WAIST: "#909090",    
  DEFAULT_FILL: "#000000", 
  TENSION_PINK: "#FF00FF",
  SHADOW: "rgba(0, 0, 0, 0.45)",
};
