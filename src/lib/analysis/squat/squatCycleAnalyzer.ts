// =============================================================================
// SquatCycleAnalyzer - Main Entry Point for Cycle-Based Squat Analysis
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md
// =============================================================================

import type {
  Point3D,
  SquatAnalysisResult,
  CycleEvaluationResult,
  CycleData,
  SquatPhase,
  CycleCollectorConfig,
  EvaluationConfig,
  IssueCode,
} from './types';

import { DEFAULT_CYCLE_CONFIG, DEFAULT_EVALUATION_CONFIG } from './config';
import { extractFrameMetrics } from './frameMetricsExtractor';
import { CycleCollector } from './cycleCollector';
import { CycleEvaluator } from './cycleEvaluator';
import { FeedbackGenerator } from './feedbackGenerator';

/**
 * Session statistics aggregated across all completed cycles
 */
interface SessionStats {
  averageScore: number;
  averageDepth: number;
  bestRep: number;
  commonIssues: IssueCode[];
}

/**
 * Configuration options for SquatCycleAnalyzer
 */
export interface SquatCycleAnalyzerConfig
  extends Partial<CycleCollectorConfig>,
          Partial<EvaluationConfig> {}

/**
 * SquatCycleAnalyzer is the main entry point for real-time squat analysis.
 *
 * It integrates all components:
 * - Frame metrics extraction (from MediaPipe keypoints)
 * - Cycle collection (detecting and buffering complete reps)
 * - Cycle evaluation (scoring and issue detection)
 * - Feedback generation (actionable coaching messages)
 *
 * Usage:
 * ```typescript
 * const analyzer = new SquatCycleAnalyzer();
 *
 * // Call this every frame from your video stream
 * const result = analyzer.processFrame(mediapipeKeypoints);
 *
 * // Display current state
 * console.log(`Phase: ${result.currentPhase}`);
 * console.log(`Reps: ${result.totalReps} (${result.validReps} valid)`);
 *
 * // When a rep completes, result.latestEvaluation will contain feedback
 * if (result.latestEvaluation) {
 *   console.log(result.latestEvaluation.primaryFeedback.message);
 * }
 * ```
 */
export class SquatCycleAnalyzer {
  private collector: CycleCollector;
  private evaluator: CycleEvaluator;
  private feedbackGenerator: FeedbackGenerator;

  private frameIndex: number = 0;
  private latestEvaluation: CycleEvaluationResult | null = null;
  private sessionStats: SessionStats | null = null;

  // Tracking for session statistics
  private validRepCount: number = 0;
  private totalScoreSum: number = 0;
  private totalDepthSum: number = 0;
  private bestRepScore: number = 0;
  private issueFrequency: Map<IssueCode, number> = new Map();

  /**
   * Create a new SquatCycleAnalyzer
   * @param config - Optional configuration overrides
   */
  constructor(config?: SquatCycleAnalyzerConfig) {
    // Initialize components with configuration
    const collectorConfig = {
      standingMinAngle: config?.standingMinAngle ?? DEFAULT_CYCLE_CONFIG.standingMinAngle,
      descendingEntryAngle: config?.descendingEntryAngle ?? DEFAULT_CYCLE_CONFIG.descendingEntryAngle,
      bottomEntryAngle: config?.bottomEntryAngle ?? DEFAULT_CYCLE_CONFIG.bottomEntryAngle,
      bottomExitAngle: config?.bottomExitAngle ?? DEFAULT_CYCLE_CONFIG.bottomExitAngle,
      ascendingExitAngle: config?.ascendingExitAngle ?? DEFAULT_CYCLE_CONFIG.ascendingExitAngle,
      minFramesInBottom: config?.minFramesInBottom ?? DEFAULT_CYCLE_CONFIG.minFramesInBottom,
      minCycleFrames: config?.minCycleFrames ?? DEFAULT_CYCLE_CONFIG.minCycleFrames,
      descentVelocityThreshold: config?.descentVelocityThreshold ?? DEFAULT_CYCLE_CONFIG.descentVelocityThreshold,
      ascentVelocityThreshold: config?.ascentVelocityThreshold ?? DEFAULT_CYCLE_CONFIG.ascentVelocityThreshold,
    };

    const evaluatorConfig = {
      depth: config?.depth ?? DEFAULT_EVALUATION_CONFIG.depth,
      symmetry: config?.symmetry ?? DEFAULT_EVALUATION_CONFIG.symmetry,
      kneeForward: config?.kneeForward ?? DEFAULT_EVALUATION_CONFIG.kneeForward,
      torso: config?.torso ?? DEFAULT_EVALUATION_CONFIG.torso,
      timing: config?.timing ?? DEFAULT_EVALUATION_CONFIG.timing,
      weights: config?.weights ?? DEFAULT_EVALUATION_CONFIG.weights,
    };

    this.collector = new CycleCollector(collectorConfig);
    this.evaluator = new CycleEvaluator(evaluatorConfig);
    this.feedbackGenerator = new FeedbackGenerator();
  }

  /**
   * Process a single frame from the video stream
   *
   * Call this method for every frame captured by MediaPipe.
   * It will:
   * 1. Extract frame metrics from keypoints
   * 2. Pass to cycle collector for phase tracking
   * 3. Evaluate and generate feedback when a cycle completes
   *
   * @param keypoints - 33 MediaPipe pose landmarks
   * @returns Current analysis state and latest evaluation (if cycle just completed)
   */
  processFrame(keypoints: Point3D[]): SquatAnalysisResult {
    // Extract metrics from MediaPipe keypoints
    const metrics = extractFrameMetrics(keypoints, this.frameIndex);
    this.frameIndex++;

    // Process frame through cycle collector
    const collectorResult = this.collector.processFrame(metrics);

    // Get current state
    const currentPhase = collectorResult.currentPhase;
    const isInCycle = collectorResult.isCollecting;
    const totalReps = this.collector.getTotalCycleCount();

    // Calculate current knee angle (average of left and right)
    const currentKneeAngle = (metrics.leftKneeAngle + metrics.rightKneeAngle) / 2;

    // Clear latest evaluation (will be set if cycle just completed)
    this.latestEvaluation = null;

    // If a cycle just completed, evaluate it
    if (collectorResult.cycleCompleted && collectorResult.completedCycle) {
      const cycle = collectorResult.completedCycle;

      // Evaluate the cycle
      const evaluation = this.evaluator.evaluate(cycle);

      // Generate feedback messages
      const feedback = this.feedbackGenerator.generate(evaluation);

      // Merge feedback into evaluation result
      evaluation.primaryFeedback = feedback.primaryFeedback;
      evaluation.secondaryFeedback = feedback.secondaryFeedback;
      evaluation.positives = feedback.positives;

      // Store evaluation for this frame's result
      this.latestEvaluation = evaluation;

      // Update session statistics
      if (evaluation.isValidRep) {
        this.updateSessionStats(evaluation, cycle);
      }
    }

    // Build result object
    const result: SquatAnalysisResult = {
      currentPhase,
      currentKneeAngle,
      isInCycle,
      totalReps,
      validReps: this.validRepCount,
      latestEvaluation: this.latestEvaluation,
      sessionStats: this.sessionStats,
    };

    return result;
  }

  /**
   * Update session statistics with a newly completed valid rep
   */
  private updateSessionStats(
    evaluation: CycleEvaluationResult,
    cycle: CycleData
  ): void {
    this.validRepCount++;

    // Accumulate scores
    this.totalScoreSum += evaluation.overallScore;

    // Accumulate depth (min knee angle at bottom)
    const bottomDepth = Math.min(
      cycle.bottomPosition.leftKneeAngle,
      cycle.bottomPosition.rightKneeAngle
    );
    this.totalDepthSum += bottomDepth;

    // Track best rep
    if (evaluation.overallScore > this.bestRepScore) {
      this.bestRepScore = evaluation.overallScore;
    }

    // Count issue frequency
    for (const issue of evaluation.issues) {
      const count = this.issueFrequency.get(issue.code) || 0;
      this.issueFrequency.set(issue.code, count + 1);
    }

    // Calculate statistics
    const averageScore = this.totalScoreSum / this.validRepCount;
    const averageDepth = this.totalDepthSum / this.validRepCount;

    // Find most common issues (top 3)
    const issueEntries = Array.from(this.issueFrequency.entries());
    issueEntries.sort((a, b) => b[1] - a[1]); // Sort by frequency descending
    const commonIssues = issueEntries.slice(0, 3).map(([code]) => code);

    // Update session stats
    this.sessionStats = {
      averageScore: Math.round(averageScore),
      averageDepth: Math.round(averageDepth),
      bestRep: this.bestRepScore,
      commonIssues,
    };
  }

  /**
   * Reset the analyzer for a new session
   * Clears all history and statistics
   */
  reset(): void {
    this.collector.reset();
    this.frameIndex = 0;
    this.latestEvaluation = null;
    this.sessionStats = null;
    this.validRepCount = 0;
    this.totalScoreSum = 0;
    this.totalDepthSum = 0;
    this.bestRepScore = 0;
    this.issueFrequency.clear();
  }

  /**
   * Get current session statistics
   * Returns null if no valid reps have been completed
   */
  getSessionStats(): SessionStats | null {
    return this.sessionStats;
  }

  /**
   * Get all completed cycles (both valid and invalid)
   */
  getCompletedCycles(): CycleData[] {
    return this.collector.getCompletedCycles();
  }

  /**
   * Get the most recent completed cycle
   */
  getLatestCycle(): CycleData | null {
    return this.collector.getLatestCycle();
  }

  /**
   * Get the current phase from the collector
   */
  getCurrentPhase(): SquatPhase {
    const status = this.collector.getCollectionStatus();
    return status.currentPhase;
  }

  /**
   * Get total number of completed cycles (valid + invalid)
   */
  getTotalRepCount(): number {
    return this.collector.getTotalCycleCount();
  }

  /**
   * Get number of valid reps completed
   */
  getValidRepCount(): number {
    return this.validRepCount;
  }
}

// =============================================================================
// Export Factory Function
// =============================================================================

/**
 * Create a new SquatCycleAnalyzer with optional configuration
 *
 * @example
 * ```typescript
 * // Use defaults
 * const analyzer = createSquatCycleAnalyzer();
 *
 * // Use beginner preset
 * const beginnerAnalyzer = createSquatCycleAnalyzer({
 *   depth: { minimum: 130 },
 *   weights: { movementControl: 0.30 }
 * });
 * ```
 */
export function createSquatCycleAnalyzer(
  config?: SquatCycleAnalyzerConfig
): SquatCycleAnalyzer {
  return new SquatCycleAnalyzer(config);
}
