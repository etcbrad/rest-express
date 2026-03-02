
import { PartName, partNameToPoseKey, Pose } from '../types';

/**
 * Returns the symmetric counterpart of a given part, or null if no symmetric part exists.
 * @param part The PartName to find the symmetric counterpart for.
 * @returns The symmetric PartName or null.
 */
export const getSymmetricPart = (part: PartName): PartName | null => {
  switch (part) {
    case PartName.RShoulder: return PartName.LShoulder;
    case PartName.RElbow: return PartName.LElbow;
    case PartName.RWrist: return PartName.LWrist;
    case PartName.RThigh: return PartName.LThigh;
    case PartName.RSkin: return PartName.LSkin;
    case PartName.RAnkle: return PartName.LAnkle;
    case PartName.LShoulder: return PartName.RShoulder;
    case PartName.LElbow: return PartName.RElbow;
    case PartName.LWrist: return PartName.RWrist;
    case PartName.LThigh: return PartName.RThigh;
    case PartName.LSkin: return PartName.RSkin;
    case PartName.LAnkle: return PartName.RAnkle;
    default: return null; // Central parts have no direct symmetric counterpart for rotation mirroring
  }
};

/**
 * Applies a mirrored rotation delta to the symmetric counterpart of a part in a pose.
 * @param pose The current pose.
 * @param part The part that was directly manipulated.
 * @param delta The rotational change (in degrees) applied to the manipulated part.
 * @returns An object of pose updates for the symmetric part, or an empty object if no mirroring applies.
 */
export const applySagittalMirroring = (pose: Pose, part: PartName, delta: number): Partial<Pose> => {
  const symmetricPart = getSymmetricPart(part);
  if (!symmetricPart) {
    return {};
  }

  const partKey = partNameToPoseKey[part];
  const symmetricPartKey = partNameToPoseKey[symmetricPart];
  
  // Get current rotation of the symmetric part
  const symmetricCurrentRotation = (pose as any)[symmetricPartKey] || 0;
  
  // Calculate new rotation for symmetric part: current + mirrored delta
  // Limbs generally mirror their rotation directly (e.g., if right arm goes +10, left arm goes -10)
  const newSymmetricRotation = symmetricCurrentRotation - delta;

  return { [symmetricPartKey]: newSymmetricRotation };
};
