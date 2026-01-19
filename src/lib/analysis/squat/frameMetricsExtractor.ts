import { Point3D } from '@/types/pose';
import { calculateAngle } from '../../vectorMath';
import { FrameMetrics } from './types';

// MediaPipe Pose Landmark Indices
const LANDMARKS = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
};

/**
 * Calculate angle between a vector and the vertical axis
 */
function calculateAngleWithVertical(pointA: Point3D, pointB: Point3D): number {
  // Vector from B to A
  const vector = { x: pointA.x - pointB.x, y: pointA.y - pointB.y };

  // Vertical axis (pointing up in image coordinates, which is negative y)
  const vertical = { x: 0, y: -1 };

  // Calculate dot product and magnitudes
  const dotProduct = vector.x * vertical.x + vector.y * vertical.y;
  const magnitudeVector = Math.sqrt(vector.x * vector.x + vector.y * vector.y);
  const magnitudeVertical = 1; // Vertical vector is unit vector

  if (magnitudeVector === 0) {
    return 0;
  }

  // Calculate angle in degrees
  const angleRad = Math.acos(dotProduct / (magnitudeVector * magnitudeVertical));
  return (angleRad * 180) / Math.PI;
}

/**
 * Calculate midpoint between two points
 */
function calculateMidpoint(a: Point3D, b: Point3D): Point3D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

/**
 * Extract all metrics needed for cycle analysis from MediaPipe keypoints
 * @param keypoints - MediaPipe landmarks (33 points)
 * @param frameIndex - Current frame number
 * @returns FrameMetrics object containing all extracted measurements
 */
export function extractFrameMetrics(
  keypoints: Point3D[],
  frameIndex: number
): FrameMetrics {
  if (!keypoints || keypoints.length < 33) {
    throw new Error('Invalid keypoints: Expected 33 MediaPipe landmarks');
  }

  const timestamp = performance.now();

  // Extract key landmarks
  const leftShoulder = keypoints[LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = keypoints[LANDMARKS.RIGHT_SHOULDER];
  const leftHip = keypoints[LANDMARKS.LEFT_HIP];
  const rightHip = keypoints[LANDMARKS.RIGHT_HIP];
  const leftKnee = keypoints[LANDMARKS.LEFT_KNEE];
  const rightKnee = keypoints[LANDMARKS.RIGHT_KNEE];
  const leftAnkle = keypoints[LANDMARKS.LEFT_ANKLE];
  const rightAnkle = keypoints[LANDMARKS.RIGHT_ANKLE];
  const leftFoot = keypoints[LANDMARKS.LEFT_FOOT_INDEX];
  const rightFoot = keypoints[LANDMARKS.RIGHT_FOOT_INDEX];

  // Calculate joint angles
  const leftKneeAngle = calculateAngle(leftHip, leftKnee, leftAnkle);
  const rightKneeAngle = calculateAngle(rightHip, rightKnee, rightAnkle);
  const leftHipAngle = calculateAngle(leftShoulder, leftHip, leftKnee);
  const rightHipAngle = calculateAngle(rightShoulder, rightHip, rightKnee);

  // Calculate midpoints
  const shoulderMidpoint = calculateMidpoint(leftShoulder, rightShoulder);
  const hipMidpoint = calculateMidpoint(leftHip, rightHip);

  // Calculate torso angle (deviation from vertical)
  const torsoAngle = calculateAngleWithVertical(shoulderMidpoint, hipMidpoint);

  // Calculate knee forward offset (knee.x - foot.x)
  const leftKneeForwardOffset = leftKnee.x - leftFoot.x;
  const rightKneeForwardOffset = rightKnee.x - rightFoot.x;

  // Calculate hip depth (average Y position)
  const hipDepth = (leftHip.y + rightHip.y) / 2;

  // Calculate average visibility from key landmarks
  const visibilityScores = [
    leftShoulder.visibility,
    rightShoulder.visibility,
    leftHip.visibility,
    rightHip.visibility,
    leftKnee.visibility,
    rightKnee.visibility,
    leftAnkle.visibility,
    rightAnkle.visibility,
    leftFoot.visibility,
    rightFoot.visibility,
  ].filter((v): v is number => v !== undefined);

  const averageVisibility =
    visibilityScores.length > 0
      ? visibilityScores.reduce((sum, v) => sum + v, 0) / visibilityScores.length
      : 1;

  return {
    timestamp,
    frameIndex,

    // Joint angles
    leftKneeAngle,
    rightKneeAngle,
    leftHipAngle,
    rightHipAngle,
    torsoAngle,

    // Positional metrics
    leftKneeForwardOffset,
    rightKneeForwardOffset,
    hipDepth,

    // Key positions
    leftKneePosition: { ...leftKnee },
    rightKneePosition: { ...rightKnee },
    hipMidpoint,
    shoulderMidpoint,

    // Quality metrics
    averageVisibility,

    // Phase tracking (will be set by cycle analyzer)
    currentPhase: 'STANDING',
  };
}
