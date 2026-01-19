/**
 * Example usage of PhaseDetector for squat analysis
 *
 * This file demonstrates how to integrate PhaseDetector
 * into a real-time squat analysis system.
 */

import { PhaseDetector, PhaseDetectionResult } from './phaseDetector';
import { Point3D } from '@/types/pose';
import { calculateAngle } from '@/lib/vectorMath';

// Example: Integrate PhaseDetector with MediaPipe pose detection
export class SquatAnalyzer {
  private phaseDetector: PhaseDetector;
  private repCount: number = 0;
  private currentCycleData: PhaseDetectionResult[] = [];

  constructor() {
    this.phaseDetector = new PhaseDetector();
  }

  /**
   * Process a new frame from the pose detector
   */
  public processFrame(keypoints: Point3D[]): SquatFrameResult {
    // Calculate knee angle (average of left and right)
    const leftKneeAngle = this.calculateKneeAngle(keypoints, 'left');
    const rightKneeAngle = this.calculateKneeAngle(keypoints, 'right');
    const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

    // Update phase detector
    const phaseResult = this.phaseDetector.update(avgKneeAngle);

    // Track cycle data
    this.currentCycleData.push(phaseResult);

    // Check for cycle completion
    if (this.phaseDetector.isCycleComplete(phaseResult)) {
      this.repCount++;
      this.onCycleComplete(this.currentCycleData);
      this.currentCycleData = []; // Reset for next cycle
    }

    return {
      phase: phaseResult.currentPhase,
      kneeAngle: avgKneeAngle,
      velocity: phaseResult.angularVelocity,
      repCount: this.repCount,
      transitioned: phaseResult.transitioned,
      feedback: this.generateFeedback(phaseResult, avgKneeAngle),
    };
  }

  /**
   * Calculate knee angle for one side
   */
  private calculateKneeAngle(keypoints: Point3D[], side: 'left' | 'right'): number {
    const landmarks = {
      hip: side === 'left' ? 23 : 24,
      knee: side === 'left' ? 25 : 26,
      ankle: side === 'left' ? 27 : 28,
    };

    return calculateAngle(
      keypoints[landmarks.hip],
      keypoints[landmarks.knee],
      keypoints[landmarks.ankle]
    );
  }

  /**
   * Generate real-time feedback based on phase and angle
   */
  private generateFeedback(result: PhaseDetectionResult, kneeAngle: number): string[] {
    const feedback: string[] = [];

    // Phase-specific feedback
    switch (result.currentPhase) {
      case 'STANDING':
        feedback.push('Ready - Start when ready');
        break;

      case 'DESCENDING':
        if (kneeAngle > 130) {
          feedback.push('Go lower');
        } else {
          feedback.push('Good - Keep descending');
        }
        break;

      case 'BOTTOM':
        if (kneeAngle > 110) {
          feedback.push('Not deep enough - Go lower');
        } else if (kneeAngle < 90) {
          feedback.push('Too deep - Careful!');
        } else {
          feedback.push('Perfect depth - Push up');
        }
        break;

      case 'ASCENDING':
        feedback.push('Good - Push through heels');
        break;
    }

    // Velocity-based feedback
    if (Math.abs(result.angularVelocity) > 10) {
      feedback.push('Slow down - Control the movement');
    }

    return feedback;
  }

  /**
   * Called when a complete squat cycle is detected
   */
  private onCycleComplete(cycleData: PhaseDetectionResult[]): void {
    console.log(`Rep ${this.repCount} completed!`);

    // Analyze the cycle
    const analysis = this.analyzeCycle(cycleData);
    console.log('Cycle analysis:', analysis);
  }

  /**
   * Analyze a complete squat cycle
   */
  private analyzeCycle(cycleData: PhaseDetectionResult[]) {
    // Find minimum angle (deepest point)
    const minAngle = Math.min(...cycleData.map((d) => d.smoothedAngle));

    // Find maximum velocity (how fast they moved)
    const maxVelocity = Math.max(...cycleData.map((d) => Math.abs(d.angularVelocity)));

    // Count frames in each phase
    const phaseDurations = {
      STANDING: 0,
      DESCENDING: 0,
      BOTTOM: 0,
      ASCENDING: 0,
    };

    cycleData.forEach((data) => {
      phaseDurations[data.currentPhase]++;
    });

    return {
      minAngle,
      maxVelocity,
      phaseDurations,
      totalFrames: cycleData.length,
      quality: this.assessQuality(minAngle, phaseDurations),
    };
  }

  /**
   * Assess the quality of the squat rep
   */
  private assessQuality(
    minAngle: number,
    phaseDurations: Record<string, number>
  ): 'excellent' | 'good' | 'needs-improvement' {
    // Check depth
    const hasGoodDepth = minAngle >= 90 && minAngle <= 110;

    // Check if they paused at bottom
    const pausedAtBottom = phaseDurations.BOTTOM >= 2;

    // Check for balanced descent/ascent
    const isBalanced =
      Math.abs(phaseDurations.DESCENDING - phaseDurations.ASCENDING) < 10;

    if (hasGoodDepth && pausedAtBottom && isBalanced) {
      return 'excellent';
    } else if (hasGoodDepth) {
      return 'good';
    } else {
      return 'needs-improvement';
    }
  }

  /**
   * Reset the analyzer
   */
  public reset(): void {
    this.phaseDetector.reset();
    this.repCount = 0;
    this.currentCycleData = [];
  }

  /**
   * Get current rep count
   */
  public getRepCount(): number {
    return this.repCount;
  }
}

// Type for frame analysis result
interface SquatFrameResult {
  phase: string;
  kneeAngle: number;
  velocity: number;
  repCount: number;
  transitioned: boolean;
  feedback: string[];
}

// Example usage in a video processing loop
export function exampleUsage() {
  const analyzer = new SquatAnalyzer();

  // Simulated video frames (in real app, this comes from MediaPipe)
  function onPoseDetected(keypoints: Point3D[]) {
    const result = analyzer.processFrame(keypoints);

    console.log(`Phase: ${result.phase}`);
    console.log(`Knee Angle: ${result.kneeAngle.toFixed(1)}°`);
    console.log(`Reps: ${result.repCount}`);
    console.log(`Feedback: ${result.feedback.join(', ')}`);

    if (result.transitioned) {
      console.log(`Transitioned to ${result.phase}`);
    }
  }

  // Start analyzing
  // onPoseDetected would be called for each video frame
}
