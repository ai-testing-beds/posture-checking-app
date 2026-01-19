# PhaseDetector State Machine Diagram

## State Transition Flow

```
┌─────────────┐
│  STANDING   │ (angle > 160°)
│  (Ready)    │
└──────┬──────┘
       │
       │ angle < 145° AND velocity < 0
       │ (start descending)
       ▼
┌─────────────┐
│ DESCENDING  │ (angle decreasing)
│  (Going     │
│   Down)     │
└──────┬──────┘
       │
       │ angle ≤ 115° AND |velocity| < 1.0
       │ (reached depth, slowed down)
       ▼
┌─────────────┐
│   BOTTOM    │ (angle ≤ 115°, velocity ≈ 0)
│  (At Depth) │
└──────┬──────┘
       │
       │ angle > 115° AND velocity > 2.0
       │ (start ascending)
       ▼
┌─────────────┐
│ ASCENDING   │ (angle increasing)
│  (Going     │
│    Up)      │
└──────┬──────┘
       │
       │ angle ≥ 160°
       │ (REP COMPLETE!)
       ▼
┌─────────────┐
│  STANDING   │ ← CYCLE COMPLETES HERE
│   (Done)    │
└─────────────┘
```

## Abort Paths (Incomplete Reps)

### From DESCENDING

```
DESCENDING
    │
    ├─→ STANDING (if angle ≥ 160° before reaching bottom)
    │   "User gave up, returned to standing"
    │
    └─→ BOTTOM (normal progression)
```

### From BOTTOM

```
BOTTOM
    │
    ├─→ ASCENDING (normal progression)
    │
    └─→ DESCENDING (if velocity < -2.0)
        "User went even deeper"
```

### From ASCENDING

```
ASCENDING
    │
    ├─→ STANDING (normal progression - REP COMPLETE)
    │
    └─→ DESCENDING (if velocity < -2.0 AND angle < 115°)
        "User went back down before finishing"
```

## Visual Timeline Example

A complete squat cycle over time:

```
Knee Angle (degrees)
180° ─┐                                           ┌─ STANDING
      │ ╲                                     ╱   │
160° ─┤   ╲                                 ╱     ├─ Transition to DESCENDING
      │     ╲                             ╱       │
140° ─┤       ╲         DESCENDING     ╱          │
      │         ╲                     ╱            │
120° ─┤           ╲                 ╱              ├─ ASCENDING
      │             ╲             ╱                │
100° ─┤               ╲─────────╱                  │
      │                 BOTTOM                     │
 80° ─┴──────────────────────────────────────────  │
      0    1    2    3    4    5    6    7    8   │ seconds

      STANDING  DESC   BOTTOM   ASCEND   STANDING
      ───────   ────   ──────   ──────   ────────
```

## Velocity Characteristics

```
Angular Velocity (deg/frame)
+5° ─┐                             ┌────────
     │                           ╱╱ ASCENDING
  0° ┼─────╲                  ╱╱   (positive velocity)
     │       ╲╲            ╱╱
     │         ╲╲        ╱╱
-5° ─┤           ╲╲    ╱╱
     │             ╲╲╱╱  DESCENDING
     │          (negative velocity)
-10° ┴──────────────────────────────

     STANDING  DESC  BOTTOM  ASCEND  STANDING
     (vel≈0)  (vel<0) (vel≈0) (vel>0)  (vel≈0)
```

## Phase Detection Rules Table

| Current Phase | Angle Condition | Velocity Condition | Next Phase | Meaning |
|--------------|----------------|-------------------|-----------|----------|
| STANDING | < 145° | < 0 | DESCENDING | Started going down |
| DESCENDING | ≤ 115° | \|vel\| < 1.0 | BOTTOM | Reached depth |
| DESCENDING | ≥ 160° | any | STANDING | Aborted rep |
| BOTTOM | > 115° | > 2.0 | ASCENDING | Started going up |
| BOTTOM | any | < -2.0 | DESCENDING | Went deeper |
| ASCENDING | ≥ 160° | any | STANDING | Rep complete! |
| ASCENDING | < 115° | < -2.0 | DESCENDING | Failed rep |

## Real Data Example

Frame-by-frame progression:

```
Frame | Angle | Velocity | Phase      | Notes
------|-------|----------|------------|---------------------------
  0   | 165°  |  0.0     | STANDING   | Ready position
  1   | 163°  | -2.0     | STANDING   | Starting to move
  2   | 158°  | -3.5     | DESCENDING | Transition (angle < 160°)
  3   | 152°  | -4.0     | DESCENDING | Going down
  4   | 145°  | -4.5     | DESCENDING | Continuing descent
  5   | 137°  | -5.0     | DESCENDING |
  6   | 128°  | -5.5     | DESCENDING |
  7   | 119°  | -5.0     | DESCENDING |
  8   | 112°  | -3.5     | DESCENDING | Slowing down
  9   | 107°  | -1.0     | BOTTOM     | Transition (vel < 1.0)
 10   | 105°  |  0.0     | BOTTOM     | At depth, pausing
 11   | 105°  |  0.5     | BOTTOM     | Still at bottom
 12   | 107°  |  1.5     | BOTTOM     | Starting to move up
 13   | 112°  |  3.0     | ASCENDING  | Transition (vel > 2.0)
 14   | 119°  |  4.5     | ASCENDING  | Going up
 15   | 128°  |  5.0     | ASCENDING  |
 16   | 137°  |  5.5     | ASCENDING  |
 17   | 145°  |  5.0     | ASCENDING  |
 18   | 152°  |  4.5     | ASCENDING  |
 19   | 158°  |  3.5     | ASCENDING  | Almost done
 20   | 163°  |  2.0     | STANDING   | REP COMPLETE! ✓
```

## Implementation Notes

### Why Use Both Angle AND Velocity?

1. **Angle Only**:
   - Pro: Simple
   - Con: User wobbles at 115° → rapid BOTTOM/ASCENDING flipping

2. **Velocity Only**:
   - Pro: Smooth transitions
   - Con: Misses stationary phases (user pauses mid-descent)

3. **Angle + Velocity** (our approach):
   - Pro: Robust to noise AND accurate phase detection
   - Con: Slightly more complex logic

### Smoothing Impact

Without smoothing:
```
Raw angles: 160 → 158 → 163 → 157 → 159 → 156 (noisy)
Phases:     STANDING → DESC → STAND → DESC → STAND → DESC (wrong!)
```

With smoothing (α=0.3):
```
Smoothed:   160 → 159.4 → 159.8 → 159.0 → 159.2 → 158.2 (stable)
Phases:     STANDING → STANDING → STANDING → DESC → DESC (correct!)
```

## Testing Scenarios

### Valid Complete Rep
```
165° → 140° → 110° → 100° → 110° → 140° → 165°
STAND → DESC → DESC → BOTTOM → ASC → ASC → STAND ✓
```

### Incomplete Rep (Too Shallow)
```
165° → 140° → 125° → 140° → 165°
STAND → DESC → DESC → DESC → STAND ✗
(Never reached BOTTOM phase)
```

### Failed Rep (Gave Up)
```
165° → 140° → 110° → 100° → 110° → 120° → 105°
STAND → DESC → DESC → BOTTOM → ASC → ASC → DESC ✗
(Went back down before completing)
```

### Double Pause at Bottom
```
165° → 110° → 100° → 105° → 100° → 110° → 165°
STAND → DESC → BOTTOM → BOTTOM → BOTTOM → ASC → STAND ✓
(Valid - user can pause at bottom)
```
