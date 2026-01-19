# Cycle-Based Squat Posture Evaluation Specification

**Version:** 1.0.0  
**Date:** 2025-01-18  
**Status:** Draft  

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Analysis](#2-problem-analysis)
3. [System Architecture](#3-system-architecture)
4. [Data Structures](#4-data-structures)
5. [Cycle Detection Algorithm](#5-cycle-detection-algorithm)
6. [Data Collection Strategy](#6-data-collection-strategy)
7. [Cycle Quality Evaluation Criteria](#7-cycle-quality-evaluation-criteria)
8. [Feedback Generation System](#8-feedback-generation-system)
9. [TypeScript Interfaces](#9-typescript-interfaces)
10. [Algorithm Pseudocode](#10-algorithm-pseudocode)
11. [Configuration and Thresholds](#11-configuration-and-thresholds)
12. [Migration Strategy](#12-migration-strategy)

---

## 1. Executive Summary

This specification defines a **cycle-based evaluation system** for squat posture analysis that replaces the current frame-by-frame evaluation approach. The system collects data throughout a complete squat repetition, evaluates the entire movement pattern holistically, and provides meaningful, actionable feedback after cycle completion.

### Key Improvements

| Aspect | Current (Frame-Based) | Proposed (Cycle-Based) |
|--------|----------------------|------------------------|
| Evaluation Unit | Single frame | Complete rep cycle |
| Feedback Timing | Every frame (noisy) | Once per completed rep |
| Movement Assessment | Static positions | Dynamic patterns |
| Quality Metrics | Instantaneous angles | Trajectory smoothness, consistency |
| User Experience | Distracting during movement | Clear, actionable post-rep feedback |

---

## 2. Problem Analysis

### 2.1 Current Implementation Issues

The current implementation in `/src/lib/analysis/squat.ts` evaluates each frame independently:

```typescript
// Current: Frame-by-frame evaluation (problematic)
if (minKneeAngle > 110) {
  feedback.push("Go lower");  // Fires during descent - inappropriate!
  isCorrect = false;
}
```

**Problems identified:**

1. **Premature Feedback**: "Go lower" message appears while user is still descending
2. **Feedback Noise**: Status flickers between states during natural movement
3. **No Trajectory Analysis**: Cannot assess movement smoothness or control
4. **Missed Context**: Cannot evaluate symmetry between descent and ascent phases
5. **Static Evaluation**: Treats dynamic movement as series of static poses

### 2.2 Biomechanical Justification

A squat is a **cyclic movement pattern** with distinct phases:

```
STANDING --> DESCENDING --> BOTTOM --> ASCENDING --> STANDING
    |                                                    |
    +---------------------(one rep)-----------------------+
```

Quality assessment must consider:
- **Phase transitions**: Smooth entry/exit from each phase
- **Depth achievement**: Minimum angle reached (not mid-descent angles)
- **Path consistency**: Similar trajectory up and down
- **Control indicators**: Velocity variation, pause at bottom

---

## 3. System Architecture

### 3.1 High-Level Architecture

```
+------------------+     +---------------------+     +-------------------+
|  Pose Detector   | --> |   Cycle Collector   | --> |  Cycle Evaluator  |
|  (MediaPipe)     |     |   (Frame Buffer)    |     |  (Quality Score)  |
+------------------+     +---------------------+     +-------------------+
                                   |                          |
                                   v                          v
                         +---------------------+     +-------------------+
                         |   Phase Detector    |     | Feedback Generator|
                         |   (State Machine)   |     |  (Per-Rep Output) |
                         +---------------------+     +-------------------+
```

### 3.2 Data Flow

```
Frame N --> Extract Metrics --> Buffer to Cycle --> Phase Transition?
                                      |                    |
                                      |              [NO]  |  [YES: Cycle Complete]
                                      |                    v
                                      +---------> Evaluate Cycle --> Generate Feedback
                                                          |
                                                          v
                                                  Clear Buffer & Store History
```

### 3.3 Component Responsibilities

| Component | Responsibility |
|-----------|----------------|
| `PoseDetector` | Extract landmarks from video frames |
| `FrameMetricsExtractor` | Calculate angles, positions from landmarks |
| `CycleCollector` | Buffer frame metrics within active cycle |
| `PhaseDetector` | Track squat phase transitions (state machine) |
| `CycleEvaluator` | Assess quality from collected cycle data |
| `FeedbackGenerator` | Produce human-readable feedback messages |

---

## 4. Data Structures

### 4.1 Frame-Level Metrics

Data collected for each processed frame within a cycle:

```typescript
interface FrameMetrics {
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
```

### 4.2 Cycle Data Structure

Complete data for one squat repetition:

```typescript
interface CycleData {
  // Identification
  cycleId: string;             // Unique identifier (UUID)
  cycleNumber: number;         // Sequential rep number
  
  // Timing
  startTime: number;
  endTime: number;
  duration: number;            // Total cycle time in ms
  
  // Phase Timing (ms)
  phaseDurations: {
    descent: number;
    bottom: number;            // Time spent at bottom position
    ascent: number;
  };
  
  // Frame Collection
  frames: FrameMetrics[];
  totalFrames: number;
  
  // Key Checkpoints
  bottomPosition: {
    frameIndex: number;
    timestamp: number;
    leftKneeAngle: number;
    rightKneeAngle: number;
    hipDepth: number;
  };
  
  // Phase Transition Points
  transitions: {
    standingToDescending: number;    // Frame index
    descendingToBottom: number;
    bottomToAscending: number;
    ascendingToStanding: number;
  };
  
  // Trajectory Paths
  trajectories: {
    leftKneePath: Point3D[];
    rightKneePath: Point3D[];
    hipPath: Point3D[];
  };
}
```

### 4.3 Cycle Evaluation Result

```typescript
interface CycleEvaluationResult {
  // Overall Assessment
  overallScore: number;        // 0-100 composite score
  overallGrade: QualityGrade;  // 'excellent' | 'good' | 'fair' | 'needs_work'
  isValidRep: boolean;         // Whether to count as valid rep
  
  // Category Scores (0-100)
  scores: {
    depthAchievement: number;
    depthSymmetry: number;
    movementControl: number;
    trajectoryConsistency: number;
    kneeTracking: number;
    torsoStability: number;
    tempoConsistency: number;
  };
  
  // Detected Issues
  issues: CycleIssue[];
  
  // Positive Aspects
  positives: string[];
  
  // Primary Feedback (single most important message)
  primaryFeedback: FeedbackMessage;
  
  // Secondary Feedback (additional details)
  secondaryFeedback: FeedbackMessage[];
  
  // Raw Metrics Summary
  metrics: {
    minKneeAngle: number;
    maxTorsoDeviation: number;
    maxKneeForwardOffset: number;
    descentAscentRatio: number;
    velocityVariance: number;
  };
}
```

### 4.4 Supporting Types

```typescript
type SquatPhase = 
  | 'STANDING' 
  | 'DESCENDING' 
  | 'BOTTOM' 
  | 'ASCENDING';

type QualityGrade = 
  | 'excellent'   // 90-100
  | 'good'        // 75-89
  | 'fair'        // 60-74
  | 'needs_work'; // < 60

interface CycleIssue {
  code: IssueCode;
  severity: 'warning' | 'error';
  phase: SquatPhase | 'overall';
  description: string;
  value?: number;
  threshold?: number;
}

type IssueCode = 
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

interface FeedbackMessage {
  type: 'instruction' | 'correction' | 'encouragement';
  priority: 'high' | 'medium' | 'low';
  message: string;
  detail?: string;
}
```

---

## 5. Cycle Detection Algorithm

### 5.1 State Machine Definition

```typescript
enum SquatPhase {
  STANDING = 'STANDING',
  DESCENDING = 'DESCENDING',
  BOTTOM = 'BOTTOM',
  ASCENDING = 'ASCENDING'
}

interface PhaseTransitionConfig {
  // Angle thresholds (degrees)
  standingMinAngle: 160;           // Legs nearly straight
  descendingEntryAngle: 145;       // Started bending
  bottomEntryAngle: 115;           // Approaching full depth
  bottomExitAngle: 115;            // Starting to rise
  ascendingExitAngle: 155;         // Nearly standing again
  
  // Stability requirements (frames)
  minFramesInBottom: 3;            // Minimum frames at bottom
  
  // Velocity thresholds (degrees per frame)
  descentVelocityThreshold: -0.5;  // Negative = decreasing angle
  ascentVelocityThreshold: 0.5;    // Positive = increasing angle
}
```

### 5.2 State Transition Logic

```
                    +-------------------+
                    |                   |
                    v                   |
               [STANDING]               |
                    |                   |
                    | angle < 145       |
                    v                   |
              [DESCENDING]              |
                    |                   |
                    | angle <= 115      |
                    | velocity < 0.5    |
                    v                   |
                [BOTTOM]                |
                    |                   |
                    | angle > 115       |
                    | velocity > 0.5    |
                    v                   |
              [ASCENDING]               |
                    |                   |
                    | angle >= 160      |
                    +-------------------+
                         (cycle complete)
```

### 5.3 Cycle Boundaries

**Cycle Start**: Transition from STANDING to DESCENDING  
**Cycle End**: Transition from ASCENDING back to STANDING  

A cycle is only valid if:
1. All four phases were visited in order
2. Bottom position reached minimum depth threshold
3. Standing position was fully recovered
4. Minimum frame count was collected (noise filter)

---

## 6. Data Collection Strategy

### 6.1 What to Collect at Each Phase

#### STANDING Phase (Pre-descent baseline)
- Initial posture angles (baseline for comparison)
- Starting hip/shoulder positions
- Confidence that user is ready to squat

#### DESCENDING Phase
- Frame-by-frame knee angles (trajectory)
- Descent velocity (rate of angle change)
- Knee X position vs foot (forward drift tracking)
- Torso angle changes
- Left/Right symmetry metrics

#### BOTTOM Phase
- Minimum knee angle achieved (depth)
- Time spent at bottom (pause/control)
- Hip depth (Y coordinate)
- Knee forward position at depth
- Torso angle at depth
- Left/Right angle difference

#### ASCENDING Phase
- Frame-by-frame knee angles (compare to descent)
- Ascent velocity
- Torso stability during rise
- Knee tracking consistency

### 6.2 Key Checkpoints

```typescript
interface CycleCheckpoints {
  // Start of cycle
  cycleStart: {
    frameIndex: number;
    kneeAngle: number;
    hipPosition: Point3D;
  };
  
  // Deepest point
  bottomPosition: {
    frameIndex: number;
    leftKneeAngle: number;
    rightKneeAngle: number;
    hipDepth: number;
    torsoAngle: number;
    kneeForwardOffset: number;
  };
  
  // End of cycle
  cycleEnd: {
    frameIndex: number;
    kneeAngle: number;
    hipPosition: Point3D;
  };
  
  // Mid-descent (50% down)
  midDescent: {
    frameIndex: number;
    kneeAngle: number;
  };
  
  // Mid-ascent (50% up)
  midAscent: {
    frameIndex: number;
    kneeAngle: number;
  };
}
```

### 6.3 Trajectory Tracking

Store position data for movement path analysis:

```typescript
interface TrajectoryData {
  // Knee paths for symmetry analysis
  leftKneePath: Array<{
    frame: number;
    phase: SquatPhase;
    position: Point3D;
    angle: number;
  }>;
  
  rightKneePath: Array<{
    frame: number;
    phase: SquatPhase;
    position: Point3D;
    angle: number;
  }>;
  
  // Hip path for vertical movement analysis
  hipPath: Array<{
    frame: number;
    phase: SquatPhase;
    position: Point3D;
  }>;
  
  // Torso angle over time
  torsoAngleTimeSeries: Array<{
    frame: number;
    phase: SquatPhase;
    angle: number;
  }>;
}
```

---

## 7. Cycle Quality Evaluation Criteria

### 7.1 Depth Achievement Score (0-100)

**Purpose**: Evaluate if adequate squat depth was reached

```typescript
function evaluateDepthAchievement(bottomKneeAngle: number): number {
  const config = {
    optimalMin: 90,    // Parallel or below
    optimalMax: 100,   // Ideal range
    acceptableMin: 85, // Slightly below parallel (ATG)
    acceptableMax: 110, // Above parallel but acceptable
    minimumDepth: 120  // Below this = not counted
  };
  
  // Optimal depth (90-100 degrees)
  if (bottomKneeAngle >= config.optimalMin && bottomKneeAngle <= config.optimalMax) {
    return 100;
  }
  
  // Slightly below optimal (ATG: 85-90)
  if (bottomKneeAngle >= config.acceptableMin && bottomKneeAngle < config.optimalMin) {
    return 95 - (config.optimalMin - bottomKneeAngle) * 2;
  }
  
  // Above optimal (100-110)
  if (bottomKneeAngle > config.optimalMax && bottomKneeAngle <= config.acceptableMax) {
    return 100 - (bottomKneeAngle - config.optimalMax) * 5;
  }
  
  // Insufficient depth (110-120)
  if (bottomKneeAngle > config.acceptableMax && bottomKneeAngle <= config.minimumDepth) {
    return 50 - (bottomKneeAngle - config.acceptableMax) * 5;
  }
  
  // Too shallow (>120) - not a valid rep
  return 0;
}
```

### 7.2 Depth Symmetry Score (0-100)

**Purpose**: Evaluate left/right balance at bottom position

```typescript
function evaluateDepthSymmetry(leftAngle: number, rightAngle: number): number {
  const difference = Math.abs(leftAngle - rightAngle);
  
  // Perfect symmetry threshold
  if (difference <= 3) return 100;
  
  // Acceptable asymmetry
  if (difference <= 5) return 95;
  if (difference <= 8) return 85;
  if (difference <= 12) return 70;
  if (difference <= 15) return 55;
  
  // Significant asymmetry
  return Math.max(0, 40 - (difference - 15) * 3);
}
```

### 7.3 Movement Control Score (0-100)

**Purpose**: Evaluate controlled descent and ascent (no dropping/bouncing)

```typescript
function evaluateMovementControl(cycleData: CycleData): number {
  let score = 100;
  
  // Calculate angular velocities
  const velocities = calculateAngularVelocities(cycleData.frames);
  
  // Check for sudden drops (high descent velocity)
  const descentVelocities = velocities.filter(v => v.phase === 'DESCENDING');
  const maxDescentVelocity = Math.max(...descentVelocities.map(v => Math.abs(v.velocity)));
  
  if (maxDescentVelocity > 8) score -= 30;       // Dropping fast
  else if (maxDescentVelocity > 5) score -= 15;  // Somewhat fast
  else if (maxDescentVelocity > 3) score -= 5;   // Slightly fast
  
  // Check for bouncing at bottom (quick direction change)
  if (cycleData.phaseDurations.bottom < 100) {   // Less than 100ms at bottom
    score -= 20;
  }
  
  // Check for controlled ascent
  const ascentVelocities = velocities.filter(v => v.phase === 'ASCENDING');
  const velocityVariance = calculateVariance(ascentVelocities.map(v => v.velocity));
  
  if (velocityVariance > 4) score -= 15;         // Jerky ascent
  else if (velocityVariance > 2) score -= 5;     // Somewhat jerky
  
  return Math.max(0, score);
}
```

### 7.4 Trajectory Consistency Score (0-100)

**Purpose**: Evaluate if descent and ascent paths match

```typescript
function evaluateTrajectoryConsistency(cycleData: CycleData): number {
  const { leftKneePath, rightKneePath } = cycleData.trajectories;
  
  // Separate descent and ascent paths
  const descentPath = leftKneePath.filter(p => p.phase === 'DESCENDING');
  const ascentPath = leftKneePath.filter(p => p.phase === 'ASCENDING');
  
  // Normalize paths to same number of points
  const normalizedDescent = normalizePath(descentPath, 10);
  const normalizedAscent = normalizePath(ascentPath.reverse(), 10);
  
  // Calculate path deviation
  let totalDeviation = 0;
  for (let i = 0; i < normalizedDescent.length; i++) {
    const dx = normalizedDescent[i].x - normalizedAscent[i].x;
    const dy = normalizedDescent[i].y - normalizedAscent[i].y;
    totalDeviation += Math.sqrt(dx*dx + dy*dy);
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
```

### 7.5 Knee Tracking Score (0-100)

**Purpose**: Evaluate knee alignment throughout movement

```typescript
function evaluateKneeTracking(cycleData: CycleData): number {
  let score = 100;
  const issues: string[] = [];
  
  // Check knee forward drift throughout cycle
  const forwardOffsets = cycleData.frames.map(f => 
    Math.max(f.leftKneeForwardOffset, f.rightKneeForwardOffset)
  );
  const maxForwardOffset = Math.max(...forwardOffsets);
  
  if (maxForwardOffset > 0.08) {
    score -= 25;
    issues.push('excessive_forward');
  } else if (maxForwardOffset > 0.05) {
    score -= 10;
  }
  
  // Check for knee cave (would need frontal view - simplified version)
  // This is a placeholder for future frontal analysis
  
  // Check knee tracking consistency (should follow same path)
  const leftKneeXVariance = calculateVariance(
    cycleData.trajectories.leftKneePath.map(p => p.position.x)
  );
  const rightKneeXVariance = calculateVariance(
    cycleData.trajectories.rightKneePath.map(p => p.position.x)
  );
  
  const avgVariance = (leftKneeXVariance + rightKneeXVariance) / 2;
  if (avgVariance > 0.002) score -= 15;
  else if (avgVariance > 0.001) score -= 5;
  
  return Math.max(0, score);
}
```

### 7.6 Torso Stability Score (0-100)

**Purpose**: Evaluate upper body control throughout movement

```typescript
function evaluateTorsoStability(cycleData: CycleData): number {
  let score = 100;
  
  const torsoAngles = cycleData.frames.map(f => f.torsoAngle);
  
  // Check max deviation from vertical
  const maxTorsoAngle = Math.max(...torsoAngles);
  
  if (maxTorsoAngle > 35) score -= 30;       // Excessive lean
  else if (maxTorsoAngle > 25) score -= 15;  // Significant lean
  else if (maxTorsoAngle > 20) score -= 5;   // Slight lean
  
  // Check for torso angle variation (stability)
  const torsoVariance = calculateVariance(torsoAngles);
  
  if (torsoVariance > 25) score -= 20;       // Very unstable
  else if (torsoVariance > 15) score -= 10;  // Somewhat unstable
  else if (torsoVariance > 8) score -= 5;    // Slightly unstable
  
  return Math.max(0, score);
}
```

### 7.7 Tempo Consistency Score (0-100)

**Purpose**: Evaluate movement timing and control

```typescript
function evaluateTempoConsistency(cycleData: CycleData): number {
  let score = 100;
  
  const { descent, bottom, ascent } = cycleData.phaseDurations;
  const totalTime = descent + bottom + ascent;
  
  // Ideal ratios: 2:1:2 (descent:bottom:ascent)
  const idealDescentRatio = 0.4;
  const idealBottomRatio = 0.2;
  const idealAscentRatio = 0.4;
  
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
  if (totalTime < 1000) score -= 20;         // Less than 1 second
  else if (totalTime < 1500) score -= 10;    // Less than 1.5 seconds
  
  return Math.max(0, score);
}
```

### 7.8 Overall Score Calculation

```typescript
function calculateOverallScore(scores: CategoryScores): number {
  const weights = {
    depthAchievement: 0.25,      // Most important: did they go deep enough?
    depthSymmetry: 0.10,         // Balance between sides
    movementControl: 0.20,       // Control/safety
    trajectoryConsistency: 0.10, // Movement quality
    kneeTracking: 0.15,          // Injury prevention
    torsoStability: 0.15,        // Core engagement
    tempoConsistency: 0.05       // Minor factor
  };
  
  let weightedSum = 0;
  let totalWeight = 0;
  
  for (const [category, weight] of Object.entries(weights)) {
    weightedSum += scores[category as keyof CategoryScores] * weight;
    totalWeight += weight;
  }
  
  return Math.round(weightedSum / totalWeight);
}

function determineGrade(score: number): QualityGrade {
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'fair';
  return 'needs_work';
}
```

---

## 8. Feedback Generation System

### 8.1 Feedback Principles

1. **One primary message per rep**: Focus on the single most impactful improvement
2. **Actionable language**: Tell user what to DO, not just what's wrong
3. **Positive reinforcement**: Acknowledge good aspects
4. **Progressive difficulty**: Adjust expectations based on skill level

### 8.2 Issue Priority Matrix

| Issue Code | Severity | Priority | Safety Impact |
|------------|----------|----------|---------------|
| KNEE_CAVE_INWARD | error | 1 | HIGH |
| KNEE_FORWARD_DRIFT | error | 2 | HIGH |
| UNCONTROLLED_DESCENT | error | 3 | MEDIUM |
| TORSO_EXCESSIVE_LEAN | warning | 4 | MEDIUM |
| INSUFFICIENT_DEPTH | warning | 5 | LOW |
| KNEE_ASYMMETRY | warning | 6 | MEDIUM |
| ASYMMETRIC_TRAJECTORY | warning | 7 | LOW |
| RUSHED_BOTTOM | warning | 8 | LOW |

### 8.3 Feedback Message Templates

```typescript
const feedbackTemplates: Record<IssueCode, FeedbackTemplate> = {
  INSUFFICIENT_DEPTH: {
    primary: "Try to sink your hips lower - aim for thighs parallel to ground",
    detail: "You reached {value} degrees, target is below {threshold} degrees",
    encouragement: "You're getting closer! A bit deeper each rep."
  },
  
  EXCESSIVE_DEPTH: {
    primary: "Great depth! No need to go quite so low",
    detail: "Going too deep can stress your lower back",
    encouragement: "Your flexibility is excellent, just control the bottom position"
  },
  
  KNEE_FORWARD_DRIFT: {
    primary: "Keep your knees stacked over your ankles",
    detail: "Shift your weight back into your heels",
    encouragement: "Focus on sitting back into the squat"
  },
  
  KNEE_ASYMMETRY: {
    primary: "Try to keep both knees bending equally",
    detail: "Your {side} knee bent {difference} degrees more than your {otherSide}",
    encouragement: "Focus on pushing evenly through both legs"
  },
  
  TORSO_EXCESSIVE_LEAN: {
    primary: "Keep your chest up and back more vertical",
    detail: "Your torso leaned forward {value} degrees",
    encouragement: "Engage your core and look forward, not down"
  },
  
  TORSO_INSTABILITY: {
    primary: "Stabilize your upper body throughout the movement",
    detail: "Your torso angle varied significantly during the rep",
    encouragement: "Brace your core before you descend"
  },
  
  UNCONTROLLED_DESCENT: {
    primary: "Lower yourself more slowly with control",
    detail: "Take 2-3 seconds to descend",
    encouragement: "Slow and controlled builds more strength"
  },
  
  UNCONTROLLED_ASCENT: {
    primary: "Push up with steady power, avoid jerking",
    detail: "Maintain consistent speed while standing up",
    encouragement: "Drive through your heels smoothly"
  },
  
  ASYMMETRIC_TRAJECTORY: {
    primary: "Try to follow the same path up as you went down",
    detail: "Your ascent path differed from your descent",
    encouragement: "This improves with practice and body awareness"
  },
  
  RUSHED_BOTTOM: {
    primary: "Pause briefly at the bottom of your squat",
    detail: "Hold the bottom position for a moment",
    encouragement: "This eliminates bounce and builds strength"
  },
  
  INCOMPLETE_LOCKOUT: {
    primary: "Stand fully tall at the top of each rep",
    detail: "Extend your hips and knees completely",
    encouragement: "Reset your position between reps"
  }
};
```

### 8.4 Positive Feedback Messages

```typescript
const positiveMessages: Record<string, string[]> = {
  excellent_depth: [
    "Excellent depth achieved!",
    "Perfect squat depth!",
    "Great job getting below parallel!"
  ],
  
  good_control: [
    "Nice controlled movement!",
    "Good tempo throughout!",
    "Smooth and controlled - well done!"
  ],
  
  stable_torso: [
    "Great core stability!",
    "Excellent upright posture!",
    "Strong torso position!"
  ],
  
  good_symmetry: [
    "Even weight distribution - perfect!",
    "Great balance between both legs!",
    "Symmetric movement pattern!"
  ],
  
  perfect_rep: [
    "Textbook squat! Keep it up!",
    "Perfect form on that rep!",
    "That's how it's done!"
  ]
};
```

### 8.5 Feedback Generation Algorithm

```typescript
function generateFeedback(evaluation: CycleEvaluationResult): CycleFeedback {
  const { scores, issues, overallScore, overallGrade } = evaluation;
  
  // Sort issues by priority
  const sortedIssues = issues.sort((a, b) => 
    getIssuePriority(a.code) - getIssuePriority(b.code)
  );
  
  // Get primary issue (if any)
  const primaryIssue = sortedIssues.find(i => i.severity === 'error') || sortedIssues[0];
  
  // Generate primary feedback
  let primaryFeedback: FeedbackMessage;
  
  if (overallGrade === 'excellent') {
    // No major issues - give positive feedback
    primaryFeedback = {
      type: 'encouragement',
      priority: 'medium',
      message: selectRandom(positiveMessages.perfect_rep)
    };
  } else if (primaryIssue) {
    const template = feedbackTemplates[primaryIssue.code];
    primaryFeedback = {
      type: 'correction',
      priority: primaryIssue.severity === 'error' ? 'high' : 'medium',
      message: interpolateTemplate(template.primary, primaryIssue),
      detail: interpolateTemplate(template.detail, primaryIssue)
    };
  } else {
    // Good rep, minor improvements possible
    primaryFeedback = {
      type: 'encouragement',
      priority: 'low',
      message: "Good rep! Keep practicing for consistency."
    };
  }
  
  // Generate secondary feedback (other issues)
  const secondaryFeedback = sortedIssues
    .filter(i => i !== primaryIssue)
    .slice(0, 2)  // Max 2 secondary messages
    .map(issue => ({
      type: 'instruction' as const,
      priority: 'low' as const,
      message: feedbackTemplates[issue.code].primary
    }));
  
  // Add positive reinforcement for high-scoring categories
  const positives: string[] = [];
  if (scores.depthAchievement >= 90) positives.push(selectRandom(positiveMessages.excellent_depth));
  if (scores.movementControl >= 90) positives.push(selectRandom(positiveMessages.good_control));
  if (scores.torsoStability >= 90) positives.push(selectRandom(positiveMessages.stable_torso));
  
  return {
    primaryFeedback,
    secondaryFeedback,
    positives: positives.slice(0, 2)  // Max 2 positives
  };
}
```

---

## 9. TypeScript Interfaces

Complete type definitions for implementation:

```typescript
// =============================================================================
// Core Types
// =============================================================================

export interface Point3D {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type SquatPhase = 'STANDING' | 'DESCENDING' | 'BOTTOM' | 'ASCENDING';

export type QualityGrade = 'excellent' | 'good' | 'fair' | 'needs_work';

// =============================================================================
// Frame-Level Data
// =============================================================================

export interface FrameMetrics {
  timestamp: number;
  frameIndex: number;
  
  // Angles (degrees)
  leftKneeAngle: number;
  rightKneeAngle: number;
  leftHipAngle: number;
  rightHipAngle: number;
  torsoAngle: number;
  
  // Positional (normalized 0-1)
  leftKneeForwardOffset: number;
  rightKneeForwardOffset: number;
  hipDepth: number;
  
  // Positions
  leftKneePosition: Point3D;
  rightKneePosition: Point3D;
  hipMidpoint: Point3D;
  shoulderMidpoint: Point3D;
  
  // Confidence
  averageVisibility: number;
  
  // State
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
  cycleId: string;
  cycleNumber: number;
  
  startTime: number;
  endTime: number;
  duration: number;
  
  phaseDurations: PhaseDurations;
  
  frames: FrameMetrics[];
  totalFrames: number;
  
  bottomPosition: BottomPosition;
  transitions: PhaseTransitions;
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
  overallScore: number;
  overallGrade: QualityGrade;
  isValidRep: boolean;
  
  scores: CategoryScores;
  issues: CycleIssue[];
  positives: string[];
  
  primaryFeedback: FeedbackMessage;
  secondaryFeedback: FeedbackMessage[];
  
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
  // Phase transition thresholds
  standingMinAngle: number;
  descendingEntryAngle: number;
  bottomEntryAngle: number;
  bottomExitAngle: number;
  ascendingExitAngle: number;
  
  // Minimum requirements
  minFramesInBottom: number;
  minCycleFrames: number;
  
  // Velocity thresholds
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
```

---

## 10. Algorithm Pseudocode

### 10.1 Main Processing Loop

```typescript
class SquatCycleAnalyzer {
  private collector: CycleCollector;
  private evaluator: CycleEvaluator;
  private feedbackGenerator: FeedbackGenerator;
  
  processFrame(keypoints: Point3D[]): SquatAnalysisResult {
    // 1. Extract metrics from landmarks
    const frameMetrics = this.extractFrameMetrics(keypoints);
    
    // 2. Detect phase and update collector
    const phaseResult = this.collector.processFrame(frameMetrics);
    
    // 3. If cycle completed, evaluate it
    let latestEvaluation = null;
    if (phaseResult.cycleCompleted) {
      const cycleData = phaseResult.completedCycle;
      latestEvaluation = this.evaluator.evaluate(cycleData);
      
      // Generate feedback only after cycle completes
      const feedback = this.feedbackGenerator.generate(latestEvaluation);
      latestEvaluation.primaryFeedback = feedback.primaryFeedback;
      latestEvaluation.secondaryFeedback = feedback.secondaryFeedback;
    }
    
    // 4. Return analysis result
    return {
      currentPhase: this.collector.currentPhase,
      currentKneeAngle: frameMetrics.avgKneeAngle,
      isInCycle: this.collector.isCollecting,
      totalReps: this.collector.totalRepCount,
      validReps: this.collector.validRepCount,
      latestEvaluation,
      sessionStats: this.calculateSessionStats()
    };
  }
}
```

### 10.2 Phase Detection State Machine

```typescript
class PhaseDetector {
  private phase: SquatPhase = 'STANDING';
  private previousAngle: number = 180;
  private framesInCurrentPhase: number = 0;
  
  detectPhase(kneeAngle: number, config: PhaseConfig): PhaseTransitionResult {
    const previousPhase = this.phase;
    let transitioned = false;
    
    // Calculate angular velocity
    const velocity = kneeAngle - this.previousAngle;
    this.previousAngle = kneeAngle;
    this.framesInCurrentPhase++;
    
    switch (this.phase) {
      case 'STANDING':
        // Transition to DESCENDING when angle decreases below threshold
        if (kneeAngle < config.descendingEntryAngle && velocity < 0) {
          this.phase = 'DESCENDING';
          transitioned = true;
        }
        break;
        
      case 'DESCENDING':
        // Transition to BOTTOM when depth reached and velocity slows
        if (kneeAngle <= config.bottomEntryAngle && 
            Math.abs(velocity) < config.bottomVelocityThreshold) {
          this.phase = 'BOTTOM';
          transitioned = true;
        }
        // Abort if went back up without reaching depth
        else if (kneeAngle > config.standingMinAngle) {
          this.phase = 'STANDING';
          transitioned = true;
        }
        break;
        
      case 'BOTTOM':
        // Transition to ASCENDING when angle increases
        if (kneeAngle > config.bottomExitAngle && velocity > config.ascentVelocityThreshold) {
          this.phase = 'ASCENDING';
          transitioned = true;
        }
        break;
        
      case 'ASCENDING':
        // Transition to STANDING when fully upright
        if (kneeAngle >= config.ascendingExitAngle) {
          this.phase = 'STANDING';
          transitioned = true;
        }
        // Handle going back down
        else if (velocity < -config.descentVelocityThreshold && kneeAngle < config.bottomEntryAngle) {
          this.phase = 'DESCENDING';
          transitioned = true;
        }
        break;
    }
    
    if (transitioned) {
      this.framesInCurrentPhase = 0;
    }
    
    return {
      currentPhase: this.phase,
      previousPhase,
      transitioned,
      framesInPhase: this.framesInCurrentPhase
    };
  }
}
```

### 10.3 Cycle Collection Logic

```typescript
class CycleCollector {
  private frameBuffer: FrameMetrics[] = [];
  private phaseDetector: PhaseDetector;
  private cycleStarted: boolean = false;
  private cycleData: Partial<CycleData> = {};
  
  processFrame(metrics: FrameMetrics): CollectorResult {
    const phaseResult = this.phaseDetector.detectPhase(
      metrics.avgKneeAngle, 
      this.config
    );
    
    metrics.currentPhase = phaseResult.currentPhase;
    
    // Start collecting when transitioning STANDING -> DESCENDING
    if (!this.cycleStarted && 
        phaseResult.previousPhase === 'STANDING' && 
        phaseResult.currentPhase === 'DESCENDING') {
      this.startCycle(metrics);
    }
    
    // Collect frame if in active cycle
    if (this.cycleStarted) {
      this.frameBuffer.push(metrics);
      this.updateCheckpoints(metrics, phaseResult);
      
      // Complete cycle when transitioning ASCENDING -> STANDING
      if (phaseResult.previousPhase === 'ASCENDING' && 
          phaseResult.currentPhase === 'STANDING') {
        return this.completeCycle();
      }
    }
    
    return {
      cycleCompleted: false,
      currentPhase: phaseResult.currentPhase,
      isCollecting: this.cycleStarted
    };
  }
  
  private startCycle(metrics: FrameMetrics): void {
    this.cycleStarted = true;
    this.frameBuffer = [metrics];
    this.cycleData = {
      cycleId: generateUUID(),
      cycleNumber: this.completedCycles.length + 1,
      startTime: metrics.timestamp,
      transitions: {
        standingToDescending: 0
      }
    };
  }
  
  private completeCycle(): CollectorResult {
    const lastFrame = this.frameBuffer[this.frameBuffer.length - 1];
    
    // Build complete cycle data
    const completedCycle: CycleData = {
      ...this.cycleData as CycleData,
      endTime: lastFrame.timestamp,
      duration: lastFrame.timestamp - this.cycleData.startTime!,
      frames: [...this.frameBuffer],
      totalFrames: this.frameBuffer.length,
      phaseDurations: this.calculatePhaseDurations(),
      trajectories: this.buildTrajectories()
    };
    
    // Validate cycle
    const isValid = this.validateCycle(completedCycle);
    
    // Reset state
    this.cycleStarted = false;
    this.frameBuffer = [];
    this.cycleData = {};
    
    if (isValid) {
      this.completedCycles.push(completedCycle);
      this.totalRepCount++;
    }
    
    return {
      cycleCompleted: true,
      completedCycle,
      isValid,
      currentPhase: 'STANDING',
      isCollecting: false
    };
  }
}
```

### 10.4 Cycle Evaluation Pipeline

```typescript
class CycleEvaluator {
  evaluate(cycle: CycleData): CycleEvaluationResult {
    // 1. Calculate individual category scores
    const scores: CategoryScores = {
      depthAchievement: this.evaluateDepthAchievement(cycle),
      depthSymmetry: this.evaluateDepthSymmetry(cycle),
      movementControl: this.evaluateMovementControl(cycle),
      trajectoryConsistency: this.evaluateTrajectoryConsistency(cycle),
      kneeTracking: this.evaluateKneeTracking(cycle),
      torsoStability: this.evaluateTorsoStability(cycle),
      tempoConsistency: this.evaluateTempoConsistency(cycle)
    };
    
    // 2. Detect specific issues
    const issues = this.detectIssues(cycle, scores);
    
    // 3. Calculate overall score
    const overallScore = this.calculateOverallScore(scores);
    const overallGrade = this.determineGrade(overallScore);
    
    // 4. Determine if valid rep
    const isValidRep = this.isValidRep(cycle, scores);
    
    // 5. Identify positive aspects
    const positives = this.identifyPositives(scores);
    
    // 6. Extract summary metrics
    const metrics = this.extractMetricsSummary(cycle);
    
    return {
      overallScore,
      overallGrade,
      isValidRep,
      scores,
      issues,
      positives,
      primaryFeedback: null!, // Set by FeedbackGenerator
      secondaryFeedback: [],
      metrics
    };
  }
  
  private detectIssues(cycle: CycleData, scores: CategoryScores): CycleIssue[] {
    const issues: CycleIssue[] = [];
    
    // Depth issues
    if (scores.depthAchievement < 50) {
      issues.push({
        code: 'INSUFFICIENT_DEPTH',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Did not reach adequate squat depth',
        value: cycle.bottomPosition.leftKneeAngle,
        threshold: 110
      });
    }
    
    // Knee tracking issues
    if (cycle.bottomPosition.leftKneeForwardOffset > 0.05 ||
        cycle.bottomPosition.rightKneeForwardOffset > 0.05) {
      issues.push({
        code: 'KNEE_FORWARD_DRIFT',
        severity: 'error',
        phase: 'BOTTOM',
        description: 'Knees drifted too far forward over toes',
        value: Math.max(
          cycle.bottomPosition.leftKneeForwardOffset,
          cycle.bottomPosition.rightKneeForwardOffset
        ),
        threshold: 0.05
      });
    }
    
    // Torso stability issues
    if (cycle.bottomPosition.torsoAngle > 25) {
      issues.push({
        code: 'TORSO_EXCESSIVE_LEAN',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Excessive forward lean of torso',
        value: cycle.bottomPosition.torsoAngle,
        threshold: 20
      });
    }
    
    // Movement control issues
    if (scores.movementControl < 60) {
      issues.push({
        code: 'UNCONTROLLED_DESCENT',
        severity: 'error',
        phase: 'DESCENDING',
        description: 'Descent was too fast or uncontrolled'
      });
    }
    
    // Bottom pause issues
    if (cycle.phaseDurations.bottom < 100) {
      issues.push({
        code: 'RUSHED_BOTTOM',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Did not pause at bottom position',
        value: cycle.phaseDurations.bottom,
        threshold: 100
      });
    }
    
    // Symmetry issues
    const angleDiff = Math.abs(
      cycle.bottomPosition.leftKneeAngle - 
      cycle.bottomPosition.rightKneeAngle
    );
    if (angleDiff > 10) {
      issues.push({
        code: 'KNEE_ASYMMETRY',
        severity: 'warning',
        phase: 'BOTTOM',
        description: 'Significant difference between left and right knee angles',
        value: angleDiff,
        threshold: 10
      });
    }
    
    return issues;
  }
}
```

---

## 11. Configuration and Thresholds

### 11.1 Default Configuration

```typescript
export const DEFAULT_CYCLE_CONFIG: CycleCollectorConfig = {
  // Phase transition angles (degrees)
  standingMinAngle: 160,
  descendingEntryAngle: 145,
  bottomEntryAngle: 115,
  bottomExitAngle: 115,
  ascendingExitAngle: 155,
  
  // Frame requirements
  minFramesInBottom: 3,
  minCycleFrames: 15,
  
  // Velocity thresholds (degrees per frame)
  descentVelocityThreshold: 0.5,
  ascentVelocityThreshold: 0.5
};

export const DEFAULT_EVALUATION_CONFIG = {
  // Depth scoring
  depth: {
    optimal: { min: 90, max: 100 },
    acceptable: { min: 85, max: 110 },
    minimum: 120
  },
  
  // Symmetry tolerance (degrees)
  symmetry: {
    excellent: 3,
    good: 5,
    acceptable: 10,
    warning: 15
  },
  
  // Knee forward offset (normalized)
  kneeForward: {
    acceptable: 0.03,
    warning: 0.05,
    error: 0.08
  },
  
  // Torso angle (degrees from vertical)
  torso: {
    excellent: 10,
    good: 15,
    acceptable: 20,
    warning: 25,
    error: 35
  },
  
  // Timing (milliseconds)
  timing: {
    minCycleDuration: 1000,
    minBottomPause: 100,
    idealBottomPause: 300
  },
  
  // Score weights
  weights: {
    depthAchievement: 0.25,
    depthSymmetry: 0.10,
    movementControl: 0.20,
    trajectoryConsistency: 0.10,
    kneeTracking: 0.15,
    torsoStability: 0.15,
    tempoConsistency: 0.05
  }
};
```

### 11.2 Adjustable Parameters

Users may want to customize thresholds for:
- **Beginners**: More lenient depth requirements, focus on safety
- **Advanced**: Stricter requirements, focus on optimization
- **Mobility limitations**: Adjusted acceptable ranges

```typescript
export const BEGINNER_PRESET: Partial<EvaluationConfig> = {
  depth: {
    optimal: { min: 95, max: 110 },
    acceptable: { min: 90, max: 120 },
    minimum: 130
  },
  torso: {
    acceptable: 25,
    warning: 30,
    error: 40
  }
};

export const ADVANCED_PRESET: Partial<EvaluationConfig> = {
  depth: {
    optimal: { min: 85, max: 95 },
    acceptable: { min: 80, max: 100 },
    minimum: 110
  },
  torso: {
    acceptable: 15,
    warning: 20,
    error: 30
  }
};
```

---

## 12. Migration Strategy

### 12.1 Backward Compatibility

The new cycle-based system should coexist with frame-level data for:
- Real-time skeleton overlay rendering
- Current phase indicator display
- Basic angle display

### 12.2 Implementation Phases

**Phase 1: Core Infrastructure**
1. Implement `FrameMetrics` extraction
2. Implement `PhaseDetector` state machine
3. Implement `CycleCollector` buffer management
4. Unit tests for phase transitions

**Phase 2: Evaluation Engine**
1. Implement individual score calculators
2. Implement issue detection
3. Implement overall scoring
4. Unit tests with mock cycle data

**Phase 3: Feedback System**
1. Implement feedback templates
2. Implement `FeedbackGenerator`
3. Implement positive reinforcement logic

**Phase 4: UI Integration**
1. Update `usePoseTracker` hook to use new analyzer
2. Update UI to show per-rep feedback
3. Add session statistics display
4. Update feedback panel to show cycle results

### 12.3 File Structure

```
src/lib/analysis/
  squat/
    index.ts                    # Public API exports
    types.ts                    # Type definitions
    config.ts                   # Configuration constants
    frameMetricsExtractor.ts    # Extract metrics from landmarks
    phaseDetector.ts            # State machine for phases
    cycleCollector.ts           # Collect and buffer cycle data
    cycleEvaluator.ts           # Evaluate complete cycles
    feedbackGenerator.ts        # Generate feedback messages
    scorers/
      depthScorer.ts
      symmetryScorer.ts
      controlScorer.ts
      trajectoryScorer.ts
      kneeTrackingScorer.ts
      torsoStabilityScorer.ts
      tempoScorer.ts
```

### 12.4 API Changes

**Before (frame-based):**
```typescript
// Called every frame, returns immediate feedback
const analysis = analyzeSquat(keypoints);
// analysis.feedback contains frame-level messages (noisy)
```

**After (cycle-based):**
```typescript
// Called every frame, collects data
const result = squatAnalyzer.processFrame(keypoints);

// Real-time data (for display only)
result.currentPhase;      // Current phase indicator
result.currentKneeAngle;  // Live angle display
result.isInCycle;         // Whether collecting

// Feedback only available after cycle completes
if (result.latestEvaluation) {
  // Show per-rep feedback
  result.latestEvaluation.primaryFeedback.message;
}
```

---

## Appendix A: Feedback Examples

### Example 1: Good Rep

**Cycle Data:**
- Min knee angle: 95 degrees
- Torso angle: 12 degrees
- Duration: 2.1 seconds
- Bottom pause: 250ms

**Evaluation:**
- Overall Score: 92
- Grade: Excellent

**Feedback:**
- Primary: "Textbook squat! Keep it up!"
- Positives: ["Excellent depth achieved!", "Great core stability!"]

### Example 2: Insufficient Depth

**Cycle Data:**
- Min knee angle: 125 degrees
- Torso angle: 18 degrees

**Evaluation:**
- Overall Score: 58
- Grade: Needs Work
- Issues: [INSUFFICIENT_DEPTH]

**Feedback:**
- Primary: "Try to sink your hips lower - aim for thighs parallel to ground"
- Detail: "You reached 125 degrees, target is below 110 degrees"

### Example 3: Knee Forward + Fast Descent

**Cycle Data:**
- Min knee angle: 98 degrees
- Knee forward offset: 0.07
- Descent time: 0.4 seconds

**Evaluation:**
- Overall Score: 65
- Grade: Fair
- Issues: [KNEE_FORWARD_DRIFT, UNCONTROLLED_DESCENT]

**Feedback:**
- Primary: "Keep your knees stacked over your ankles" (priority issue)
- Secondary: "Lower yourself more slowly with control"
- Detail: "Shift your weight back into your heels"

---

## Appendix B: Glossary

| Term | Definition |
|------|------------|
| **Cycle** | One complete squat repetition from standing to standing |
| **Phase** | A distinct portion of the squat (standing, descending, bottom, ascending) |
| **Frame Metrics** | Measurements extracted from a single video frame |
| **Trajectory** | The path traveled by a body part throughout the cycle |
| **Angular Velocity** | Rate of change of joint angle (degrees per frame) |
| **Normalized Coordinates** | Position values scaled to 0-1 range |

---

*Document Version: 1.0.0*  
*Last Updated: 2025-01-18*
