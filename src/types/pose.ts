export interface Point3D {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  score?: number;
}

export interface PoseResult {
  keypoints: Point3D[];
  score?: number;
}

export type ExerciseType = 'squat' | 'pushup' | 'lunge' | 'plank';

export interface AnalysisResult {
  isCorrect: boolean;
  feedback: string[];
  angles: Record<string, number>;
  count?: number;
}
