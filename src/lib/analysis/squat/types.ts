// =============================================================================
// Cycle-Based Squat Analysis Type Definitions
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md
// =============================================================================

import type { Point3D } from '@/types/pose';

// Re-export Point3D for convenience
export type { Point3D };

// =============================================================================
// Core Types
// =============================================================================

export type SquatPhase = 'STANDING' | 'DESCENDING' | 'BOTTOM' | 'ASCENDING';

export type QualityGrade = 'excellent' | 'good' | 'fair' | 'needs_work';

// =============================================================================
// Frame-Level Data
// =============================================================================

export interface FrameMetrics {
  // Timing
  timestamp: number;           // Performance.now() timestamp
  frameIndex: number;          // Sequential frame number within cycle

  // Joint Angles (degrees)
  leftKneeAngle: number;       // Hip-Knee-Ankle angle
  rightKneeAngle: number;
  leftHipAngle: number;        // Shoulder-Hip-Knee angle
  rightHipAngle: number;
  torsoAngle: number;          // Deviation from vertical

  // Positional Metrics (normalized 0-1)
  leftKneeForwardOffset: number;   // Knee X - FootIndex X
  rightKneeForwardOffset: number;
  hipDepth: number;            // Normalized Y position of hip midpoint

  // Trajectory Data
  leftKneePosition: Point3D;
  rightKneePosition: Point3D;
  hipMidpoint: Point3D;
  shoulderMidpoint: Point3D;

  // Landmark Confidence
  averageVisibility: number;   // Mean visibility score of key landmarks

  // Derived Phase Indicator
  currentPhase: SquatPhase;
}

// =============================================================================
// Cycle Data
// =============================================================================

export interface PhaseDurations {
  descent: number;
  bottom: number;
  ascent: number;
}

export interface BottomPosition {
  frameIndex: number;
  timestamp: number;
  leftKneeAngle: number;
  rightKneeAngle: number;
  hipDepth: number;
  torsoAngle: number;
  leftKneeForwardOffset: number;
  rightKneeForwardOffset: number;
}

export interface PhaseTransitions {
  standingToDescending: number;
  descendingToBottom: number;
  bottomToAscending: number;
  ascendingToStanding: number;
}

export interface TrajectoryPoint {
  frame: number;
  phase: SquatPhase;
  position: Point3D;
  angle?: number;
}

export interface CycleTrajectories {
  leftKneePath: TrajectoryPoint[];
  rightKneePath: TrajectoryPoint[];
  hipPath: TrajectoryPoint[];
  torsoAngleSeries: Array<{ frame: number; phase: SquatPhase; angle: number }>;
}

export interface CycleData {
  // Identification
  cycleId: string;             // Unique identifier (UUID)
  cycleNumber: number;         // Sequential rep number

  // Timing
  startTime: number;
  endTime: number;
  duration: number;            // Total cycle time in ms

  // Phase Timing (ms)
  phaseDurations: PhaseDurations;

  // Frame Collection
  frames: FrameMetrics[];
  totalFrames: number;

  // Key Checkpoints
  bottomPosition: BottomPosition;

  // Phase Transition Points
  transitions: PhaseTransitions;

  // Trajectory Paths
  trajectories: CycleTrajectories;
}

// =============================================================================
// Evaluation Results
// =============================================================================

export type IssueCode =
  | 'INSUFFICIENT_DEPTH'
  | 'EXCESSIVE_DEPTH'
  | 'KNEE_ASYMMETRY'
  | 'KNEE_CAVE_INWARD'
  | 'KNEE_FORWARD_DRIFT'
  | 'TORSO_EXCESSIVE_LEAN'
  | 'TORSO_INSTABILITY'
  | 'UNCONTROLLED_DESCENT'
  | 'UNCONTROLLED_ASCENT'
  | 'ASYMMETRIC_TRAJECTORY'
  | 'RUSHED_BOTTOM'
  | 'INCOMPLETE_LOCKOUT';

export interface CycleIssue {
  code: IssueCode;
  severity: 'warning' | 'error';
  phase: SquatPhase | 'overall';
  description: string;
  value?: number;
  threshold?: number;
}

export interface CategoryScores {
  depthAchievement: number;
  depthSymmetry: number;
  movementControl: number;
  trajectoryConsistency: number;
  kneeTracking: number;
  torsoStability: number;
  tempoConsistency: number;
}

export interface CycleMetricsSummary {
  minKneeAngle: number;
  maxTorsoDeviation: number;
  maxKneeForwardOffset: number;
  descentAscentRatio: number;
  velocityVariance: number;
  totalDuration: number;
}

export interface FeedbackMessage {
  type: 'instruction' | 'correction' | 'encouragement';
  priority: 'high' | 'medium' | 'low';
  message: string;
  detail?: string;
}

export interface CycleEvaluationResult {
  // Overall Assessment
  overallScore: number;        // 0-100 composite score
  overallGrade: QualityGrade;  // 'excellent' | 'good' | 'fair' | 'needs_work'
  isValidRep: boolean;         // Whether to count as valid rep

  // Category Scores (0-100)
  scores: CategoryScores;

  // Detected Issues
  issues: CycleIssue[];

  // Positive Aspects
  positives: string[];

  // Primary Feedback (single most important message)
  primaryFeedback: FeedbackMessage;

  // Secondary Feedback (additional details)
  secondaryFeedback: FeedbackMessage[];

  // Raw Metrics Summary
  metrics: CycleMetricsSummary;
}

// =============================================================================
// Collector State
// =============================================================================

export interface CycleCollectorState {
  isCollecting: boolean;
  currentPhase: SquatPhase;
  previousPhase: SquatPhase | null;

  currentCycle: Partial<CycleData> | null;
  frameBuffer: FrameMetrics[];

  completedCycles: CycleData[];
  totalRepCount: number;

  phaseStartTime: number;
  cycleStartTime: number;
}

export interface CycleCollectorConfig {
  // Phase transition thresholds (degrees)
  standingMinAngle: number;
  descendingEntryAngle: number;
  bottomEntryAngle: number;
  bottomExitAngle: number;
  ascendingExitAngle: number;

  // Minimum requirements
  minFramesInBottom: number;
  minCycleFrames: number;

  // Velocity thresholds (degrees per frame)
  descentVelocityThreshold: number;
  ascentVelocityThreshold: number;
}

// =============================================================================
// Public API Types
// =============================================================================

export interface SquatAnalysisResult {
  // Current state (for real-time display only)
  currentPhase: SquatPhase;
  currentKneeAngle: number;
  isInCycle: boolean;

  // Rep counting
  totalReps: number;
  validReps: number;

  // Latest completed cycle evaluation (null if no cycles completed)
  latestEvaluation: CycleEvaluationResult | null;

  // Session statistics
  sessionStats: {
    averageScore: number;
    averageDepth: number;
    bestRep: number;
    commonIssues: IssueCode[];
  } | null;
}

// =============================================================================
// Evaluation Configuration Types
// =============================================================================

export interface DepthConfig {
  optimal: { min: number; max: number };
  acceptable: { min: number; max: number };
  minimum: number;
}

export interface SymmetryConfig {
  excellent: number;
  good: number;
  acceptable: number;
  warning: number;
}

export interface KneeForwardConfig {
  acceptable: number;
  warning: number;
  error: number;
}

export interface TorsoConfig {
  excellent: number;
  good: number;
  acceptable: number;
  warning: number;
  error: number;
}

export interface TimingConfig {
  minCycleDuration: number;
  minBottomPause: number;
  idealBottomPause: number;
}

export interface ScoreWeights {
  depthAchievement: number;
  depthSymmetry: number;
  movementControl: number;
  trajectoryConsistency: number;
  kneeTracking: number;
  torsoStability: number;
  tempoConsistency: number;
}

export interface EvaluationConfig {
  depth: DepthConfig;
  symmetry: SymmetryConfig;
  kneeForward: KneeForwardConfig;
  torso: TorsoConfig;
  timing: TimingConfig;
  weights: ScoreWeights;
}

// =============================================================================
// Helper Types
// =============================================================================

export interface PhaseTransitionResult {
  currentPhase: SquatPhase;
  previousPhase: SquatPhase | null;
  transitioned: boolean;
  framesInPhase: number;
}

export interface CollectorResult {
  cycleCompleted: boolean;
  completedCycle?: CycleData;
  isValid?: boolean;
  currentPhase: SquatPhase;
  isCollecting: boolean;
}

export interface FeedbackTemplate {
  primary: string;
  detail: string;
  encouragement: string;
}
