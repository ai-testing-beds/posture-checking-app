// =============================================================================
// CycleCollector: Collect and buffer frame data throughout a squat cycle
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md
// =============================================================================

import type {
  CycleData,
  FrameMetrics,
  BottomPosition,
  PhaseTransitions,
  CycleTrajectories,
  TrajectoryPoint,
  PhaseDurations,
  SquatPhase,
  CollectorResult,
} from './types';
import { DEFAULT_CYCLE_CONFIG } from './config';
import { PhaseDetector } from './phaseDetector';

/**
 * CycleCollector buffers frame metrics throughout a complete squat cycle,
 * tracking phase transitions, bottom position, and trajectory data.
 *
 * Cycle boundaries:
 * - Start: STANDING → DESCENDING transition
 * - End: ASCENDING → STANDING transition
 */
export class CycleCollector {
  private phaseDetector: PhaseDetector;
  private config: typeof DEFAULT_CYCLE_CONFIG;

  // Collection state
  private isCollecting: boolean = false;
  private frameBuffer: FrameMetrics[] = [];
  private cycleCounter: number = 0;

  // Current cycle data (partial until complete)
  private currentCycleId: string | null = null;
  private cycleStartTime: number = 0;
  private cycleStartFrame: number = 0;

  // Phase timing tracking
  private phaseStartTimes: Map<SquatPhase, number> = new Map();
  private phaseStartFrames: Map<SquatPhase, number> = new Map();

  // Transition tracking
  private transitions: Partial<PhaseTransitions> = {};

  // Bottom position tracking
  private bottomPositionData: BottomPosition | null = null;
  private minKneeAngleInCycle: number = 180;

  // Completed cycles history
  private completedCycles: CycleData[] = [];

  constructor(config: typeof DEFAULT_CYCLE_CONFIG = DEFAULT_CYCLE_CONFIG) {
    this.phaseDetector = new PhaseDetector();
    this.config = config;
  }

  /**
   * Process a new frame and detect cycle boundaries
   *
   * @param metrics - Frame metrics to process
   * @returns CollectorResult with cycle completion status
   */
  public processFrame(metrics: FrameMetrics): CollectorResult {
    // Calculate average knee angle for phase detection
    const avgKneeAngle = (metrics.leftKneeAngle + metrics.rightKneeAngle) / 2;

    // Update phase detector
    const phaseResult = this.phaseDetector.update(avgKneeAngle);

    // Set the phase on the metrics
    metrics.currentPhase = phaseResult.currentPhase;

    // Handle cycle start (STANDING → DESCENDING)
    if (
      !this.isCollecting &&
      phaseResult.transitioned &&
      phaseResult.previousPhase === 'STANDING' &&
      phaseResult.currentPhase === 'DESCENDING'
    ) {
      this.startCycle(metrics);
    }

    // Collect frame if in active cycle
    if (this.isCollecting) {
      this.addFrame(metrics);

      // Track phase transitions
      if (phaseResult.transitioned) {
        this.recordPhaseTransition(
          phaseResult.previousPhase!,
          phaseResult.currentPhase,
          metrics.frameIndex
        );
      }

      // Update bottom position tracking
      this.updateBottomPosition(metrics);

      // Handle cycle completion (ASCENDING → STANDING)
      if (
        phaseResult.transitioned &&
        phaseResult.previousPhase === 'ASCENDING' &&
        phaseResult.currentPhase === 'STANDING'
      ) {
        return this.completeCycle(metrics);
      }
    }

    return {
      cycleCompleted: false,
      currentPhase: phaseResult.currentPhase,
      isCollecting: this.isCollecting,
    };
  }

  /**
   * Initialize a new cycle collection
   */
  private startCycle(metrics: FrameMetrics): void {
    this.isCollecting = true;
    this.frameBuffer = [];
    this.cycleCounter++;

    // Generate unique cycle ID
    this.currentCycleId = this.generateCycleId();
    this.cycleStartTime = metrics.timestamp;
    this.cycleStartFrame = metrics.frameIndex;

    // Reset tracking data
    this.transitions = {
      standingToDescending: metrics.frameIndex,
    };
    this.bottomPositionData = null;
    this.minKneeAngleInCycle = 180;
    this.phaseStartTimes.clear();
    this.phaseStartFrames.clear();

    // Record phase start
    this.phaseStartTimes.set('DESCENDING', metrics.timestamp);
    this.phaseStartFrames.set('DESCENDING', metrics.frameIndex);
  }

  /**
   * Add a frame to the current cycle buffer
   */
  private addFrame(metrics: FrameMetrics): void {
    this.frameBuffer.push(metrics);
  }

  /**
   * Record a phase transition
   */
  private recordPhaseTransition(
    fromPhase: SquatPhase,
    toPhase: SquatPhase,
    frameIndex: number
  ): void {
    // Record phase start time
    const currentFrame = this.frameBuffer[this.frameBuffer.length - 1];
    this.phaseStartTimes.set(toPhase, currentFrame.timestamp);
    this.phaseStartFrames.set(toPhase, frameIndex);

    // Record specific transitions
    if (fromPhase === 'DESCENDING' && toPhase === 'BOTTOM') {
      this.transitions.descendingToBottom = frameIndex;
    } else if (fromPhase === 'BOTTOM' && toPhase === 'ASCENDING') {
      this.transitions.bottomToAscending = frameIndex;
    } else if (fromPhase === 'ASCENDING' && toPhase === 'STANDING') {
      this.transitions.ascendingToStanding = frameIndex;
    }
  }

  /**
   * Update bottom position tracking with current frame
   */
  private updateBottomPosition(metrics: FrameMetrics): void {
    const currentMinAngle = Math.min(metrics.leftKneeAngle, metrics.rightKneeAngle);

    // Track the deepest position in the cycle
    if (currentMinAngle < this.minKneeAngleInCycle) {
      this.minKneeAngleInCycle = currentMinAngle;

      // Store bottom position data
      this.bottomPositionData = {
        frameIndex: metrics.frameIndex,
        timestamp: metrics.timestamp,
        leftKneeAngle: metrics.leftKneeAngle,
        rightKneeAngle: metrics.rightKneeAngle,
        hipDepth: metrics.hipDepth,
        torsoAngle: metrics.torsoAngle,
        leftKneeForwardOffset: metrics.leftKneeForwardOffset,
        rightKneeForwardOffset: metrics.rightKneeForwardOffset,
      };
    }
  }

  /**
   * Complete the current cycle and return the cycle data
   */
  private completeCycle(endMetrics: FrameMetrics): CollectorResult {
    // Build complete cycle data
    const cycleData = this.buildCycleData(endMetrics);

    // Validate the cycle
    const isValid = this.validateCycle(cycleData);

    // Store completed cycle if valid
    if (isValid) {
      this.completedCycles.push(cycleData);
    }

    // Reset collection state
    this.resetCollectionState();

    return {
      cycleCompleted: true,
      completedCycle: cycleData,
      isValid,
      currentPhase: 'STANDING',
      isCollecting: false,
    };
  }

  /**
   * Build complete CycleData from buffered frames
   */
  private buildCycleData(endMetrics: FrameMetrics): CycleData {
    const endTime = endMetrics.timestamp;
    const duration = endTime - this.cycleStartTime;

    return {
      cycleId: this.currentCycleId!,
      cycleNumber: this.cycleCounter,
      startTime: this.cycleStartTime,
      endTime,
      duration,
      phaseDurations: this.calculatePhaseDurations(),
      frames: [...this.frameBuffer],
      totalFrames: this.frameBuffer.length,
      bottomPosition: this.bottomPositionData!,
      transitions: this.transitions as PhaseTransitions,
      trajectories: this.buildTrajectories(),
    };
  }

  /**
   * Calculate time spent in each phase
   */
  private calculatePhaseDurations(): PhaseDurations {
    const descentStart = this.phaseStartTimes.get('DESCENDING') || this.cycleStartTime;
    const bottomStart = this.phaseStartTimes.get('BOTTOM') || descentStart;
    const ascentStart = this.phaseStartTimes.get('ASCENDING') || bottomStart;
    const cycleEnd = this.frameBuffer[this.frameBuffer.length - 1]?.timestamp || ascentStart;

    return {
      descent: bottomStart - descentStart,
      bottom: ascentStart - bottomStart,
      ascent: cycleEnd - ascentStart,
    };
  }

  /**
   * Build trajectory data from frame buffer
   */
  private buildTrajectories(): CycleTrajectories {
    const leftKneePath: TrajectoryPoint[] = [];
    const rightKneePath: TrajectoryPoint[] = [];
    const hipPath: TrajectoryPoint[] = [];
    const torsoAngleSeries: Array<{ frame: number; phase: SquatPhase; angle: number }> = [];

    for (const frame of this.frameBuffer) {
      leftKneePath.push({
        frame: frame.frameIndex,
        phase: frame.currentPhase,
        position: frame.leftKneePosition,
        angle: frame.leftKneeAngle,
      });

      rightKneePath.push({
        frame: frame.frameIndex,
        phase: frame.currentPhase,
        position: frame.rightKneePosition,
        angle: frame.rightKneeAngle,
      });

      hipPath.push({
        frame: frame.frameIndex,
        phase: frame.currentPhase,
        position: frame.hipMidpoint,
      });

      torsoAngleSeries.push({
        frame: frame.frameIndex,
        phase: frame.currentPhase,
        angle: frame.torsoAngle,
      });
    }

    return {
      leftKneePath,
      rightKneePath,
      hipPath,
      torsoAngleSeries,
    };
  }

  /**
   * Validate if the cycle meets minimum requirements
   */
  private validateCycle(cycle: CycleData): boolean {
    // Check minimum frame count
    if (cycle.totalFrames < this.config.minCycleFrames) {
      return false;
    }

    // Must have start and end transitions at minimum
    const transitions = cycle.transitions;
    if (
      transitions.standingToDescending === undefined ||
      transitions.ascendingToStanding === undefined
    ) {
      return false;
    }

    // Check if bottom position was recorded
    if (!cycle.bottomPosition) {
      return false;
    }

    // Check minimum depth was achieved (allow some tolerance)
    const minAngle = Math.min(
      cycle.bottomPosition.leftKneeAngle,
      cycle.bottomPosition.rightKneeAngle
    );
    // Allow up to 15 degrees above the bottom threshold
    if (minAngle > this.config.bottomEntryAngle + 15) {
      return false;
    }

    // All validations passed
    return true;
  }

  /**
   * Reset collection state for next cycle
   */
  private resetCollectionState(): void {
    this.isCollecting = false;
    this.frameBuffer = [];
    this.currentCycleId = null;
    this.cycleStartTime = 0;
    this.cycleStartFrame = 0;
    this.transitions = {};
    this.bottomPositionData = null;
    this.minKneeAngleInCycle = 180;
    this.phaseStartTimes.clear();
    this.phaseStartFrames.clear();
  }

  /**
   * Generate a unique cycle ID
   * Uses timestamp + counter for uniqueness without requiring crypto API
   */
  private generateCycleId(): string {
    const timestamp = Date.now();
    const counter = this.cycleCounter;
    return `cycle-${timestamp}-${counter}`;
  }

  /**
   * Abort the current cycle collection (if incomplete)
   */
  public abortCycle(): void {
    if (this.isCollecting) {
      this.resetCollectionState();
      this.phaseDetector.reset();
    }
  }

  /**
   * Get all completed cycles
   */
  public getCompletedCycles(): CycleData[] {
    return [...this.completedCycles];
  }

  /**
   * Get total number of completed cycles
   */
  public getTotalCycleCount(): number {
    return this.completedCycles.length;
  }

  /**
   * Get current collection status
   */
  public getCollectionStatus(): {
    isCollecting: boolean;
    currentPhase: SquatPhase;
    bufferedFrames: number;
  } {
    return {
      isCollecting: this.isCollecting,
      currentPhase: this.phaseDetector.getCurrentPhase(),
      bufferedFrames: this.frameBuffer.length,
    };
  }

  /**
   * Reset the entire collector (clears history)
   */
  public reset(): void {
    this.abortCycle();
    this.completedCycles = [];
    this.cycleCounter = 0;
  }

  /**
   * Get the most recent completed cycle
   */
  public getLatestCycle(): CycleData | null {
    if (this.completedCycles.length === 0) {
      return null;
    }
    return this.completedCycles[this.completedCycles.length - 1];
  }
}
