// Joints of the four hero models that the form parts were drawn for (metres, T-pose, right side; the left side is the mirror).
// A piece keeps its distance to its joint, so the parts still fit when a model gets other proportions.
import type { Bone } from './actor-rig'

const NAMES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'] as const
const AT: Record<string, readonly number[]> = {
  ember: [0.0, 0.835, -0.005, 0.0, 0.956, -0.008, 0.0, 1.046, 0.0, 0.0, 1.135, 0.006, 0.0, 1.295, 0.012, 0.0, 1.372, -0.004, 0.026, 1.257, 0.0, 0.158, 1.245, 0.0, 0.363, 1.245, 0.0, 0.563, 1.245, -0.008, 0.098, 0.79, 0.0, 0.098, 0.43, -0.006, 0.098, 0.095, 0.012, 0.098, 0.034, -0.12],
  tide: [0.0, 0.815, -0.005, 0.0, 0.927, -0.008, 0.0, 1.01, 0.0, 0.0, 1.093, 0.006, 0.0, 1.245, 0.012, 0.0, 1.325, -0.004, 0.026, 1.207, 0.0, 0.124, 1.195, 0.0, 0.319, 1.195, 0.0, 0.514, 1.195, -0.008, 0.09, 0.77, 0.0, 0.09, 0.42, -0.006, 0.09, 0.085, 0.012, 0.09, 0.031, -0.103],
  gale: [0.0, 0.845, -0.005, 0.0, 0.964, -0.008, 0.0, 1.05, 0.0, 0.0, 1.137, 0.006, 0.0, 1.295, 0.012, 0.0, 1.375, -0.004, 0.026, 1.257, 0.0, 0.15, 1.245, 0.0, 0.355, 1.245, 0.0, 0.56, 1.245, -0.008, 0.098, 0.8, 0.0, 0.098, 0.435, -0.006, 0.098, 0.085, 0.012, 0.098, 0.031, -0.111],
  boulder: [0.0, 0.845, -0.005, 0.0, 0.97, -0.008, 0.0, 1.061, 0.0, 0.0, 1.152, 0.006, 0.0, 1.325, 0.012, 0.0, 1.392, -0.012, 0.026, 1.277, 0.0, 0.225, 1.265, 0.0, 0.45, 1.265, 0.0, 0.665, 1.265, -0.008, 0.135, 0.8, 0.0, 0.135, 0.44, -0.006, 0.135, 0.095, 0.012, 0.135, 0.034, -0.13],
}

export function drawnFor(hero: string, bone: Bone): readonly [number, number, number] | null {
  const a = AT[hero]
  const left = bone.endsWith('_l')
  const i = NAMES.indexOf((left ? bone.slice(0, -1) + 'r' : bone) as (typeof NAMES)[number]) * 3
  return a && i >= 0 ? [left ? -a[i]! : a[i]!, a[i + 1]!, a[i + 2]!] : null
}
