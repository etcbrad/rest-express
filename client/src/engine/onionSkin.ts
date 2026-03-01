import { clamp } from '../utils';

export type GhostFrame = {
  frame: number;
  opacity: number;
  direction: 'past' | 'future';
};

export const getGhostFrames = (): GhostFrame[] => [];

