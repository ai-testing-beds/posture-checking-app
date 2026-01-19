// =============================================================================
// Configuration and Thresholds for Cycle-Based Squat Analysis
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md
// =============================================================================

import type {
  CycleCollectorConfig,
  EvaluationConfig,
} from './types';

// =============================================================================
// Cycle Collector Configuration
// =============================================================================

export const DEFAULT_CYCLE_CONFIG: CycleCollectorConfig = {
  // Phase transition angles (degrees)
  standingMinAngle: 160,
  descendingEntryAngle: 145,
  bottomEntryAngle: 130,
  bottomExitAngle: 130,
  ascendingExitAngle: 155,

  // Frame requirements
  minFramesInBottom: 3,
  minCycleFrames: 15,

  // Velocity thresholds (degrees per frame)
  descentVelocityThreshold: 0.5,
  ascentVelocityThreshold: 0.5,
};

// =============================================================================
// Evaluation Configuration
// =============================================================================

export const DEFAULT_EVALUATION_CONFIG: EvaluationConfig = {
  // Depth scoring
  depth: {
    optimal: { min: 90, max: 100 },
    acceptable: { min: 85, max: 110 },
    minimum: 120,
  },

  // Symmetry tolerance (degrees)
  symmetry: {
    excellent: 3,
    good: 5,
    acceptable: 10,
    warning: 15,
  },

  // Knee forward offset (normalized 0-1)
  kneeForward: {
    acceptable: 0.03,
    warning: 0.05,
    error: 0.08,
  },

  // Torso angle (degrees from vertical)
  torso: {
    excellent: 10,
    good: 15,
    acceptable: 20,
    warning: 25,
    error: 35,
  },

  // Timing (milliseconds)
  timing: {
    minCycleDuration: 1000,
    minBottomPause: 100,
    idealBottomPause: 300,
  },

  // Score weights (must sum to 1.0)
  weights: {
    depthAchievement: 0.25,
    depthSymmetry: 0.10,
    movementControl: 0.20,
    trajectoryConsistency: 0.10,
    kneeTracking: 0.15,
    torsoStability: 0.15,
    tempoConsistency: 0.05,
  },
};

// =============================================================================
// Preset Configurations
// =============================================================================

/**
 * Beginner preset: More lenient depth requirements, focus on safety
 */
export const BEGINNER_PRESET: Partial<EvaluationConfig> = {
  depth: {
    optimal: { min: 95, max: 110 },
    acceptable: { min: 90, max: 120 },
    minimum: 130,
  },
  torso: {
    excellent: 15,
    good: 20,
    acceptable: 25,
    warning: 30,
    error: 40,
  },
  weights: {
    depthAchievement: 0.20,
    depthSymmetry: 0.10,
    movementControl: 0.25,  // Higher weight on safety
    trajectoryConsistency: 0.05,
    kneeTracking: 0.20,     // Higher weight on knee safety
    torsoStability: 0.15,
    tempoConsistency: 0.05,
  },
};

/**
 * Advanced preset: Stricter requirements, focus on optimization
 */
export const ADVANCED_PRESET: Partial<EvaluationConfig> = {
  depth: {
    optimal: { min: 85, max: 95 },
    acceptable: { min: 80, max: 100 },
    minimum: 110,
  },
  torso: {
    excellent: 8,
    good: 12,
    acceptable: 15,
    warning: 20,
    error: 30,
  },
  weights: {
    depthAchievement: 0.25,
    depthSymmetry: 0.15,    // Higher weight on symmetry
    movementControl: 0.20,
    trajectoryConsistency: 0.15,  // Higher weight on form
    kneeTracking: 0.10,
    torsoStability: 0.10,
    tempoConsistency: 0.05,
  },
};

// =============================================================================
// Legacy Configuration (for backward compatibility)
// =============================================================================

/**
 * @deprecated Use DEFAULT_CYCLE_CONFIG instead
 */
export const PHASE_THRESHOLDS = {
  // Knee angle thresholds (degrees)
  STANDING_MIN_ANGLE: DEFAULT_CYCLE_CONFIG.standingMinAngle,
  DESCENDING_START_ANGLE: DEFAULT_CYCLE_CONFIG.descendingEntryAngle,
  BOTTOM_MAX_ANGLE: DEFAULT_CYCLE_CONFIG.bottomEntryAngle,
  ASCENDING_EXIT_ANGLE: DEFAULT_CYCLE_CONFIG.ascendingExitAngle,

  // Angular velocity thresholds (degrees per frame)
  VELOCITY_THRESHOLD: 2.0,
  BOTTOM_VELOCITY_THRESHOLD: 1.0,

  // Frame count thresholds
  MIN_FRAMES_AT_BOTTOM: DEFAULT_CYCLE_CONFIG.minFramesInBottom,
  MAX_FRAMES_PER_PHASE: 120,
} as const;

/**
 * @deprecated Use DEFAULT_EVALUATION_CONFIG.depth instead
 */
export const ANGLE_CONFIG = {
  // Depth check angles
  FULL_DEPTH_MIN: DEFAULT_EVALUATION_CONFIG.depth.optimal.min,
  FULL_DEPTH_MAX: DEFAULT_EVALUATION_CONFIG.depth.optimal.max,

  // Safety angles
  MAX_KNEE_ANGLE: 180,
  MIN_KNEE_ANGLE: 60,

  // Torso alignment
  MAX_TORSO_TILT: DEFAULT_EVALUATION_CONFIG.torso.acceptable,
} as const;

/**
 * @deprecated Smoothing is now handled internally by the evaluator
 */
export const SMOOTHING_CONFIG = {
  // Exponential moving average factor for angle smoothing
  ANGLE_SMOOTHING_ALPHA: 0.3,

  // Exponential moving average factor for velocity smoothing
  VELOCITY_SMOOTHING_ALPHA: 0.4,

  // Window size for velocity calculation
  VELOCITY_WINDOW_SIZE: 3,
} as const;

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Merge partial config with defaults
 */
export function mergeEvaluationConfig(
  partial: Partial<EvaluationConfig>
): EvaluationConfig {
  return {
    depth: { ...DEFAULT_EVALUATION_CONFIG.depth, ...partial.depth },
    symmetry: { ...DEFAULT_EVALUATION_CONFIG.symmetry, ...partial.symmetry },
    kneeForward: { ...DEFAULT_EVALUATION_CONFIG.kneeForward, ...partial.kneeForward },
    torso: { ...DEFAULT_EVALUATION_CONFIG.torso, ...partial.torso },
    timing: { ...DEFAULT_EVALUATION_CONFIG.timing, ...partial.timing },
    weights: { ...DEFAULT_EVALUATION_CONFIG.weights, ...partial.weights },
  };
}

/**
 * Get preset configuration by name
 */
export function getPresetConfig(preset: 'beginner' | 'default' | 'advanced'): EvaluationConfig {
  switch (preset) {
    case 'beginner':
      return mergeEvaluationConfig(BEGINNER_PRESET);
    case 'advanced':
      return mergeEvaluationConfig(ADVANCED_PRESET);
    case 'default':
    default:
      return DEFAULT_EVALUATION_CONFIG;
  }
}
