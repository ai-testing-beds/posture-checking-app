운동 자세 분석 웹앱 개발을 위한 **기술 명세서(Technical Specification)**입니다. 클라이언트 사이드 AI 처리를 중심으로 효율적이고 확장 가능한 아키텍처를 설계하는 데 중점을 두었습니다.

---

## [개발 스펙] AI Pose Analysis Web App (v1.0)

### 1. 시스템 아키텍처 (System Architecture)

사용자의 프라이버시 보호와 실시간성(Low Latency)을 위해 **Edge AI(브라우저 내 실행)** 방식을 채택합니다.

* **Client-Side:** 포즈 추론(Inference) 및 실시간 피드백 렌더링.
* **Server-Side:** 사용자 인증, 운동 데이터 통계 저장 및 메타데이터 관리.
* **Data Flow:** `Webcam Stream` → `MediaPipe (Pose Landmarking)` → `Post-processing Logic (Vector Math)` → `UI/UX Feedback`.

---

### 2. 기술 스택 (Tech Stack)

| 구분 | 선택 기술 | 상세 이유 |
| --- | --- | --- |
| **Framework** | **Next.js 14+ (App Router)** | SEO 및 초기 로딩 속도 최적화, API Route 활용 용이. |
| **AI Engine** | **MediaPipe Pose** | TensorFlow.js 대비 가볍고 웹 브라우저 최적화 성능 우수. |
| **Language** | **TypeScript** | 관절 좌표 데이터(x, y, z, visibility)의 타입 안정성 확보. |
| **Styling** | **Tailwind CSS** | 반응형 레이아웃 및 다크모드 신속 구현. |
| **Backend/DB** | **Supabase** | PostgreSQL 기반의 빠른 DB 구축 및 Auth 기능 활용. |
| **State Mgt** | **Zustand** | 가벼운 상태 관리로 실시간 좌표 데이터 흐름 제어. |

---

### 3. 핵심 엔진: 자세 분석 로직 (Analysis Logic)

AI 모델이 추출한 33개의 **랜드마크(Landmarks)** 좌표를 기반으로 분석 로직을 개발합니다.

#### **A. 각도 계산 (Angle Calculation)**

특정 운동의 정확도를 판별하기 위해 세 관절 사이의 내각을 계산합니다. 세 점 A(x1, y1), B(x2, y2), C(x3, y3)가 이루는 각도 theta는 B를 기준으로 계산합니다.

1. 두 벡터 생성: u = A - B, v = C - B
2. 공식 적용:

```
theta = arccos( dot(u, v) / (|u| * |v|) )
deg = theta * 180 / PI
```

랜드마크 좌표는 MediaPipe Pose의 normalized 좌표(x, y in [0, 1])를 사용하고, 좌우는 각각 계산한 뒤 평균값 또는 더 나쁜 쪽을 채택합니다.
#### **B. 운동별 알고리즘 (Algorithm per Exercise)**

* **스쿼트(Squat):**
  - Full Depth: Hip-Knee-Ankle angle이 90 ~ 110 deg에 도달하면 1회 카운트
  - 무릎 과전진: Knee x - Foot Index x > 0.05 (normalized) 이면 경고
  - 상체 기울기: Shoulder-Hip 벡터와 수직축의 각도 0 ~ 20 deg 유지
* **푸시업(Push-up):**
  - 어깨-골반-발목 정렬: Shoulder-Hip-Ankle angle 170 ~ 180 deg 유지
  - 허리 처짐: Hip y - Shoulder y > 0.05 이면 경고
  - 힙 과상승: Shoulder y - Hip y > 0.05 이면 경고
* **런지(Lunge):**
  - 앞/뒷무릎 각도: Hip-Knee-Ankle angle 85 ~ 100 deg
  - 앞무릎 과전진: Front Knee x - Front Foot Index x > 0.05 이면 경고
  - 상체 기울기: Shoulder-Hip 벡터와 수직축의 각도 0 ~ 20 deg 유지
* **플랭크(Plank):**
  - Shoulder-Hip-Ankle angle 170 ~ 180 deg 유지
  - Hip-Knee-Ankle angle 170 ~ 180 deg 유지
  - 허리 처짐: Hip y - Shoulder y > 0.05 이면 경고

각 임계치는 MVP 기준이며, 사용자 체형에 따라 개인화 범위로 확장합니다.

---

### 4. 주요 기능 모듈 (Core Modules)

* **Video Processor:** `requestAnimationFrame`을 사용하여 웹캠 프레임을 캔버스에 드로잉하고 MediaPipe에 전달하는 루프 제어.
* **Posture Evaluator:** 실시간 좌표 데이터를 입력받아 사전에 정의된 '올바른 자세' 임계값(Threshold)과 비교 연산.
* **Feedback Engine:** * **Visual:** HTML5 Canvas API를 사용하여 관절 위에 SVG/Canvas 그래픽 오버레이.
* **Audio:** Web Audio API 또는 `SpeechSynthesisUtterance`를 활용한 음성 코칭.


* **History Logger:** 운동 종료 시 총 횟수, 평균 정확도, 소모 칼로리 등을 Supabase로 전송.

---

### 5. 성능 및 최적화 (Optimization)

* **Web Workers:** AI 추론 로직을 메인 스레드가 아닌 웹 워커에서 실행하여 UI 버벅임(Jank) 방지.
* **WASM 활용:** MediaPipe의 WebAssembly 솔루션을 사용하여 CPU 연산 효율 극대화.
* **목표 지표:** 추론 latency <= 60ms, 렌더링 FPS >= 20 (노트북), >= 15 (모바일).
* **Throttle/Debounce:** 피드백 메시지가 너무 자주 노출되지 않도록 상태 업데이트 주기 조절 (예: 0.5초당 1회).

---

### 6. 데이터베이스 스키마 (Database Schema - Supabase)

| Table | Column | Type | Description |
| --- | --- | --- | --- |
| **users** | id, email, goal_weight, created_at | UUID, Text, Int, Timestamp | 사용자 기본 정보 |
| **workouts** | id, user_id, type, count, started_at, ended_at | UUID, UUID, Enum, Int, Timestamp, Timestamp | 운동 종류 및 수행 기록 |
| **analysis_logs** | id, workout_id, accuracy, model_version, created_at | UUID, UUID, Float, Text, Timestamp | 세션별 평균 정확도 및 모델 버전 |

인덱스: workouts.user_id, analysis_logs.workout_id, workouts(user_id, started_at)

---

### 7. 배포 및 인프라 (Deployment)

* **Vercel:** 프론트엔드 및 API Route 배포.
* **PWA (Progressive Web App):** `next-pwa` 라이브러리를 통해 오프라인 지원 및 모바일 홈 화면 설치 기능 구현.
* **HTTPS:** 웹캠 접근 권한 확보를 위해 필수적으로 SSL 적용.

---

이 명세서는 실제 개발 단계에서 가이드라인으로 활용하기에 충분한 깊이를 담고 있습니다.

**"구현의 첫 단계로, MediaPipe Pose 모델을 Next.js 프로젝트에 연동하고 실시간 좌표를 콘솔에 찍어보는 초기 설정 코드를 작성해 드릴까요?"**
