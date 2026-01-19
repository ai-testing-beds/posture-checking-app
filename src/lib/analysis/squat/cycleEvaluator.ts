// =============================================================================
// Cycle Evaluator - Evaluates Completed Squat Cycles
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md
// =============================================================================

import type {
  CycleData,
  CycleEvaluationResult,
  CategoryScores,
  CycleIssue,
  CycleMetricsSummary,
  QualityGrade,
  FrameMetrics,
  Point3D,
  EvaluationConfig,
} from './types';
import { DEFAULT_EVALUATION_CONFIG } from './config';

/**
 * CycleEvaluator analyzes complete squat cycles and produces quality scores
 *
 * Each evaluation produces:
 * - 7 category scores (0-100)
 * - List of detected issues
 * - Overall grade
 * - Validity determination
 */
export class CycleEvaluator {
  private config: EvaluationConfig;

  constructor(config: Partial<EvaluationConfig> = {}) {
    this.config = {
      ...DEFAULT_EVALUATION_CONFIG,
      ...config,
      depth: { ...DEFAULT_EVALUATION_CONFIG.depth, ...config.depth },
      symmetry: { ...DEFAULT_EVALUATION_CONFIG.symmetry, ...config.symmetry },
      kneeForward: { ...DEFAULT_EVALUATION_CONFIG.kneeForward, ...config.kneeForward },
      torso: { ...DEFAULT_EVALUATION_CONFIG.torso, ...config.torso },
      timing: { ...DEFAULT_EVALUATION_CONFIG.timing, ...config.timing },
      weights: { ...DEFAULT_EVALUATION_CONFIG.weights, ...config.weights },
    };
  }

  /**
   * Main evaluation method - analyzes a complete cycle
   */
  evaluate(cycle: CycleData): CycleEvaluationResult {
    // Calculate individual category scores
    const scores: CategoryScores = {
      depthAchievement: this.evaluateDepthAchievement(cycle),
      depthSymmetry: this.evaluateDepthSymmetry(cycle),
      movementControl: this.evaluateMovementControl(cycle),
      trajectoryConsistency: this.evaluateTrajectoryConsistency(cycle),
      kneeTracking: this.evaluateKneeTracking(cycle),
      torsoStability: this.evaluateTorsoStability(cycle),
      tempoConsistency: this.evaluateTempoConsistency(cycle),
    };

    // Detect specific issues
    const issues = this.detectIssues(cycle, scores);

    // Calculate overall score
    const overallScore = this.calculateOverallScore(scores);
    const overallGrade = this.determineGrade(overallScore);

    // Determine if valid rep
    const isValidRep = this.isValidRep(cycle, scores);

    // Identify positive aspects
    const positives = this.identifyPositives(scores);

    // Extract summary metrics
    const metrics = this.extractMetricsSummary(cycle);

    return {
      overallScore,
      overallGrade,
      isValidRep,
      scores,
      issues,
      positives,
      // Feedback messages are set by FeedbackGenerator
      primaryFeedback: {
        type: 'instruction',
        priority: 'medium',
        message: '',
      },
      secondaryFeedback: [],
      metrics,
    };
  }

  // ===========================================================================
  // Category Score Functions (each returns 0-100)
  // ===========================================================================

  /**
   * Evaluate depth achievement (0-100)
   * Optimal: 90-100° = 100 points
   * Acceptable: 85-90° or 100-110° = 50-95 points
   * Below 120° = 0 points (invalid)
   */
  evaluateDepthAchievement(cycle: CycleData): number {
    const config = this.config.depth;
    const bottomKneeAngle = Math.min(
      cycle.bottomPosition.leftKneeAngle,
      cycle.bottomPosition.rightKneeAngle
    );

    // Optimal depth (90-100 degrees)
    if (bottomKneeAngle >= config.optimal.min && bottomKneeAngle <= config.optimal.max) {
      return 100;
    }

    // Slightly below optimal (ATG: 85-90)
    if (bottomKneeAngle >= config.acceptable.min && bottomKneeAngle < config.optimal.min) {
      return 95 - (config.optimal.min - bottomKneeAngle) * 2;
    }

    // Above optimal (100-110)
    if (bottomKneeAngle > config.optimal.max && bottomKneeAngle <= config.acceptable.max) {
      return 100 - (bottomKneeAngle - config.optimal.max) * 5;
    }

    // Insufficient depth (110-120)
    if (bottomKneeAngle > config.acceptable.max && bottomKneeAngle <= config.minimum) {
      return 50 - (bottomKneeAngle - config.acceptable.max) * 5;
    }

    // Too shallow (>120) - not a valid rep
    return 0;
  }

  /**
   * Evaluate depth symmetry (0-100)
   * Compare left/right knee angles at bottom
   */
  evaluateDepthSymmetry(cycle: CycleData): number {
    const difference = Math.abs(
      cycle.bottomPosition.leftKneeAngle - cycle.bottomPosition.rightKneeAngle
    );
    const config = this.config.symmetry;

    // Perfect symmetry threshold
    if (difference <= config.excellent) return 100;

    // Acceptable asymmetry
    if (difference <= config.good) return 95;
    if (difference <= config.acceptable) return 85;
    if (difference <= config.warning) return 70;
    if (difference <= config.warning + 3) return 55;

    // Significant asymmetry
    return Math.max(0, 40 - (difference - config.warning - 3) * 3);
  }

  /**
   * Evaluate movement control (0-100)
   * Check descent velocity (not too fast)
   * Check bottom pause (not bouncing)
   * Check ascent consistency
   */
  evaluateMovementControl(cycle: CycleData): number {
    let score = 100;

    // Calculate angular velocities
    const velocities = this.calculateAngularVelocities(cycle.frames);

    // Check for sudden drops (high descent velocity)
    const descentVelocities = velocities
      .filter(v => v.phase === 'DESCENDING')
      .map(v => Math.abs(v.velocity));

    if (descentVelocities.length > 0) {
      const maxDescentVelocity = Math.max(...descentVelocities);

      if (maxDescentVelocity > 8) score -= 30;       // Dropping fast
      else if (maxDescentVelocity > 5) score -= 15;  // Somewhat fast
      else if (maxDescentVelocity > 3) score -= 5;   // Slightly fast
    }

    // Check for bouncing at bottom (quick direction change)
    if (cycle.phaseDurations.bottom < 100) {   // Less than 100ms at bottom
      score -= 20;
    }

    // Check for controlled ascent
    const ascentVelocities = velocities
      .filter(v => v.phase === 'ASCENDING')
      .map(v => v.velocity);

    if (ascentVelocities.length > 0) {
      const velocityVariance = this.calculateVariance(ascentVelocities);

      if (velocityVariance > 4) score -= 15;         // Jerky ascent
      else if (velocityVariance > 2) score -= 5;     // Somewhat jerky
    }

    return Math.max(0, score);
  }

  /**
   * Evaluate trajectory consistency (0-100)
   * Compare descent and ascent paths
   */
  evaluateTrajectoryConsistency(cycle: CycleData): number {
    const { leftKneePath } = cycle.trajectories;

    if (leftKneePath.length < 4) {
      // Not enough data points
      return 50;
    }

    // Separate descent and ascent paths
    const descentPath = leftKneePath.filter(p => p.phase === 'DESCENDING');
    const ascentPath = leftKneePath.filter(p => p.phase === 'ASCENDING');

    if (descentPath.length < 2 || ascentPath.length < 2) {
      return 50;
    }

    // Normalize paths to same number of points
    const normalizedDescent = this.normalizePath(descentPath.map(p => p.position), 10);
    const normalizedAscent = this.normalizePath(
      ascentPath.map(p => p.position).reverse(),
      10
    );

    // Calculate path deviation
    let totalDeviation = 0;
    for (let i = 0; i < normalizedDescent.length; i++) {
      const dx = normalizedDescent[i].x - normalizedAscent[i].x;
      const dy = normalizedDescent[i].y - normalizedAscent[i].y;
      totalDeviation += Math.sqrt(dx * dx + dy * dy);
    }

    const avgDeviation = totalDeviation / normalizedDescent.length;

    // Score based on deviation (normalized coordinates)
    if (avgDeviation < 0.01) return 100;
    if (avgDeviation < 0.02) return 90;
    if (avgDeviation < 0.03) return 80;
    if (avgDeviation < 0.05) return 65;
    if (avgDeviation < 0.08) return 50;

    return Math.max(0, 35 - (avgDeviation - 0.08) * 200);
  }

  /**
   * Evaluate knee tracking (0-100)
   * Check knee forward offset throughout
   * Check knee position consistency
   */
  evaluateKneeTracking(cycle: CycleData): number {
    let score = 100;
    const config = this.config.kneeForward;

    // Check knee forward drift throughout cycle
    const forwardOffsets = cycle.frames.map(f =>
      Math.max(f.leftKneeForwardOffset, f.rightKneeForwardOffset)
    );
    const maxForwardOffset = Math.max(...forwardOffsets);

    if (maxForwardOffset > config.error) {
      score -= 25;
    } else if (maxForwardOffset > config.warning) {
      score -= 10;
    }

    // Check knee tracking consistency (should follow same path)
    const leftKneeXValues = cycle.trajectories.leftKneePath.map(p => p.position.x);
    const rightKneeXValues = cycle.trajectories.rightKneePath.map(p => p.position.x);

    if (leftKneeXValues.length > 0 && rightKneeXValues.length > 0) {
      const leftKneeXVariance = this.calculateVariance(leftKneeXValues);
      const rightKneeXVariance = this.calculateVariance(rightKneeXValues);
      const avgVariance = (leftKneeXVariance + rightKneeXVariance) / 2;

      if (avgVariance > 0.002) score -= 15;
      else if (avgVariance > 0.001) score -= 5;
    }

    return Math.max(0, score);
  }

  /**
   * Evaluate torso stability (0-100)
   * Check max torso deviation
   * Check torso angle variance
   */
  evaluateTorsoStability(cycle: CycleData): number {
    let score = 100;
    const config = this.config.torso;

    const torsoAngles = cycle.frames.map(f => f.torsoAngle);

    // Check max deviation from vertical
    const maxTorsoAngle = Math.max(...torsoAngles);

    if (maxTorsoAngle > config.error) score -= 30;       // Excessive lean
    else if (maxTorsoAngle > config.warning) score -= 15;  // Significant lean
    else if (maxTorsoAngle > config.acceptable) score -= 5;   // Slight lean

    // Check for torso angle variation (stability)
    const torsoVariance = this.calculateVariance(torsoAngles);

    if (torsoVariance > 25) score -= 20;       // Very unstable
    else if (torsoVariance > 15) score -= 10;  // Somewhat unstable
    else if (torsoVariance > 8) score -= 5;    // Slightly unstable

    return Math.max(0, score);
  }

  /**
   * Evaluate tempo consistency (0-100)
   * Check phase duration ratios
   * Penalize rushed movements
   */
  evaluateTempoConsistency(cycle: CycleData): number {
    let score = 100;
    const config = this.config.timing;

    const { descent, bottom, ascent } = cycle.phaseDurations;
    const totalTime = descent + bottom + ascent;

    // Ideal ratios: 2:1:2 (descent:bottom:ascent)
    const actualDescentRatio = descent / totalTime;
    const actualBottomRatio = bottom / totalTime;
    const actualAscentRatio = ascent / totalTime;

    // Penalize rushing descent
    if (actualDescentRatio < 0.25) score -= 20;
    else if (actualDescentRatio < 0.3) score -= 10;

    // Penalize no pause at bottom
    if (actualBottomRatio < 0.05) score -= 15;
    else if (actualBottomRatio < 0.1) score -= 5;

    // Penalize asymmetric tempo
    const descentAscentRatio = descent / ascent;
    if (descentAscentRatio < 0.5 || descentAscentRatio > 2) score -= 15;
    else if (descentAscentRatio < 0.7 || descentAscentRatio > 1.5) score -= 5;

    // Check total duration is reasonable (not too fast)
    if (totalTime < config.minCycleDuration) score -= 20;         // Less than 1 second
    else if (totalTime < config.minCycleDuration + 500) score -= 10;    // Less than 1.5 seconds

    return Math.max(0, score);
  }

  // ===========================================================================
  // Issue Detection
  // ===========================================================================

  /**
   * Detect specific issues from cycle data and scores
   */
  detectIssues(cycle: CycleData, scores: CategoryScores): CycleIssue[] {
    const issues: CycleIssue[] = [];

    // Depth issues
    const minKneeAngle = Math.min(
      cycle.bottomPosition.leftKneeAngle,
      cycle.bottomPosition.rightKneeAngle
    );

    if (scores.depthAchievement < 50) {
      issues.push({
        code: 'INSUFFICIENT_DEPTH',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Did not reach adequate squat depth',
        value: minKneeAngle,
        threshold: this.config.depth.acceptable.max,
      });
    }

    if (minKneeAngle < this.config.depth.acceptable.min) {
      issues.push({
        code: 'EXCESSIVE_DEPTH',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Squat depth exceeds recommended range',
        value: minKneeAngle,
        threshold: this.config.depth.acceptable.min,
      });
    }

    // Knee tracking issues
    const maxKneeForward = Math.max(
      cycle.bottomPosition.leftKneeForwardOffset,
      cycle.bottomPosition.rightKneeForwardOffset
    );

    if (maxKneeForward > this.config.kneeForward.warning) {
      issues.push({
        code: 'KNEE_FORWARD_DRIFT',
        severity: maxKneeForward > this.config.kneeForward.error ? 'error' : 'warning',
        phase: 'BOTTOM',
        description: 'Knees drifted too far forward over toes',
        value: maxKneeForward,
        threshold: this.config.kneeForward.acceptable,
      });
    }

    // Torso stability issues
    if (cycle.bottomPosition.torsoAngle > this.config.torso.warning) {
      issues.push({
        code: 'TORSO_EXCESSIVE_LEAN',
        severity: cycle.bottomPosition.torsoAngle > this.config.torso.error ? 'error' : 'warning',
        phase: 'BOTTOM',
        description: 'Excessive forward lean of torso',
        value: cycle.bottomPosition.torsoAngle,
        threshold: this.config.torso.acceptable,
      });
    }

    // Torso instability (variance check)
    const torsoAngles = cycle.frames.map(f => f.torsoAngle);
    const torsoVariance = this.calculateVariance(torsoAngles);

    if (torsoVariance > 15) {
      issues.push({
        code: 'TORSO_INSTABILITY',
        severity: 'warning',
        phase: 'overall',
        description: 'Torso angle varied significantly during the rep',
        value: torsoVariance,
        threshold: 15,
      });
    }

    // Movement control issues
    if (scores.movementControl < 60) {
      const velocities = this.calculateAngularVelocities(cycle.frames);
      const descentVelocities = velocities
        .filter(v => v.phase === 'DESCENDING')
        .map(v => Math.abs(v.velocity));

      if (descentVelocities.length > 0 && Math.max(...descentVelocities) > 5) {
        issues.push({
          code: 'UNCONTROLLED_DESCENT',
          severity: 'error',
          phase: 'DESCENDING',
          description: 'Descent was too fast or uncontrolled',
        });
      }

      const ascentVelocities = velocities
        .filter(v => v.phase === 'ASCENDING')
        .map(v => v.velocity);

      if (ascentVelocities.length > 0 && this.calculateVariance(ascentVelocities) > 4) {
        issues.push({
          code: 'UNCONTROLLED_ASCENT',
          severity: 'warning',
          phase: 'ASCENDING',
          description: 'Ascent was jerky or uncontrolled',
        });
      }
    }

    // Bottom pause issues
    if (cycle.phaseDurations.bottom < this.config.timing.minBottomPause) {
      issues.push({
        code: 'RUSHED_BOTTOM',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Did not pause at bottom position',
        value: cycle.phaseDurations.bottom,
        threshold: this.config.timing.minBottomPause,
      });
    }

    // Symmetry issues
    const angleDiff = Math.abs(
      cycle.bottomPosition.leftKneeAngle - cycle.bottomPosition.rightKneeAngle
    );

    if (angleDiff > this.config.symmetry.acceptable) {
      issues.push({
        code: 'KNEE_ASYMMETRY',
        severity: angleDiff > this.config.symmetry.warning ? 'error' : 'warning',
        phase: 'BOTTOM',
        description: 'Significant difference between left and right knee angles',
        value: angleDiff,
        threshold: this.config.symmetry.acceptable,
      });
    }

    // Trajectory consistency issues
    if (scores.trajectoryConsistency < 50) {
      issues.push({
        code: 'ASYMMETRIC_TRAJECTORY',
        severity: 'warning',
        phase: 'overall',
        description: 'Descent and ascent paths differed significantly',
      });
    }

    return issues;
  }

  // ===========================================================================
  // Overall Scoring
  // ===========================================================================

  /**
   * Calculate weighted average of all category scores
   */
  calculateOverallScore(scores: CategoryScores): number {
    const weights = this.config.weights;

    let weightedSum = 0;
    let totalWeight = 0;

    for (const [category, weight] of Object.entries(weights)) {
      const weightValue = weight as number;
      weightedSum += scores[category as keyof CategoryScores] * weightValue;
      totalWeight += weightValue;
    }

    return Math.round(weightedSum / totalWeight);
  }

  /**
   * Determine grade from score
   * 90+ = excellent, 75+ = good, 60+ = fair, else needs_work
   */
  determineGrade(score: number): QualityGrade {
    if (score >= 90) return 'excellent';
    if (score >= 75) return 'good';
    if (score >= 60) return 'fair';
    return 'needs_work';
  }

  /**
   * Check if cycle should count as a valid rep
   */
  isValidRep(cycle: CycleData, scores: CategoryScores): boolean {
    // Must achieve minimum depth
    if (scores.depthAchievement === 0) return false;

    // Must have reasonable control (not dropping or bouncing too much)
    if (scores.movementControl < 40) return false;

    // Must complete all phases
    if (cycle.phaseDurations.descent === 0 || cycle.phaseDurations.ascent === 0) {
      return false;
    }

    // Must have minimum number of frames
    if (cycle.totalFrames < 15) return false;

    return true;
  }

  // ===========================================================================
  // Helper Methods
  // ===========================================================================

  /**
   * Identify positive aspects from scores
   */
  private identifyPositives(scores: CategoryScores): string[] {
    const positives: string[] = [];

    if (scores.depthAchievement >= 90) {
      positives.push('Excellent depth achieved!');
    }

    if (scores.movementControl >= 90) {
      positives.push('Great controlled movement!');
    }

    if (scores.torsoStability >= 90) {
      positives.push('Strong torso stability!');
    }

    if (scores.depthSymmetry >= 95) {
      positives.push('Perfect balance between both legs!');
    }

    if (scores.kneeTracking >= 90) {
      positives.push('Excellent knee tracking!');
    }

    return positives.slice(0, 2); // Max 2 positives
  }

  /**
   * Extract summary metrics from cycle
   */
  private extractMetricsSummary(cycle: CycleData): CycleMetricsSummary {
    const minKneeAngle = Math.min(
      cycle.bottomPosition.leftKneeAngle,
      cycle.bottomPosition.rightKneeAngle
    );

    const torsoAngles = cycle.frames.map(f => f.torsoAngle);
    const maxTorsoDeviation = Math.max(...torsoAngles);

    const forwardOffsets = cycle.frames.map(f =>
      Math.max(f.leftKneeForwardOffset, f.rightKneeForwardOffset)
    );
    const maxKneeForwardOffset = Math.max(...forwardOffsets);

    const descentAscentRatio = cycle.phaseDurations.descent / cycle.phaseDurations.ascent;

    const velocities = this.calculateAngularVelocities(cycle.frames);
    const velocityVariance = this.calculateVariance(velocities.map(v => v.velocity));

    return {
      minKneeAngle,
      maxTorsoDeviation,
      maxKneeForwardOffset,
      descentAscentRatio,
      velocityVariance,
      totalDuration: cycle.duration,
    };
  }

  /**
   * Calculate angular velocities from frame sequence
   */
  private calculateAngularVelocities(
    frames: FrameMetrics[]
  ): Array<{ phase: string; velocity: number }> {
    const velocities: Array<{ phase: string; velocity: number }> = [];

    for (let i = 1; i < frames.length; i++) {
      const prevFrame = frames[i - 1];
      const currFrame = frames[i];

      const avgPrevAngle = (prevFrame.leftKneeAngle + prevFrame.rightKneeAngle) / 2;
      const avgCurrAngle = (currFrame.leftKneeAngle + currFrame.rightKneeAngle) / 2;

      const velocity = avgCurrAngle - avgPrevAngle;

      velocities.push({
        phase: currFrame.currentPhase,
        velocity,
      });
    }

    return velocities;
  }

  /**
   * Calculate variance of a numeric array
   */
  private calculateVariance(values: number[]): number {
    if (values.length === 0) return 0;

    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;

    return variance;
  }

  /**
   * Normalize a path to a specific number of points using interpolation
   */
  private normalizePath(path: Point3D[], targetPoints: number): Point3D[] {
    if (path.length === 0) return [];
    if (path.length === 1) return Array(targetPoints).fill(path[0]);
    if (path.length === targetPoints) return [...path];

    const normalized: Point3D[] = [];
    const step = (path.length - 1) / (targetPoints - 1);

    for (let i = 0; i < targetPoints; i++) {
      const index = i * step;
      const lowerIndex = Math.floor(index);
      const upperIndex = Math.min(Math.ceil(index), path.length - 1);
      const fraction = index - lowerIndex;

      if (lowerIndex === upperIndex) {
        normalized.push(path[lowerIndex]);
      } else {
        // Linear interpolation
        const lower = path[lowerIndex];
        const upper = path[upperIndex];

        normalized.push({
          x: lower.x + (upper.x - lower.x) * fraction,
          y: lower.y + (upper.y - lower.y) * fraction,
          z: lower.z + (upper.z - lower.z) * fraction,
          visibility: lower.visibility,
        });
      }
    }

    return normalized;
  }
}
