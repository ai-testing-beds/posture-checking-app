import { useState, useEffect, useRef, useCallback } from 'react';

interface UseWebcamOptions {
  width?: number;
  height?: number;
  facingMode?: 'user' | 'environment';
}

interface UseWebcamResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  error: Error | null;
  isLoading: boolean;
}

export function useWebcam({ 
  width = 640, 
  height = 480, 
  facingMode = 'user' 
}: UseWebcamOptions = {}): UseWebcamResult {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let currentStream: MediaStream | null = null;

    const startWebcam = async () => {
      try {
        setIsLoading(true);
        const constraints = {
          video: {
            width: { ideal: width },
            height: { ideal: height },
            facingMode
          },
          audio: false
        };

        currentStream = await navigator.mediaDevices.getUserMedia(constraints);
        
        if (videoRef.current) {
          videoRef.current.srcObject = currentStream;
          // Wait for metadata to load to ensure video dimensions are available
          await new Promise((resolve) => {
            if (videoRef.current) {
              videoRef.current.onloadedmetadata = resolve;
            }
          });
          await videoRef.current.play();
        }
        
        setStream(currentStream);
        setError(null);
      } catch (err) {
        console.error("Error accessing webcam:", err);
        setError(err instanceof Error ? err : new Error("Failed to access webcam"));
      } finally {
        setIsLoading(false);
      }
    };

    startWebcam();

    return () => {
      if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [width, height, facingMode]);

  return { videoRef, stream, error, isLoading };
}
