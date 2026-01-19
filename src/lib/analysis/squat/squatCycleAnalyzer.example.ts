// =============================================================================
// SquatCycleAnalyzer Usage Examples
// =============================================================================

import { SquatCycleAnalyzer, createSquatCycleAnalyzer } from './squatCycleAnalyzer';
import type { Point3D, SquatAnalysisResult } from './types';

/**
 * EXAMPLE 1: Basic Usage
 *
 * Simple setup with default configuration
 */
export function basicUsageExample() {
  // Create analyzer with defaults
  const analyzer = createSquatCycleAnalyzer();

  // In your video processing loop, call processFrame for each frame
  function onFrame(mediapipeKeypoints: Point3D[]) {
    const result: SquatAnalysisResult = analyzer.processFrame(mediapipeKeypoints);

    // Display current state
    console.log(`Phase: ${result.currentPhase}`);
    console.log(`Knee Angle: ${result.currentKneeAngle.toFixed(1)}°`);
    console.log(`Reps: ${result.totalReps} (${result.validReps} valid)`);

    // When a cycle completes, feedback is available
    if (result.latestEvaluation) {
      const evaluation = result.latestEvaluation;

      console.log('\n--- Rep Completed ---');
      console.log(`Score: ${evaluation.overallScore}/100 (${evaluation.overallGrade})`);
      console.log(`Valid: ${evaluation.isValidRep}`);

      // Display primary feedback
      console.log(`\nFeedback: ${evaluation.primaryFeedback.message}`);
      if (evaluation.primaryFeedback.detail) {
        console.log(`Detail: ${evaluation.primaryFeedback.detail}`);
      }

      // Display positive reinforcement
      if (evaluation.positives.length > 0) {
        console.log('\nPositives:');
        evaluation.positives.forEach(p => console.log(`  ✓ ${p}`));
      }

      // Display issues
      if (evaluation.issues.length > 0) {
        console.log('\nIssues detected:');
        evaluation.issues.forEach(issue => {
          console.log(`  ${issue.severity.toUpperCase()}: ${issue.description}`);
        });
      }
    }

    // Display session stats (updated after each valid rep)
    if (result.sessionStats) {
      console.log('\n--- Session Stats ---');
      console.log(`Average Score: ${result.sessionStats.averageScore}/100`);
      console.log(`Average Depth: ${result.sessionStats.averageDepth.toFixed(1)}°`);
      console.log(`Best Rep: ${result.sessionStats.bestRep}/100`);
      console.log(`Common Issues: ${result.sessionStats.commonIssues.join(', ')}`);
    }
  }

  // Reset for a new session
  function resetSession() {
    analyzer.reset();
    console.log('Session reset - ready for new workout');
  }

  return { onFrame, resetSession };
}

/**
 * EXAMPLE 2: Custom Configuration for Beginners
 *
 * More lenient depth requirements and safety-focused scoring
 */
export function beginnerConfigExample() {
  const analyzer = createSquatCycleAnalyzer({
    // Lenient depth (don't require full parallel)
    depth: {
      optimal: { min: 95, max: 110 },
      acceptable: { min: 90, max: 120 },
      minimum: 130,  // Still count as valid if they get to 130°
    },

    // More lenient torso lean
    torso: {
      excellent: 15,
      good: 20,
      acceptable: 25,
      warning: 30,
      error: 40,
    },

    // Prioritize safety over depth
    weights: {
      depthAchievement: 0.15,      // Lower weight on depth
      depthSymmetry: 0.10,
      movementControl: 0.30,       // Higher weight on control
      trajectoryConsistency: 0.05,
      kneeTracking: 0.20,          // Higher weight on knee safety
      torsoStability: 0.15,
      tempoConsistency: 0.05,
    }
  });

  return analyzer;
}

/**
 * EXAMPLE 3: Advanced Configuration
 *
 * Strict requirements for experienced lifters
 */
export function advancedConfigExample() {
  const analyzer = new SquatCycleAnalyzer({
    // Strict depth requirements
    depth: {
      optimal: { min: 85, max: 95 },    // Below parallel
      acceptable: { min: 80, max: 100 },
      minimum: 110,                      // Must be deep
    },

    // Strict torso control
    torso: {
      excellent: 8,
      good: 12,
      acceptable: 15,
      warning: 20,
      error: 30,
    },

    // Focus on form quality
    weights: {
      depthAchievement: 0.25,
      depthSymmetry: 0.15,           // Higher weight on symmetry
      movementControl: 0.20,
      trajectoryConsistency: 0.15,   // Higher weight on trajectory
      kneeTracking: 0.10,
      torsoStability: 0.10,
      tempoConsistency: 0.05,
    }
  });

  return analyzer;
}

/**
 * EXAMPLE 4: React Component Integration
 *
 * How to integrate with a React component using MediaPipe
 */
export function reactIntegrationExample() {
  // This would be inside a React component

  /*
  import { useRef, useEffect, useState } from 'react';
  import { Pose } from '@mediapipe/pose';
  import { createSquatCycleAnalyzer } from '@/lib/analysis/squat';
  import type { SquatAnalysisResult } from '@/lib/analysis/squat';

  function SquatAnalysisComponent() {
    const analyzerRef = useRef(createSquatCycleAnalyzer());
    const [result, setResult] = useState<SquatAnalysisResult | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
      const pose = new Pose({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
        }
      });

      pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        smoothSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      pose.onResults((results) => {
        if (results.poseLandmarks) {
          // MediaPipe landmarks are already in Point3D format
          const analysisResult = analyzerRef.current.processFrame(results.poseLandmarks);
          setResult(analysisResult);
        }
      });

      // Start camera and process frames
      const camera = new Camera(videoRef.current!, {
        onFrame: async () => {
          await pose.send({ image: videoRef.current! });
        },
        width: 1280,
        height: 720
      });
      camera.start();

      return () => {
        camera.stop();
      };
    }, []);

    return (
      <div>
        <video ref={videoRef} />

        {result && (
          <div className="analysis-overlay">
            <div className="phase-indicator">
              Phase: {result.currentPhase}
            </div>

            <div className="rep-counter">
              Reps: {result.validReps} / {result.totalReps}
            </div>

            {result.latestEvaluation && (
              <div className="feedback">
                <h3>Last Rep: {result.latestEvaluation.overallGrade}</h3>
                <p>{result.latestEvaluation.primaryFeedback.message}</p>
              </div>
            )}

            {result.sessionStats && (
              <div className="session-stats">
                <p>Average Score: {result.sessionStats.averageScore}</p>
                <p>Best Rep: {result.sessionStats.bestRep}</p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  */
}

/**
 * EXAMPLE 5: Accessing Detailed Cycle Data
 *
 * For advanced analysis and visualization
 */
export function detailedDataExample() {
  const analyzer = createSquatCycleAnalyzer();

  // After processing frames...
  function analyzeSession() {
    // Get all completed cycles
    const allCycles = analyzer.getCompletedCycles();

    console.log(`\nTotal cycles completed: ${allCycles.length}`);

    // Analyze each cycle
    allCycles.forEach((cycle, index) => {
      console.log(`\n--- Cycle ${index + 1} ---`);
      console.log(`Duration: ${cycle.duration}ms`);
      console.log(`Frames: ${cycle.totalFrames}`);
      console.log(`Bottom depth: ${cycle.bottomPosition.leftKneeAngle.toFixed(1)}°`);

      // Phase timing breakdown
      console.log('Phase Durations:');
      console.log(`  Descent: ${cycle.phaseDurations.descent}ms`);
      console.log(`  Bottom: ${cycle.phaseDurations.bottom}ms`);
      console.log(`  Ascent: ${cycle.phaseDurations.ascent}ms`);

      // Access trajectory data for visualization
      console.log(`\nTrajectory points:`);
      console.log(`  Left knee: ${cycle.trajectories.leftKneePath.length} points`);
      console.log(`  Right knee: ${cycle.trajectories.rightKneePath.length} points`);
      console.log(`  Hip: ${cycle.trajectories.hipPath.length} points`);
    });

    // Get latest cycle only
    const latestCycle = analyzer.getLatestCycle();
    if (latestCycle) {
      console.log(`\nMost recent cycle ID: ${latestCycle.cycleId}`);
    }

    // Get session statistics
    const stats = analyzer.getSessionStats();
    if (stats) {
      console.log('\nSession Summary:');
      console.log(`  Average Score: ${stats.averageScore}`);
      console.log(`  Average Depth: ${stats.averageDepth}°`);
      console.log(`  Best Rep: ${stats.bestRep}`);
      console.log(`  Common Issues: ${stats.commonIssues.join(', ')}`);
    }
  }

  return analyzeSession;
}

/**
 * EXAMPLE 6: Reset and Session Management
 */
export function sessionManagementExample() {
  const analyzer = createSquatCycleAnalyzer();

  function startNewWorkout() {
    // Clear all history and statistics
    analyzer.reset();
    console.log('New workout session started');
  }

  function getCurrentProgress() {
    return {
      totalReps: analyzer.getTotalRepCount(),
      validReps: analyzer.getValidRepCount(),
      currentPhase: analyzer.getCurrentPhase(),
      stats: analyzer.getSessionStats(),
    };
  }

  function endWorkout() {
    const finalStats = analyzer.getSessionStats();
    const totalReps = analyzer.getTotalRepCount();

    console.log('\n=== Workout Complete ===');
    console.log(`Total Reps: ${totalReps}`);

    if (finalStats) {
      console.log(`Valid Reps: ${analyzer.getValidRepCount()}`);
      console.log(`Average Score: ${finalStats.averageScore}/100`);
      console.log(`Best Rep: ${finalStats.bestRep}/100`);
      console.log(`Average Depth: ${finalStats.averageDepth.toFixed(1)}°`);

      if (finalStats.commonIssues.length > 0) {
        console.log('\nAreas to work on:');
        finalStats.commonIssues.forEach(issue => {
          console.log(`  - ${issue}`);
        });
      }
    }
  }

  return { startNewWorkout, getCurrentProgress, endWorkout };
}
