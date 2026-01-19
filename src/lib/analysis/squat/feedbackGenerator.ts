// =============================================================================
// Feedback Generator for Cycle-Based Squat Analysis
// Version: 1.0.0
// Based on: specs/CYCLE_BASED_SQUAT_EVALUATION.md Section 8
// =============================================================================

import type {
  CycleEvaluationResult,
  CycleIssue,
  FeedbackMessage,
  FeedbackTemplate,
  IssueCode,
  CategoryScores,
} from './types';

// =============================================================================
// Feedback Templates
// =============================================================================

const FEEDBACK_TEMPLATES: Record<IssueCode, FeedbackTemplate> = {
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

  KNEE_CAVE_INWARD: {
    primary: "Push your knees outward - track them over your toes",
    detail: "Knee valgus can lead to injury",
    encouragement: "Think 'knees out' throughout the movement"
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

// =============================================================================
// Positive Feedback Messages
// =============================================================================

const POSITIVE_MESSAGES: Record<string, string[]> = {
  excellent_depth: [
    "Excellent depth achieved!",
    "Perfect squat depth!",
    "Great job getting below parallel!"
  ],

  good_control: [
    "Nice controlled movement!",
    "Good tempo throughout!",
    "Smooth and controlled!"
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

// =============================================================================
// Issue Priority Configuration
// =============================================================================

const ISSUE_PRIORITY: Record<IssueCode, number> = {
  KNEE_CAVE_INWARD: 1,           // Highest priority - safety
  KNEE_FORWARD_DRIFT: 2,         // High priority - injury risk
  UNCONTROLLED_DESCENT: 3,       // Safety concern
  TORSO_EXCESSIVE_LEAN: 4,       // Form and safety
  INSUFFICIENT_DEPTH: 5,         // Effectiveness
  KNEE_ASYMMETRY: 6,             // Balance issue
  TORSO_INSTABILITY: 7,          // Form issue
  ASYMMETRIC_TRAJECTORY: 8,      // Quality issue
  RUSHED_BOTTOM: 9,              // Technique issue
  UNCONTROLLED_ASCENT: 10,       // Control issue
  EXCESSIVE_DEPTH: 11,           // Minor concern
  INCOMPLETE_LOCKOUT: 12         // Minor form issue
};

// =============================================================================
// FeedbackGenerator Class
// =============================================================================

export class FeedbackGenerator {
  /**
   * Generate comprehensive feedback from a cycle evaluation result
   */
  generate(evaluation: CycleEvaluationResult): {
    primaryFeedback: FeedbackMessage;
    secondaryFeedback: FeedbackMessage[];
    positives: string[];
  } {
    const { scores, issues, overallGrade } = evaluation;

    // Sort issues by priority (safety-critical first)
    const sortedIssues = this.sortIssuesByPriority(issues);

    // Generate primary feedback
    const primaryFeedback = this.generatePrimaryFeedback(overallGrade, sortedIssues);

    // Generate secondary feedback (max 2)
    const secondaryFeedback = this.generateSecondaryFeedback(sortedIssues, primaryFeedback);

    // Generate positive reinforcement
    const positives = this.generatePositiveFeedback(scores);

    return {
      primaryFeedback,
      secondaryFeedback,
      positives
    };
  }

  /**
   * Sort issues by priority level (1 = highest priority)
   */
  private sortIssuesByPriority(issues: CycleIssue[]): CycleIssue[] {
    return [...issues].sort((a, b) => {
      const priorityA = ISSUE_PRIORITY[a.code] ?? 999;
      const priorityB = ISSUE_PRIORITY[b.code] ?? 999;

      // First sort by priority number
      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }

      // Then by severity (error > warning)
      if (a.severity !== b.severity) {
        return a.severity === 'error' ? -1 : 1;
      }

      return 0;
    });
  }

  /**
   * Generate the primary feedback message
   */
  private generatePrimaryFeedback(
    grade: string,
    sortedIssues: CycleIssue[]
  ): FeedbackMessage {
    // Excellent rep - give positive feedback
    if (grade === 'excellent') {
      return {
        type: 'encouragement',
        priority: 'medium',
        message: this.selectRandom(POSITIVE_MESSAGES.perfect_rep)
      };
    }

    // Get highest priority issue
    const primaryIssue = sortedIssues.find(i => i.severity === 'error') || sortedIssues[0];

    if (primaryIssue) {
      const template = FEEDBACK_TEMPLATES[primaryIssue.code];
      return {
        type: 'correction',
        priority: primaryIssue.severity === 'error' ? 'high' : 'medium',
        message: this.interpolateTemplate(template.primary, primaryIssue),
        detail: this.interpolateTemplate(template.detail, primaryIssue)
      };
    }

    // No issues but not excellent - general encouragement
    return {
      type: 'encouragement',
      priority: 'low',
      message: "Good rep! Keep practicing for consistency."
    };
  }

  /**
   * Generate secondary feedback messages (max 2)
   */
  private generateSecondaryFeedback(
    sortedIssues: CycleIssue[],
    primaryFeedback: FeedbackMessage
  ): FeedbackMessage[] {
    // Find issues that weren't used in primary feedback
    const remainingIssues = sortedIssues.slice(1);

    // Take up to 2 secondary issues
    return remainingIssues.slice(0, 2).map(issue => {
      const template = FEEDBACK_TEMPLATES[issue.code];
      return {
        type: 'instruction',
        priority: 'low',
        message: this.interpolateTemplate(template.primary, issue)
      };
    });
  }

  /**
   * Generate positive reinforcement messages for high-scoring categories
   */
  private generatePositiveFeedback(scores: CategoryScores): string[] {
    const positives: string[] = [];

    // Add positive messages for excellent scores (>= 90)
    if (scores.depthAchievement >= 90) {
      positives.push(this.selectRandom(POSITIVE_MESSAGES.excellent_depth));
    }

    if (scores.movementControl >= 90) {
      positives.push(this.selectRandom(POSITIVE_MESSAGES.good_control));
    }

    if (scores.torsoStability >= 90) {
      positives.push(this.selectRandom(POSITIVE_MESSAGES.stable_torso));
    }

    if (scores.depthSymmetry >= 90) {
      positives.push(this.selectRandom(POSITIVE_MESSAGES.good_symmetry));
    }

    // Return max 2 positive messages
    return positives.slice(0, 2);
  }

  /**
   * Interpolate template string with issue data
   */
  private interpolateTemplate(template: string, issue: CycleIssue): string {
    let result = template;

    // Replace {value} if present
    if (issue.value !== undefined) {
      result = result.replace('{value}', Math.round(issue.value).toString());
    }

    // Replace {threshold} if present
    if (issue.threshold !== undefined) {
      result = result.replace('{threshold}', Math.round(issue.threshold).toString());
    }

    // For knee asymmetry, add side information
    if (issue.code === 'KNEE_ASYMMETRY' && issue.value !== undefined) {
      const difference = Math.round(issue.value);
      result = result.replace('{difference}', difference.toString());
      result = result.replace('{side}', 'left'); // Could be enhanced with actual side detection
      result = result.replace('{otherSide}', 'right');
    }

    return result;
  }

  /**
   * Select random message from array (for variety)
   */
  private selectRandom(messages: string[]): string {
    const index = Math.floor(Math.random() * messages.length);
    return messages[index];
  }
}

// =============================================================================
// Export Factory Function
// =============================================================================

/**
 * Create a new FeedbackGenerator instance
 */
export function createFeedbackGenerator(): FeedbackGenerator {
  return new FeedbackGenerator();
}

// =============================================================================
// Export Constants for Testing
// =============================================================================

export const __testing__ = {
  FEEDBACK_TEMPLATES,
  POSITIVE_MESSAGES,
  ISSUE_PRIORITY
};
