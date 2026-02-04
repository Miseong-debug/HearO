// 운동 설정 파일
// MediaPipe Pose Landmarks: https://developers.google.com/mediapipe/solutions/vision/pose_landmarker

export type ExerciseId = "shoulderFlexion" | "shoulderAbduction" | "shoulderInternalRotation" | "shoulderExternalRotation"

// 확장된 캘리브레이션 데이터 (HearO_v3 벤치마킹)
export interface CalibrationData {
  // 기본 각도 (기존 호환)
  baselineAngle: number
  // 확장 데이터
  leftShoulderAngle: number
  rightShoulderAngle: number
  leftWristX: number        // 어깨 너비로 정규화된 손목 X 위치
  rightWristX: number
  leftElbowHipDistance: number  // 어깨 너비로 정규화된 팔꿈치-힙 거리
  rightElbowHipDistance: number
  shoulderWidth: number     // 어깨 너비 (정규화 기준)
  timestamp: number
  savedAt: string           // YYYY-MM-DD
}

// 자세 방향 (카메라 기준)
export type PostureType = "front" | "side"

// MediaPipe 랜드마크 인덱스
export const LANDMARKS = {
  // 상체
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  // 하체
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const

export type LandmarkSide = "left" | "right" | "both"

export interface ExerciseLandmarks {
  // 각도 계산을 위한 3개 포인트 (point2를 꼭짓점으로 각도 계산)
  point1: { left: number; right: number }
  point2: { left: number; right: number }  // 꼭짓점 (각도의 중심)
  point3: { left: number; right: number }
  // 어느 쪽을 측정할지
  side: LandmarkSide
}

export interface ExerciseConfig {
  id: ExerciseId
  name: string
  nameEn: string
  icon: string  // lucide icon name or emoji
  description: string
  instruction: string  // 운동 방법 안내
  setup: string | null  // 시작 전 자세 안내 (null이면 안내 없음)
  landmarks: ExerciseLandmarks
  // 각도 설정
  defaultBaselineAngle: number  // 기본 시작 각도 (캘리브레이션 없을 때)
  targetAngleDelta: number  // 기준 각도에서 목표까지의 변화량
  resetAngleDelta: number  // 리셋 판정 기준 (기준 각도 + 이 값 이하로 내려오면 리셋)
  // 각도 방향 (true: 각도가 커지면 카운트, false: 각도가 작아지면 카운트)
  countOnIncrease: boolean
  // 팔꿈치 각도 검증 (Internal/External Rotation용)
  elbowCheck?: {
    minAngle: number
    maxAngle: number
  }
  // 색상 (UI용)
  color: string
  gradient: string
  // === HearO_v3 벤치마킹 추가 필드 ===
  posture: PostureType           // 카메라 방향 (front: 정면, side: 측면)
  postureGuide: string           // 자세 가이드 메시지
  storyHints: string[]           // 게이미피케이션 스토리 힌트
  // 치팅 감지 활성화 여부 (회전 운동에서 사용)
  cheatingDetection?: boolean
}

export const EXERCISES: Record<ExerciseId, ExerciseConfig> = {
  shoulderFlexion: {
    id: "shoulderFlexion",
    name: "어깨 굴곡",
    nameEn: "Shoulder Flexion",
    icon: "🙋",
    description: "어깨 전방 가동범위 회복",
    instruction: "팔을 앞으로 천천히 들어올리세요",
    setup: null,
    landmarks: {
      point1: { left: LANDMARKS.LEFT_WRIST, right: LANDMARKS.RIGHT_WRIST },
      point2: { left: LANDMARKS.LEFT_SHOULDER, right: LANDMARKS.RIGHT_SHOULDER },
      point3: { left: LANDMARKS.LEFT_HIP, right: LANDMARKS.RIGHT_HIP },
      side: "both",
    },
    defaultBaselineAngle: 10,
    targetAngleDelta: 80,   // 기준 + 80° (→90°) 도달 시 카운트
    resetAngleDelta: 30,    // 기준 + 30° 이하로 내려오면 리셋
    countOnIncrease: true,
    color: "blue",
    gradient: "from-blue-500 to-cyan-500",
    posture: "side",
    postureGuide: "카메라를 향해 옆으로 서주세요.",
    storyHints: [
      "앞에 있는 적을 밀어내듯 팔을 앞으로 뻗어라",
      "보이지 않는 벽을 밀어내듯 팔을 앞으로 뻗어라",
      "마법 주문을 시전하듯 손을 앞으로 뻗어라",
      "문을 밀어 열듯 팔을 앞으로 내밀어라",
    ],
  },

  shoulderAbduction: {
    id: "shoulderAbduction",
    name: "어깨 외전",
    nameEn: "Shoulder Abduction",
    icon: "🤸",
    description: "어깨 측면 가동범위 회복",
    instruction: "팔을 옆으로 천천히 들어올리세요",
    setup: null,
    landmarks: {
      point1: { left: LANDMARKS.LEFT_WRIST, right: LANDMARKS.RIGHT_WRIST },
      point2: { left: LANDMARKS.LEFT_SHOULDER, right: LANDMARKS.RIGHT_SHOULDER },
      point3: { left: LANDMARKS.LEFT_HIP, right: LANDMARKS.RIGHT_HIP },
      side: "both",
    },
    defaultBaselineAngle: 10,
    targetAngleDelta: 80,   // 기준 + 80° (→90°) 도달 시 카운트
    resetAngleDelta: 30,    // 기준 + 30° 이하로 내려오면 리셋
    countOnIncrease: true,
    color: "green",
    gradient: "from-green-500 to-emerald-500",
    posture: "front",
    postureGuide: "카메라를 향해 정면으로 서주세요.",
    storyHints: [
      "독수리가 날개를 펼치듯 양팔을 옆으로 들어올려라",
      "하늘을 향해 기를 모으듯 팔을 옆으로 펼쳐라",
      "균형을 잡듯 팔을 양옆으로 들어 올려라",
      "바람을 타고 날아오르듯 팔을 옆으로 펼쳐라",
    ],
  },

  shoulderInternalRotation: {
    id: "shoulderInternalRotation",
    name: "어깨 내회전",
    nameEn: "Shoulder Internal Rotation",
    icon: "🔄",
    description: "어깨 내회전 가동범위 회복",
    instruction: "팔꿈치를 90°로 유지하고 손을 안쪽으로 돌리세요",
    setup: "팔꿈치를 90°로 구부린 상태에서 시작합니다",
    landmarks: {
      // point1: 반대쪽 어깨 (몸 중심선 기준)
      point1: { left: LANDMARKS.RIGHT_SHOULDER, right: LANDMARKS.LEFT_SHOULDER },
      point2: { left: LANDMARKS.LEFT_ELBOW, right: LANDMARKS.RIGHT_ELBOW },
      point3: { left: LANDMARKS.LEFT_WRIST, right: LANDMARKS.RIGHT_WRIST },
      side: "both",
    },
    defaultBaselineAngle: 90,
    targetAngleDelta: -30,  // 기준 - 30° (→60°) 도달 시 카운트
    resetAngleDelta: -10,   // 기준 - 10° 이상으로 돌아오면 리셋
    countOnIncrease: false,
    elbowCheck: {
      minAngle: 70,
      maxAngle: 110,
    },
    color: "orange",
    gradient: "from-orange-500 to-amber-500",
    posture: "front",
    postureGuide: "카메라를 향해 정면으로 서주세요. 팔꿈치를 몸통에 붙이고 팔을 90도로 구부려주세요.",
    storyHints: [
      "팔꿈치를 옆구리에 붙인 채 검을 칼집에 넣듯 손을 안쪽으로 돌려라",
      "팔꿈치를 고정하고 문고리를 안쪽으로 돌리듯 회전해라",
      "내공을 응축하듯 팔꿈치는 고정하고 손을 몸 안쪽으로 모아라",
    ],
    cheatingDetection: true,
  },

  shoulderExternalRotation: {
    id: "shoulderExternalRotation",
    name: "어깨 외회전",
    nameEn: "Shoulder External Rotation",
    icon: "🔃",
    description: "어깨 외회전 가동범위 회복",
    instruction: "팔꿈치를 90°로 유지하고 손을 바깥으로 돌리세요",
    setup: "팔꿈치를 90°로 구부린 상태에서 시작합니다",
    landmarks: {
      // point1: 반대쪽 어깨 (몸 중심선 기준)
      point1: { left: LANDMARKS.RIGHT_SHOULDER, right: LANDMARKS.LEFT_SHOULDER },
      point2: { left: LANDMARKS.LEFT_ELBOW, right: LANDMARKS.RIGHT_ELBOW },
      point3: { left: LANDMARKS.LEFT_WRIST, right: LANDMARKS.RIGHT_WRIST },
      side: "both",
    },
    defaultBaselineAngle: 90,
    targetAngleDelta: 30,   // 기준 + 30° (→120°) 도달 시 카운트
    resetAngleDelta: 10,    // 기준 + 10° 이하로 내려오면 리셋
    countOnIncrease: true,
    elbowCheck: {
      minAngle: 70,
      maxAngle: 110,
    },
    color: "purple",
    gradient: "from-purple-500 to-violet-500",
    posture: "front",
    postureGuide: "카메라를 향해 정면으로 서주세요. 팔꿈치를 몸통에 붙이고 팔을 90도로 구부려주세요.",
    storyHints: [
      "팔꿈치를 옆구리에 붙인 채 문을 바깥쪽으로 열듯 손을 돌려라",
      "팔꿈치를 고정하고 방패를 바깥으로 펼치듯 회전해라",
      "활시위를 당기듯 팔꿈치는 고정하고 손을 바깥으로 돌려라",
      "내공을 바깥으로 발산하듯 팔꿈치 고정, 손만 바깥으로 돌려라",
    ],
    cheatingDetection: true,
  },
}

// 운동 목록 배열
export const EXERCISE_LIST = Object.values(EXERCISES)

// 운동 ID로 설정 가져오기
export function getExerciseConfig(id: ExerciseId): ExerciseConfig {
  return EXERCISES[id]
}

// 기본 운동
export const DEFAULT_EXERCISE: ExerciseId = "shoulderFlexion"
