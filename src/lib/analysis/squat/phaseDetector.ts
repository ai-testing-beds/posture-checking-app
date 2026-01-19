import { SquatPhase } from './types';
import { PHASE_THRESHOLDS, SMOOTHING_CONFIG } from './config';

/**
 * Extended result of phase transition detection
 * Includes additional metrics beyond the base PhaseTransitionResult
 */
export interface PhaseDetectionResult {
  currentPhase: SquatPhase;
  previousPhase: SquatPhase | null;
  transitioned: boolean;
  framesInPhase: number;
  angularVelocity: number;
  smoothedAngle: number;
}

/**
 * PhaseDetector implements a state machine for tracking squat phases
 * based on knee angle and angular velocity.
 *
 * State transitions:
 * - STANDING → DESCENDING: angle < 145° and velocity < 0
 * - DESCENDING → BOTTOM: angle <= 115° and |velocity| < threshold
 * - BOTTOM → ASCENDING: angle > 115° and velocity > threshold
 * - ASCENDING → STANDING: angle >= 160° (cycle complete)
 */
export class PhaseDetector {
  private currentPhase: SquatPhase = 'STANDING';
  private framesInPhase: number = 0;

  // Angle history for velocity calculation
  private angleHistory: number[] = [];

  // Smoothed values
  private smoothedAngle: number = 180;
  private smoothedVelocity: number = 0;

  /**
   * Reset the phase detector to initial state
   */
  public reset(): void {
    this.currentPhase = 'STANDING';
    this.framesInPhase = 0;
    this.angleHistory = [];
    this.smoothedAngle = 180;
    this.smoothedVelocity = 0;
  }

  /**
   * Update the phase detector with a new knee angle measurement
   *
   * @param kneeAngle - Current knee angle in degrees (hip-knee-ankle)
   * @returns PhaseDetectionResult with current state and transition info
   */
  public update(kneeAngle: number): PhaseDetectionResult {
    // Apply exponential moving average to smooth angle
    this.smoothedAngle = this.smoothAngle(kneeAngle);

    // Calculate angular velocity
    const angularVelocity = this.calculateAngularVelocity(this.smoothedAngle);

    // Apply exponential moving average to smooth velocity
    this.smoothedVelocity = this.smoothVelocity(angularVelocity);

    // Detect phase transition
    const previousPhase = this.currentPhase;
    const newPhase = this.detectPhaseTransition(this.smoothedAngle, this.smoothedVelocity);

    const transitioned = newPhase !== previousPhase;

    // Update phase and frame counter
    if (transitioned) {
      this.currentPhase = newPhase;
      this.framesInPhase = 1;
    } else {
      this.framesInPhase++;
    }

    return {
      currentPhase: this.currentPhase,
      previousPhase,
      transitioned,
      framesInPhase: this.framesInPhase,
      angularVelocity: this.smoothedVelocity,
      smoothedAngle: this.smoothedAngle,
    };
  }

  /**
   * Get the current phase without updating
   */
  public getCurrentPhase(): SquatPhase {
    return this.currentPhase;
  }

  /**
   * Get the number of frames spent in the current phase
   */
  public getFramesInPhase(): number {
    return this.framesInPhase;
  }

  /**
   * Apply exponential moving average to smooth angle measurements
   */
  private smoothAngle(newAngle: number): number {
    const alpha = SMOOTHING_CONFIG.ANGLE_SMOOTHING_ALPHA;
    return alpha * newAngle + (1 - alpha) * this.smoothedAngle;
  }

  /**
   * Apply exponential moving average to smooth velocity measurements
   */
  private smoothVelocity(newVelocity: number): number {
    const alpha = SMOOTHING_CONFIG.VELOCITY_SMOOTHING_ALPHA;
    return alpha * newVelocity + (1 - alpha) * this.smoothedVelocity;
  }

  /**
   * Calculate angular velocity using recent angle history
   * Positive velocity = increasing angle (ascending)
   * Negative velocity = decreasing angle (descending)
   */
  private calculateAngularVelocity(currentAngle: number): number {
    // Add current angle to history
    this.angleHistory.push(currentAngle);

    // Keep only the most recent angles based on window size
    const windowSize = SMOOTHING_CONFIG.VELOCITY_WINDOW_SIZE;
    if (this.angleHistory.length > windowSize) {
      this.angleHistory.shift();
    }

    // Need at least 2 points to calculate velocity
    if (this.angleHistory.length < 2) {
      return 0;
    }

    // Calculate velocity as average rate of change
    // velocity = (current - oldest) / number of frames
    const oldest = this.angleHistory[0];
    const current = this.angleHistory[this.angleHistory.length - 1];
    const frames = this.angleHistory.length - 1;

    return (current - oldest) / frames;
  }

  /**
   * State machine: Determine phase transitions based on angle and velocity
   */
  private detectPhaseTransition(angle: number, velocity: number): SquatPhase {
    const thresholds = PHASE_THRESHOLDS;

    switch (this.currentPhase) {
      case 'STANDING':
        // STANDING → DESCENDING
        // Transition when angle drops below threshold and moving downward
        if (angle < thresholds.DESCENDING_START_ANGLE && velocity < 0) {
          return 'DESCENDING';
        }
        return 'STANDING';

      case 'DESCENDING':
        // DESCENDING → BOTTOM - enter when angle reaches threshold
        if (angle <= thresholds.BOTTOM_MAX_ANGLE) {
          return 'BOTTOM';
        }
        // DESCENDING → STANDING (abort)
        if (angle >= thresholds.STANDING_MIN_ANGLE) {
          return 'STANDING';
        }
        return 'DESCENDING';

      case 'BOTTOM':
        // BOTTOM → ASCENDING - any positive velocity means rising
        if (angle > thresholds.BOTTOM_MAX_ANGLE && velocity > 0) {
          return 'ASCENDING';
        }
        return 'BOTTOM';

      case 'ASCENDING':
        // ASCENDING → STANDING (cycle complete)
        // Transition when returning to standing position
        if (angle >= thresholds.STANDING_MIN_ANGLE) {
          return 'STANDING';
        }

        // ASCENDING → DESCENDING (abort)
        // User went back down before completing the rep
        if (velocity < -thresholds.VELOCITY_THRESHOLD && angle < thresholds.BOTTOM_MAX_ANGLE) {
          return 'DESCENDING';
        }

        return 'ASCENDING';

      default:
        return 'STANDING';
    }
  }

  /**
   * Check if a complete cycle was just completed
   * (transition from ASCENDING to STANDING)
   */
  public isCycleComplete(result: PhaseDetectionResult): boolean {
    return (
      result.transitioned &&
      result.previousPhase === 'ASCENDING' &&
      result.currentPhase === 'STANDING'
    );
  }

  /**
   * Check if the current phase is at bottom position
   */
  public isAtBottom(): boolean {
    return this.currentPhase === 'BOTTOM';
  }

  /**
   * Check if currently in motion (descending or ascending)
   */
  public isInMotion(): boolean {
    return this.currentPhase === 'DESCENDING' || this.currentPhase === 'ASCENDING';
  }
}
