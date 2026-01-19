import { useEffect, useRef, useState, useCallback } from 'react';
import { PoseResult, Point3D } from '@/types/pose';
import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { SquatCycleAnalyzer } from '@/lib/analysis/squat/squatCycleAnalyzer';
import type { SquatAnalysisResult } from '@/lib/analysis/squat/types';

export function usePoseTracker(videoRef: React.RefObject<HTMLVideoElement | null>) {
  const [poseResult, setPoseResult] = useState<PoseResult | null>(null);
  const [analysisResult, setAnalysisResult] = useState<SquatAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const analyzerRef = useRef<SquatCycleAnalyzer | null>(null);
  const requestRef = useRef<number | null>(null);
  const frameCountRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);

  // Initialize MediaPipe PoseLandmarker (async)
  useEffect(() => {
    let mounted = true;

    async function initializePoseLandmarker() {
      try {
        setIsLoading(true);
        setError(null);

        // Load the vision tasks WASM files
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );

        // Create PoseLandmarker with options
        const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        if (mounted) {
          poseLandmarkerRef.current = poseLandmarker;
          analyzerRef.current = new SquatCycleAnalyzer();
          setIsLoading(false);
        } else {
          // Component unmounted during initialization
          poseLandmarker.close();
        }
      } catch (err) {
        console.error('Error initializing PoseLandmarker:', err);
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize PoseLandmarker');
          setIsLoading(false);
        }
      }
    }

    initializePoseLandmarker();

    return () => {
      mounted = false;
      // Cleanup: close the pose landmarker instance
      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close();
        poseLandmarkerRef.current = null;
      }
    };
  }, []);

  const detectPose = useCallback(() => {
    const video = videoRef.current;
    const poseLandmarker = poseLandmarkerRef.current;
    const analyzer = analyzerRef.current;

    if (!video || !poseLandmarker || !analyzer || isLoading || video.readyState < 2) {
      requestRef.current = requestAnimationFrame(detectPose);
      return;
    }

    frameCountRef.current++;

    // Throttle: process every 2nd frame to maintain performance
    if (frameCountRef.current % 2 === 0) {
      try {
        // Only process if video time has changed (new frame available)
        const currentTime = video.currentTime;
        if (currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = currentTime;

          // Detect pose landmarks for the current video frame
          const startTimeMs = performance.now();
          const result = poseLandmarker.detectForVideo(video, startTimeMs);

          if (result.landmarks && result.landmarks.length > 0) {
            // Convert MediaPipe landmarks to our Point3D format
            // PoseLandmarker returns landmarks with x, y, z, visibility properties
            const keypoints: Point3D[] = result.landmarks[0].map((landmark) => ({
              x: landmark.x,
              y: landmark.y,
              z: landmark.z,
              visibility: landmark.visibility ?? 1.0
            }));

            // Update pose result for overlay visualization
            setPoseResult({
              keypoints,
              score: 1.0 // MediaPipe doesn't provide a global score, default to 1.0 when landmarks are detected
            });

            // Process frame through cycle analyzer
            const analysis = analyzer.processFrame(keypoints);
            setAnalysisResult(analysis);
          } else {
            // No pose detected in this frame
            setPoseResult(null);
            setAnalysisResult(null);
          }
        }
      } catch (err) {
        console.error('Error detecting pose:', err);
        // Don't update state on detection errors to avoid flickering
      }
    }

    requestRef.current = requestAnimationFrame(detectPose);
  }, [videoRef, isLoading]);

  // Start the animation loop when the landmarker is ready
  useEffect(() => {
    if (!isLoading && poseLandmarkerRef.current && videoRef.current) {
      requestRef.current = requestAnimationFrame(detectPose);
    }

    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
    };
  }, [videoRef, detectPose, isLoading]);

  // Return pose result, analysis result, and loading/error states
  return {
    poseResult,
    analysisResult,
    isLoading,
    error
  };
}
