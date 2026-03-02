
import { ANATOMY, BASE_ROTATIONS, RIGGING } from '../constants';
import { PartName, Pose, Vector2D, AnchorName, JointConstraint, CHILD_MAP } from '../types';

export const lerp = (start: number, end: number, t: number): number => start * (1 - t) + end * t;

/**
 * Calculates shortest angular difference between two angles in degrees.
 */
export const getShortestAngleDiffDeg = (currentDeg: number, startDeg: number): number => {
  let diff = currentDeg - startDeg;
  diff = ((diff % 360) + 360) % 360; 
  if (diff > 180) diff -= 360;
  return diff;
};

export const lerpAngleShortestPath = (a: number, b: number, t: number): number => {
  const normalize = (angle: number) => ((angle % 360) + 360) % 360;
  let start = normalize(a);
  let end = normalize(b);
  let delta = end - start;
  if (delta > 180) delta -= 360;
  else if (delta < -180) delta += 360;
  return a + delta * t;
};

const rad = (deg: number): number => deg * Math.PI / 180;
const deg = (rad: number): number => rad * 180 / Math.PI;
const rotateVec = (x: number, y: number, angleDeg: number): Vector2D => {
  const r = rad(angleDeg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: x * c - y * s, y: x * s + y * c };
};
const addVec = (v1: Vector2D, v2: Vector2D): Vector2D => ({ x: v1.x + v2.x, y: v1.y + v2.y });

export const getTotalRotation = (key: string, pose: Pose): number => 
  (BASE_ROTATIONS[key as keyof typeof BASE_ROTATIONS] || 0) + ((pose as any)[key] || 0);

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
  const boneGlobalAngle = parentGlobalAngle + boneTotalLocalRotation;
  const y_dir = isUpwardDrawing ? -1 : 1;
  const boneVector = rotateVec(0, boneLength * y_dir, boneGlobalAngle);
  const globalEndPoint = addVec(globalStartPoint, boneVector);
  return { globalStartPoint, globalEndPoint, childInheritedGlobalAngle: boneGlobalAngle };
};

/**
 * Apply Curl/Stretch kinetic behaviors to child joints when a parent joint rotates.
 */
export const applyKineticBehaviors = (
  pose: Pose,
  changedPart: PartName,
  angleDelta: number,
  jointModes: Record<PartName, JointConstraint>,
  resonance: number = 1.0
): Pose => {
  const newPose = { ...pose };
  const children = CHILD_MAP[changedPart];
  if (!children) return newPose;

  children.forEach(child => {
    const mode = jointModes[child];
    if (mode === 'fk') return;

    const poseKey = child === PartName.RElbow ? 'rForearm' : 
                    child === PartName.LElbow ? 'lForearm' : 
                    child === PartName.RSkin ? 'rCalf' : 
                    child === PartName.LSkin ? 'lCalf' : 
                    (child as string);

    if (mode === 'stretch') {
      // Counter-rotate to maintain world orientation
      (newPose as any)[poseKey] = ((newPose as any)[poseKey] || 0) - (angleDelta * resonance);
    } else if (mode === 'curl') {
      // Exaggerate fold (rotate same direction as parent)
      (newPose as any)[poseKey] = ((newPose as any)[poseKey] || 0) + (angleDelta * resonance);
    }
  });

  return newPose;
};

const _calculateGlobalJointPositions = (
    baseRoot: Vector2D,
    baseBodyRotation: number,
    pose: Pose
): Record<string, Vector2D> => {
    const offsets = pose.offsets || {};

    const waistCalc = calculateBoneGlobalPositions(baseRoot, baseBodyRotation, getTotalRotation(PartName.Waist, pose), ANATOMY.WAIST, offsets[PartName.Waist], true);
    const torsoCalc = calculateBoneGlobalPositions(waistCalc.globalEndPoint, waistCalc.childInheritedGlobalAngle, getTotalRotation(PartName.Torso, pose), ANATOMY.TORSO, offsets[PartName.Torso], true);
    const collarCalc = calculateBoneGlobalPositions(torsoCalc.globalEndPoint, torsoCalc.childInheritedGlobalAngle, getTotalRotation(PartName.Collar, pose), ANATOMY.COLLAR, offsets[PartName.Collar], true);
    const collarAngle = collarCalc.childInheritedGlobalAngle;
    const collarEnd = collarCalc.globalEndPoint;

    const headPivot = addVec(collarEnd, rotateVec(0, -ANATOMY.HEAD_NECK_GAP_OFFSET, collarAngle));
    const headGlobalAngle = collarAngle + getTotalRotation(PartName.Head, pose);
    const headTip = addVec(headPivot, rotateVec(0, -ANATOMY.HEAD, headGlobalAngle));

    const getArmJoints = (isRight: boolean) => {
        const side = isRight ? 'r' : 'l';
        const sX = isRight ? RIGGING.R_SHOULDER_X_OFFSET_FROM_COLLAR_CENTER : RIGGING.L_SHOULDER_X_OFFSET_FROM_COLLAR_CENTER;
        // Shoulder pinning remains unchanged: locks to collar corners
        const shoulderAttach = addVec(collarEnd, rotateVec(sX, RIGGING.SHOULDER_Y_OFFSET_FROM_COLLAR_END, collarAngle));
        const upperArmCalc = calculateBoneGlobalPositions(shoulderAttach, collarAngle, getTotalRotation(isRight ? PartName.RShoulder : PartName.LShoulder, pose), ANATOMY.UPPER_ARM, offsets[isRight ? PartName.RShoulder : PartName.LShoulder], false);
        const forearmCalc = calculateBoneGlobalPositions(upperArmCalc.globalEndPoint, upperArmCalc.childInheritedGlobalAngle, getTotalRotation(isRight ? 'rForearm' : 'lForearm', pose), ANATOMY.LOWER_ARM, offsets[isRight ? PartName.RElbow : PartName.LElbow], false);
        const handAngle = forearmCalc.childInheritedGlobalAngle + getTotalRotation(isRight ? PartName.RWrist : PartName.LWrist, pose);
        const handTip = addVec(forearmCalc.globalEndPoint, rotateVec(0, ANATOMY.HAND, handAngle));
        return { shoulder: shoulderAttach, elbow: upperArmCalc.globalEndPoint, wrist: forearmCalc.globalEndPoint, hand: handTip };
    };

    const getLegJoints = (isRight: boolean) => {
        const thighCalc = calculateBoneGlobalPositions(baseRoot, baseBodyRotation, getTotalRotation(isRight ? PartName.RThigh : PartName.LThigh, pose), ANATOMY.LEG_UPPER, offsets[isRight ? PartName.RThigh : PartName.LThigh], false);
        const calfCalc = calculateBoneGlobalPositions(thighCalc.globalEndPoint, thighCalc.childInheritedGlobalAngle, getTotalRotation(isRight ? 'rCalf' : 'lCalf', pose), ANATOMY.LEG_LOWER, offsets[isRight ? PartName.RSkin : PartName.LSkin], false);
        const ankleAngle = calfCalc.childInheritedGlobalAngle + getTotalRotation(isRight ? PartName.RAnkle : PartName.LAnkle, pose);
        const footTip = addVec(calfCalc.globalEndPoint, rotateVec(0, ANATOMY.FOOT, ankleAngle));
        return { hip: baseRoot, knee: thighCalc.globalEndPoint, ankle: calfCalc.globalEndPoint, footTip };
    };

    const rArm = getArmJoints(true);
    const lArm = getArmJoints(false);
    const rLeg = getLegJoints(true);
    const lLeg = getLegJoints(false);

    return {
        root: baseRoot,
        waist: baseRoot,
        torso: waistCalc.globalEndPoint,
        collar: torsoCalc.globalEndPoint,
        head: headPivot,
        rShoulder: rArm.shoulder,
        rElbow: rArm.elbow,
        rWrist: rArm.wrist,
        lShoulder: lArm.shoulder,
        lElbow: lArm.elbow,
        lWrist: lArm.wrist,
        rThigh: baseRoot,
        [PartName.RSkin]: rLeg.knee,
        rAnkle: rLeg.ankle,
        lThigh: baseRoot,
        [PartName.LSkin]: lLeg.knee,
        lAnkle: lLeg.ankle,
        headTip,
        rFootTip: rLeg.footTip,
        lFootTip: lLeg.footTip,
        rHandTip: rArm.hand,
        lHandTip: lArm.hand,
    };
};

/**
 * Calculates global positions of all joints, adjusted for the active pin.
 * If a joint is pinned, its position remains fixed while the root shifts to accommodate rotation.
 */
export const getJointPositions = (pose: Pose, activePin: AnchorName): Record<string, Vector2D> => {
    const inputRoot = pose.root;
    const inputBodyRotation = getTotalRotation('bodyRotation', pose);

    // If pinning root, just return standard calc.
    if (activePin === 'root' || activePin === PartName.Waist) {
        return _calculateGlobalJointPositions(inputRoot, inputBodyRotation, pose);
    }

    // To keep a pin fixed while rotating, we find the offset the rotation caused.
    const jointsNoRot = _calculateGlobalJointPositions(inputRoot, 0, pose);
    const pinNoRot = jointsNoRot[activePin as string];
    if (!pinNoRot) return _calculateGlobalJointPositions(inputRoot, inputBodyRotation, pose);

    const jointsWithRot = _calculateGlobalJointPositions(inputRoot, inputBodyRotation, pose);
    const pinWithRot = jointsWithRot[activePin as string];
    if (!pinWithRot) return jointsWithRot;

    // Calculate how much the pin moved due to rotation
    const offset = {
        x: pinNoRot.x - pinWithRot.x,
        y: pinNoRot.y - pinWithRot.y,
    };

    // Shift the entire model by that offset to keep the pin at its "no-rotation" position
    const stabilizedRoot = {
        x: inputRoot.x + offset.x,
        y: inputRoot.y + offset.y,
    };

    return _calculateGlobalJointPositions(stabilizedRoot, inputBodyRotation, pose);
};
