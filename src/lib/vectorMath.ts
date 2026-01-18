import { Point3D } from '@/types/pose';

export function calculateAngle(a: Point3D, b: Point3D, c: Point3D): number {
  // Justification: Mathematical formula for vector calculation
  const ba = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const bc = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };

  const dotProduct = ba.x * bc.x + ba.y * bc.y + ba.z * bc.z;
  const magnitudeBa = Math.sqrt(ba.x * ba.x + ba.y * ba.y + ba.z * ba.z);
  const magnitudeBc = Math.sqrt(bc.x * bc.x + bc.y * bc.y + bc.z * bc.z);

  if (magnitudeBa === 0 || magnitudeBc === 0) {
    return 0;
  }

  const angleRad = Math.acos(dotProduct / (magnitudeBa * magnitudeBc));
  return (angleRad * 180) / Math.PI;
}

export function calculateDistance(a: Point3D, b: Point3D): number {
  return Math.sqrt(
    Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2) + Math.pow(a.z - b.z, 2)
  );
}
