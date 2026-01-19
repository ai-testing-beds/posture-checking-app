// =============================================================================
// Public API exports for Cycle-Based Squat Analysis
// =============================================================================

// Main analyzer class (primary entry point)
export {
  SquatCycleAnalyzer,
  createSquatCycleAnalyzer,
  type SquatCycleAnalyzerConfig,
} from './squatCycleAnalyzer';

// Core types
export type {
  Point3D,
  SquatPhase,
  QualityGrade,
  FrameMetrics,
  CycleData,
  CycleEvaluationResult,
  SquatAnalysisResult,
  IssueCode,
  CycleIssue,
  CategoryScores,
  FeedbackMessage,
  CycleCollectorConfig,
  EvaluationConfig,
} from './types';

// Configuration
export {
  DEFAULT_CYCLE_CONFIG,
  DEFAULT_EVALUATION_CONFIG,
  BEGINNER_PRESET,
  ADVANCED_PRESET,
  getPresetConfig,
  mergeEvaluationConfig,
} from './config';

// Low-level utilities (for advanced usage)
export { extractFrameMetrics } from './frameMetricsExtractor';
export { CycleCollector } from './cycleCollector';
export { CycleEvaluator } from './cycleEvaluator';
export { FeedbackGenerator } from './feedbackGenerator';
