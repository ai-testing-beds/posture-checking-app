import { useEffect, useRef } from 'react';
import { Point3D, PoseResult } from '@/types/pose';

interface PoseOverlayProps {
  pose: PoseResult | null;
  width: number;
  height: number;
}

const CONNECTIONS = [
  [11, 12], // shoulders
  [11, 23], [12, 24], // torso
  [23, 24], // hips
  [23, 25], [24, 26], // thighs
  [25, 27], [26, 28], // calves
  [11, 13], [12, 14], // upper arms
  [13, 15], [14, 16]  // forearms
];

export function PoseOverlay({ pose, width, height }: PoseOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pose) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    
    ctx.strokeStyle = '#00FF00';
    ctx.lineWidth = 4;
    
    CONNECTIONS.forEach(([startIdx, endIdx]) => {
      const start = pose.keypoints[startIdx];
      const end = pose.keypoints[endIdx];
      
      if (start && end && (start.visibility || 0) > 0.5 && (end.visibility || 0) > 0.5) {
        ctx.beginPath();
        ctx.moveTo(start.x * width, start.y * height);
        ctx.lineTo(end.x * width, end.y * height);
        ctx.stroke();
      }
    });

    ctx.fillStyle = '#FF0000';
    pose.keypoints.forEach((point) => {
      if ((point.visibility || 0) > 0.5) {
        ctx.beginPath();
        ctx.arc(point.x * width, point.y * height, 6, 0, 2 * Math.PI);
        ctx.fill();
      }
    });

  }, [pose, width, height]);

  return (
    <canvas 
      ref={canvasRef} 
      width={width} 
      height={height}
      className="absolute top-0 left-0 pointer-events-none"
    />
  );
}
