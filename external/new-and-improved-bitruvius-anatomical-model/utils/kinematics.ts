
import { ANATOMY, BASE_ROTATIONS, RIGGING, JOINT_LIMITS, IK_MAX_ITERATIONS, IK_TOLERANCE, TOE_PLANE_Y, TIPTOE, PHYSICS_V3 } from '../constants';
import { PartName, Pose, Vector2D, JointConstraint } from '../types';

export const lerp = (start: number, end: number, t: number): number => start * (1 - t) + end * t;

export const getShortestAngleDiffDeg = (currentDeg: number, startDeg: number): number => {
  let diff = currentDeg - startDeg;
  diff = ((diff % 360) + 360) % 360; 
  if (diff > 180) diff -= 360;
  return diff;
};

const rad = (deg: number): number => deg * Math.PI / 180;
const deg = (rad: number): number => rad * 180 / Math.PI;

export const distance = (p1: Vector2D, p2: Vector2D): number => {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
};

const rotateVec = (x: number, y: number, angleDeg: number): Vector2D => {
  const r = rad(angleDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: x * c - y * s, y: x * s + y * c };
};
const addVec = (v1: Vector2D, v2: Vector2D): Vector2D => ({ x: v1.x + v2.x, y: v1.y + v2.y });
const subVec = (v1: Vector2D, v2: Vector2D): Vector2D => ({ x: v1.x - v2.x, y: v1.y - v2.y });
const scaleVec = (v: Vector2D, s: number): Vector2D => ({ x: v.x * s, y: v.y * s });

export const getTotalRotation = (key: string, pose: Pose): number => (BASE_ROTATIONS[key as keyof typeof BASE_ROTATIONS] || 0) + ((pose as any)[key] || 0);

const calculateBoneGlobalPositions = (
  parentGlobalPos: Vector2D,
  parentGlobalAngle: number,
  boneTotalLocalRotation: number,
  boneLength: number,
  boneOffset: Vector2D = { x: 0, y: 0 },
  isUpwardDrawing: boolean = false
): { globalStartPoint: Vector2D; globalEndPoint: Vector2D; childInheritedGlobalAngle: number } => {
  const rotatedOffset = rotateVec(boneOffset.x, boneOffset.y, parentGlobalAngle);
  const globalStartPoint = addVec(parentGlobalPos, rotatedOffset);
  const boneGlobalAngleForItsBody = parentGlobalAngle + boneTotalLocalRotation;
  const y_direction = isUpwardDrawing ? -1 : 1;
  const boneVector = rotateVec(0, boneLength * y_direction, boneGlobalAngleForItsBody);
  const globalEndPoint = addVec(globalStartPoint, boneVector);
  const childInheritedGlobalAngle = parentGlobalAngle + boneTotalLocalRotation;
  return { globalStartPoint, globalEndPoint, childInheritedGlobalAngle };
};

export const getJointPositions = (pose: Pose, pin?: string) => {
  const { root } = pose;
  const offsets = pose.offsets || {};
  const bodyRotation = getTotalRotation('bodyRotation', pose);

  const solvePass = (baseRoot: Vector2D) => {
    // Core Chain: Waist (Root) -> Torso -> Collar
    const waistCalc = calculateBoneGlobalPositions(baseRoot, bodyRotation, getTotalRotation(PartName.Waist, pose), ANATOMY.WAIST, offsets[PartName.Waist], true);
    const torsoCalc = calculateBoneGlobalPositions(waistCalc.globalEndPoint, waistCalc.childInheritedGlobalAngle, getTotalRotation(PartName.Torso, pose), ANATOMY.TORSO, offsets[PartName.Torso], true);
    
    // Collar Pivot is the base of the neck/yoke
    const collarPivot = torsoCalc.globalEndPoint;
    const collarCalc = calculateBoneGlobalPositions(collarPivot, torsoCalc.childInheritedGlobalAngle, getTotalRotation(PartName.Collar, pose), ANATOMY.COLLAR, offsets[PartName.Collar], true);
    const collarAngle = collarCalc.childInheritedGlobalAngle;

    // Head is at the tip of the collar stem
    const headPivot = collarCalc.globalEndPoint;
    const headGlobalAngle = collarAngle + getTotalRotation(PartName.Head, pose);
    const headTip = addVec(headPivot, rotateVec(0, -ANATOMY.HEAD, headGlobalAngle));

    const getArmJoints = (isRight: boolean) => {
      // Arms attach to the yoke laterally, relative to the collar pivot
      const shoulderX = isRight ? RIGGING.R_SHOULDER_X_OFFSET : RIGGING.L_SHOULDER_X_OFFSET;
      const sAttach = addVec(collarPivot, rotateVec(shoulderX, RIGGING.SHOULDER_Y_LEVEL, collarAngle));
      
      const upperArmCalc = calculateBoneGlobalPositions(sAttach, collarAngle, getTotalRotation(isRight ? PartName.RShoulder : PartName.LShoulder, pose), ANATOMY.UPPER_ARM, offsets[isRight ? PartName.RShoulder : PartName.LShoulder], false);
      const forearmCalc = calculateBoneGlobalPositions(upperArmCalc.globalEndPoint, upperArmCalc.childInheritedGlobalAngle, (pose as any)[isRight ? 'rForearm' : 'lForearm'] || 0, ANATOMY.LOWER_ARM, offsets[isRight ? PartName.RElbow : PartName.LElbow], false);
      const handTip = addVec(forearmCalc.globalEndPoint, rotateVec(0, ANATOMY.HAND, forearmCalc.childInheritedGlobalAngle + ((pose as any)[isRight ? 'rWrist' : 'lWrist'] || 0)));
      
      return { shoulder: sAttach, elbow: upperArmCalc.globalEndPoint, wrist: forearmCalc.globalEndPoint, hand: handTip };
    };

    const getLegJoints = (isRight: boolean) => {
      const thighCalc = calculateBoneGlobalPositions(baseRoot, bodyRotation, getTotalRotation(isRight ? PartName.RThigh : PartName.LThigh, pose), ANATOMY.LEG_UPPER, offsets[isRight ? PartName.RThigh : PartName.LThigh], false);
      const calfCalc = calculateBoneGlobalPositions(thighCalc.globalEndPoint, thighCalc.childInheritedGlobalAngle, (pose as any)[isRight ? 'rCalf' : 'lCalf'] || 0, ANATOMY.LEG_LOWER, offsets[isRight ? PartName.RSkin : PartName.LSkin], false);
      
      const calfLocalRotation = (pose as any)[isRight ? 'rCalf' : 'lCalf'] || 0;
      const ankleManualRotation = (pose as any)[isRight ? PartName.RAnkle : PartName.LAnkle] || 0;
      const tiptoeCorrection = -calfLocalRotation * TIPTOE.COUNTER_ROTATE_RATIO;
      
      const ankleGlobalAngle = calfCalc.childInheritedGlobalAngle + ankleManualRotation + tiptoeCorrection;
      const footTip = addVec(calfCalc.globalEndPoint, rotateVec(0, ANATOMY.FOOT, ankleGlobalAngle));
      return { hip: baseRoot, knee: thighCalc.globalEndPoint, ankle: calfCalc.globalEndPoint, footTip };
    };

    const rArm = getArmJoints(true);
    const lArm = getArmJoints(false);
    const rLeg = getLegJoints(true);
    const lLeg = getLegJoints(false);

    return {
      root: baseRoot, waist: baseRoot, torso: waistCalc.globalEndPoint, collar: collarPivot, head: headPivot,
      rShoulder: rArm.shoulder, rElbow: rArm.elbow, rWrist: rArm.wrist, rHandTip: rArm.hand,
      lShoulder: lArm.shoulder, lElbow: lArm.elbow, lWrist: lArm.wrist, lHandTip: lArm.hand,
      rThigh: baseRoot, rSkin: rLeg.knee, rAnkle: rLeg.ankle, rFootTip: rLeg.footTip,
      lThigh: baseRoot, lSkin: lLeg.knee, lAnkle: lLeg.ankle, lFootTip: lLeg.footTip,
      headTip
    };
  };

  const initialJoints = solvePass(root);
  
  if (pin === 'lFootTip' || pin === 'rFootTip') {
    const tip = initialJoints[pin as keyof typeof initialJoints] as Vector2D;
    const dy = TOE_PLANE_Y - tip.y;
    return solvePass({ x: root.x, y: root.y + dy });
  }

  return initialJoints;
};

// Implemented missing utility function to constrain root to the viewport
export const constrainRootToViewBox = (pos: Vector2D, viewBox: { x: number, y: number, width: number, height: number }): Vector2D => {
  const margin = 150;
  return {
    x: Math.max(viewBox.x + margin, Math.min(viewBox.x + viewBox.width - margin, pos.x)),
    y: Math.max(viewBox.y + margin, Math.min(viewBox.y + viewBox.height - margin, pos.y)),
  };
};

export const calculateCenterOfMass = (joints: any): Vector2D => {
  let totalMass = 0;
  let weightedX = 0;
  let weightedY = 0;
  (Object.keys(PHYSICS_V3.MASS_MAP) as PartName[]).forEach(part => {
    const jointPos = joints[part];
    const mass = PHYSICS_V3.MASS_MAP[part];
    if (jointPos) {
      weightedX += jointPos.x * mass;
      weightedY += jointPos.y * mass;
      totalMass += mass;
    }
  });
  return { x: weightedX / totalMass, y: weightedY / totalMass };
};

export const getPartGlobalAngles = (pose: Pose) => {
  const angles: { [key: string]: number } = {};
  const bodyRotation = getTotalRotation('bodyRotation', pose);
  const waistGlobal = bodyRotation + getTotalRotation(PartName.Waist, pose);
  const torsoGlobal = waistGlobal + getTotalRotation(PartName.Torso, pose);
  const collarGlobal = torsoGlobal + getTotalRotation(PartName.Collar, pose);
  angles[PartName.Waist] = waistGlobal;
  angles[PartName.Torso] = torsoGlobal;
  angles[PartName.Collar] = collarGlobal;
  angles[PartName.Head] = collarGlobal + getTotalRotation(PartName.Head, pose);

  const processArm = (isRight: boolean) => {
    const sKey = isRight ? PartName.RShoulder : PartName.LShoulder;
    const eKey = isRight ? PartName.RElbow : PartName.LElbow;
    const wKey = isRight ? PartName.RWrist : PartName.LWrist;
    const sAngle = collarGlobal + getTotalRotation(sKey, pose);
    const fAngle = sAngle + ((pose as any)[isRight ? 'rForearm' : 'lForearm'] || 0);
    const wAngle = fAngle + ((pose as any)[isRight ? 'rWrist' : 'lWrist'] || 0);
    angles[sKey] = sAngle;
    angles[eKey] = fAngle;
    angles[wKey] = wAngle;
  };
  processArm(true);
  processArm(false);

  const processLeg = (isRight: boolean) => {
    const tKey = isRight ? PartName.RThigh : PartName.LThigh;
    const sKey = isRight ? PartName.RSkin : PartName.LSkin;
    const aKey = isRight ? PartName.RAnkle : PartName.LAnkle;
    const tAngle = bodyRotation + getTotalRotation(tKey, pose);
    const sAngle = tAngle + ((pose as any)[isRight ? 'rCalf' : 'lCalf'] || 0);
    const tiptoeCorrection = -((pose as any)[isRight ? 'rCalf' : 'lCalf'] || 0) * TIPTOE.COUNTER_ROTATE_RATIO;
    const aAngle = sAngle + ((pose as any)[isRight ? 'rAnkle' : 'lAnkle'] || 0) + tiptoeCorrection;
    angles[tKey] = tAngle;
    angles[sKey] = sAngle;
    angles[aKey] = aAngle;
  };
  processLeg(true);
  processLeg(false);
  return angles;
};

export const solveArmIK = (target: Vector2D, isRight: boolean, pose: Pose, jointModes: Record<PartName, JointConstraint>, isLimitlessMode: boolean) => {
  const joints = getJointPositions(pose);
  const angles = getPartGlobalAngles(pose);
  const shoulderPos = isRight ? joints.rShoulder : joints.lShoulder;
  const baseAngle = angles[PartName.Collar];

  const L1 = ANATOMY.UPPER_ARM;
  const L2 = ANATOMY.LOWER_ARM;
  const D = distance(shoulderPos, target);

  if (D >= L1 + L2) {
    const angleToTarget = deg(Math.atan2(target.y - shoulderPos.y, target.x - shoulderPos.x));
    return { [isRight ? 'rShoulder' : 'lShoulder']: angleToTarget - baseAngle, [isRight ? 'rForearm' : 'lForearm']: 0 };
  }

  const cos2 = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2);
  const angle2Rad = Math.acos(Math.max(-1, Math.min(1, cos2)));
  const angle2 = isRight ? -deg(angle2Rad) : deg(angle2Rad);

  const angleToTargetRad = Math.atan2(target.y - shoulderPos.y, target.x - shoulderPos.x);
  const cos1 = (D * D + L1 * L1 - L2 * L2) / (2 * D * L1);
  const angle1Rad = Math.acos(Math.max(-1, Math.min(1, cos1)));
  const angle1 = deg(angleToTargetRad + (isRight ? angle1Rad : -angle1Rad));

  return { [isRight ? 'rShoulder' : 'lShoulder']: angle1 - baseAngle, [isRight ? 'rForearm' : 'lForearm']: angle2 };
};

export const solveLegIK = (target: Vector2D, isRight: boolean, pose: Pose, jointModes: Record<PartName, JointConstraint>, isLimitlessMode: boolean) => {
  const joints = getJointPositions(pose);
  const bodyRotation = getTotalRotation('bodyRotation', pose);
  const hipPos = joints.root;

  const L1 = ANATOMY.LEG_UPPER;
  const L2 = ANATOMY.LEG_LOWER;
  const D = distance(hipPos, target);

  if (D >= L1 + L2) {
    const angleToTarget = deg(Math.atan2(target.y - hipPos.y, target.x - hipPos.x));
    return { [isRight ? 'rThigh' : 'lThigh']: angleToTarget - bodyRotation, [isRight ? 'rCalf' : 'lCalf']: 0 };
  }

  const cos2 = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2);
  const angle2Rad = Math.acos(Math.max(-1, Math.min(1, cos2)));
  const angle2 = isRight ? deg(angle2Rad) : -deg(angle2Rad);

  const angleToTargetRad = Math.atan2(target.y - hipPos.y, target.x - hipPos.x);
  const cos1 = (D * D + L1 * L1 - L2 * L2) / (2 * D * L1);
  const angle1Rad = Math.acos(Math.max(-1, Math.min(1, cos1)));
  const angle1 = deg(angleToTargetRad + (isRight ? -angle1Rad : angle1Rad));

  return { [isRight ? 'rThigh' : 'lThigh']: angle1 - bodyRotation, [isRight ? 'rCalf' : 'lCalf']: angle2 };
};
