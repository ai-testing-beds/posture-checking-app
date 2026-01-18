import { Point3D, AnalysisResult } from '@/types/pose';
import { calculateAngle } from '../vectorMath';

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

// Squat state machine for rep counting
enum SquatState {
  STANDING = 'STANDING',
  DESCENDING = 'DESCENDING',
  BOTTOM = 'BOTTOM',
  ASCENDING = 'ASCENDING',
}

// Track state across function calls
let currentState: SquatState = SquatState.STANDING;
let repCount = 0;

// Calculate angle between a vector and the vertical axis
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

export function analyzeSquat(keypoints: Point3D[]): AnalysisResult {
  if (!keypoints || keypoints.length < 33) {
    return {
      isCorrect: false,
      feedback: ['No pose detected'],
      angles: {},
      count: repCount
    };
  }

  // Calculate knee angles (Hip-Knee-Ankle)
  const leftKneeAngle = calculateAngle(
    keypoints[LANDMARKS.LEFT_HIP],
    keypoints[LANDMARKS.LEFT_KNEE],
    keypoints[LANDMARKS.LEFT_ANKLE]
  );

  const rightKneeAngle = calculateAngle(
    keypoints[LANDMARKS.RIGHT_HIP],
    keypoints[LANDMARKS.RIGHT_KNEE],
    keypoints[LANDMARKS.RIGHT_ANKLE]
  );

  // Calculate hip angles (Shoulder-Hip-Knee)
  const leftHipAngle = calculateAngle(
    keypoints[LANDMARKS.LEFT_SHOULDER],
    keypoints[LANDMARKS.LEFT_HIP],
    keypoints[LANDMARKS.LEFT_KNEE]
  );

  const rightHipAngle = calculateAngle(
    keypoints[LANDMARKS.RIGHT_SHOULDER],
    keypoints[LANDMARKS.RIGHT_HIP],
    keypoints[LANDMARKS.RIGHT_KNEE]
  );

  // Calculate torso angle (upper body tilt check)
  const leftShoulder = keypoints[LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = keypoints[LANDMARKS.RIGHT_SHOULDER];
  const leftHip = keypoints[LANDMARKS.LEFT_HIP];
  const rightHip = keypoints[LANDMARKS.RIGHT_HIP];

  // Use midpoints for torso calculation
  const shoulderMid = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
    z: (leftShoulder.z + rightShoulder.z) / 2,
  };

  const hipMid = {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2,
    z: (leftHip.z + rightHip.z) / 2,
  };

  const torsoAngle = calculateAngleWithVertical(shoulderMid, hipMid);

  const feedback: string[] = [];
  let isCorrect = true;

  // Use worse side logic for bilateral checks
  const minKneeAngle = Math.min(leftKneeAngle, rightKneeAngle);
  const maxKneeAngle = Math.max(leftKneeAngle, rightKneeAngle);

  // 1. Depth Check: 90-110° for Full Depth (spec: hip-knee-ankle angle)
  if (minKneeAngle > 110) {
    feedback.push("Go lower");
    isCorrect = false;
  } else if (minKneeAngle < 90) {
    feedback.push("Too low (careful)");
    isCorrect = false;
  } else {
    feedback.push("Good depth");
  }

  // 2. Knee over-foot check
  const leftKnee = keypoints[LANDMARKS.LEFT_KNEE];
  const rightKnee = keypoints[LANDMARKS.RIGHT_KNEE];
  const leftFootIndex = keypoints[LANDMARKS.LEFT_FOOT_INDEX];
  const rightFootIndex = keypoints[LANDMARKS.RIGHT_FOOT_INDEX];

  // Check if knees are too far forward (using worse side)
  const leftKneeForward = leftKnee.x - leftFootIndex.x;
  const rightKneeForward = rightKnee.x - rightFootIndex.x;
  const maxKneeForward = Math.max(leftKneeForward, rightKneeForward);

  if (maxKneeForward > 0.05) {
    feedback.push("Knees too far forward");
    isCorrect = false;
  }

  // 3. Upper body tilt check
  if (torsoAngle > 20) {
    feedback.push("Keep your back upright");
    isCorrect = false;
  }

  // 4. Rep counting state machine
  const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

  switch (currentState) {
    case SquatState.STANDING:
      if (avgKneeAngle < 140) {
        currentState = SquatState.DESCENDING;
      }
      break;

    case SquatState.DESCENDING:
      if (avgKneeAngle <= 110 && avgKneeAngle >= 90) {
        currentState = SquatState.BOTTOM;
      } else if (avgKneeAngle > 140) {
        // Went back up without reaching bottom
        currentState = SquatState.STANDING;
      }
      break;

    case SquatState.BOTTOM:
      if (avgKneeAngle > 110) {
        currentState = SquatState.ASCENDING;
      }
      break;

    case SquatState.ASCENDING:
      if (avgKneeAngle > 160) {
        // Completed a full rep
        repCount++;
        currentState = SquatState.STANDING;
      } else if (avgKneeAngle < 110) {
        // Went back down
        currentState = SquatState.DESCENDING;
      }
      break;
  }

  return {
    isCorrect,
    feedback,
    angles: {
      leftKnee: Math.round(leftKneeAngle),
      rightKnee: Math.round(rightKneeAngle),
      leftHip: Math.round(leftHipAngle),
      rightHip: Math.round(rightHipAngle),
      torsoAngle: Math.round(torsoAngle)
    },
    count: repCount
  };
}

// Reset function for testing or restarting
export function resetSquatCounter(): void {
  currentState = SquatState.STANDING;
  repCount = 0;
}
