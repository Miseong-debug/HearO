// 치팅 감지 유틸리티 (HearO_v3 벤치마킹)
// 운동 수행 시 부정확한 자세를 감지하고 피드백을 제공합니다.

import { LANDMARKS, CalibrationData } from "./exercises"

type Landmark = {
  x: number
  y: number
  z: number
  visibility?: number
}

export type CheatingResult = {
  isCheating: boolean
  message: string | null
}

export type ArmLevelStatus = "lower" | "raise" | null

/**
 * 어깨 너비 계산 (정규화 기준)
 */
export function calculateShoulderWidth(landmarks: Landmark[]): number {
  const leftShoulder = landmarks[LANDMARKS.LEFT_SHOULDER]
  const rightShoulder = landmarks[LANDMARKS.RIGHT_SHOULDER]

  if (!leftShoulder || !rightShoulder) return 0

  return Math.abs(rightShoulder.x - leftShoulder.x)
}

/**
 * 어깨 중심 X 좌표 계산
 */
export function calculateShoulderCenter(landmarks: Landmark[]): number {
  const leftShoulder = landmarks[LANDMARKS.LEFT_SHOULDER]
  const rightShoulder = landmarks[LANDMARKS.RIGHT_SHOULDER]

  if (!leftShoulder || !rightShoulder) return 0.5

  return (leftShoulder.x + rightShoulder.x) / 2
}

/**
 * 팔꿈치가 몸통에서 너무 멀어졌는지 감지
 * @param landmarks - 포즈 랜드마크 배열
 * @param side - 검사할 팔 (left/right)
 * @param calibration - 캘리브레이션 데이터
 * @param threshold - 허용 오차 비율 (기본 25%)
 */
export function isElbowTooFar(
  landmarks: Landmark[],
  side: "left" | "right",
  calibration: CalibrationData | null,
  threshold: number = 0.25
): boolean {
  if (!calibration) return false

  const elbowIdx = side === "left" ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW
  const hipIdx = side === "left" ? LANDMARKS.LEFT_HIP : LANDMARKS.RIGHT_HIP

  const elbow = landmarks[elbowIdx]
  const hip = landmarks[hipIdx]
  const shoulderWidth = calculateShoulderWidth(landmarks)

  if (!elbow || !hip || shoulderWidth < 0.01) return false

  // 팔꿈치-힙 거리 계산 (어깨 너비로 정규화)
  const dx = elbow.x - hip.x
  const dy = elbow.y - hip.y
  const currentDistance = Math.sqrt(dx * dx + dy * dy) / shoulderWidth

  // 캘리브레이션 기준값과 비교
  const baselineDistance = side === "left"
    ? calibration.leftElbowHipDistance
    : calibration.rightElbowHipDistance

  return currentDistance > baselineDistance * (1 + threshold)
}

/**
 * 팔 수평 상태 검사
 * @param landmarks - 포즈 랜드마크 배열
 * @param side - 검사할 팔 (left/right)
 * @param threshold - 허용 오차 (어깨 너비 대비 비율, 기본 30%)
 * @returns "lower" - 손을 올려야 함, "raise" - 손을 내려야 함, null - OK
 */
export function checkArmLevel(
  landmarks: Landmark[],
  side: "left" | "right",
  threshold: number = 0.30
): ArmLevelStatus {
  const elbowIdx = side === "left" ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW
  const wristIdx = side === "left" ? LANDMARKS.LEFT_WRIST : LANDMARKS.RIGHT_WRIST

  const elbow = landmarks[elbowIdx]
  const wrist = landmarks[wristIdx]
  const shoulderWidth = calculateShoulderWidth(landmarks)

  if (!elbow || !wrist || shoulderWidth < 0.01) return null

  // Y축은 아래로 증가하므로, 손목이 팔꿈치보다 아래면 yDifference > 0
  const yDifference = (wrist.y - elbow.y) / shoulderWidth

  if (yDifference > threshold) {
    return "lower"  // 손목이 팔꿈치보다 너무 아래 → 손을 올려야 함
  } else if (yDifference < -threshold) {
    return "raise"  // 손목이 팔꿈치보다 너무 위 → 손을 내려야 함
  }

  return null  // OK
}

/**
 * 팔이 수평이 아닌지 검사 (boolean 버전)
 */
export function isArmNotLevel(
  landmarks: Landmark[],
  side: "left" | "right"
): boolean {
  return checkArmLevel(landmarks, side) !== null
}

/**
 * 정규화된 손목 X 위치 계산 (회전 운동 분석용)
 */
export function calculateNormalizedWristX(
  landmarks: Landmark[],
  side: "left" | "right"
): number {
  const wristIdx = side === "left" ? LANDMARKS.LEFT_WRIST : LANDMARKS.RIGHT_WRIST
  const wrist = landmarks[wristIdx]

  const shoulderWidth = calculateShoulderWidth(landmarks)
  const shoulderCenter = calculateShoulderCenter(landmarks)

  if (!wrist || shoulderWidth < 0.01) return 0

  return (wrist.x - shoulderCenter) / shoulderWidth
}

/**
 * 팔꿈치-힙 거리 계산 (정규화)
 */
export function calculateElbowHipDistance(
  landmarks: Landmark[],
  side: "left" | "right"
): number {
  const elbowIdx = side === "left" ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW
  const hipIdx = side === "left" ? LANDMARKS.LEFT_HIP : LANDMARKS.RIGHT_HIP

  const elbow = landmarks[elbowIdx]
  const hip = landmarks[hipIdx]
  const shoulderWidth = calculateShoulderWidth(landmarks)

  if (!elbow || !hip || shoulderWidth < 0.01) return 0

  const dx = elbow.x - hip.x
  const dy = elbow.y - hip.y
  return Math.sqrt(dx * dx + dy * dy) / shoulderWidth
}

/**
 * 종합 치팅 감지 (회전 운동용)
 * @returns 치팅 여부와 한글 피드백 메시지
 */
export function detectCheating(
  landmarks: Landmark[],
  side: "left" | "right",
  calibration: CalibrationData | null
): CheatingResult {
  // 1. 팔꿈치 이탈 검사
  const elbowFar = isElbowTooFar(landmarks, side, calibration)
  if (elbowFar) {
    return {
      isCheating: true,
      message: "팔꿈치를 몸통에 붙이세요",
    }
  }

  // 2. 팔 수평 검사
  const armLevel = checkArmLevel(landmarks, side)
  if (armLevel === "lower") {
    return {
      isCheating: true,
      message: "손을 약간 올려주세요",
    }
  } else if (armLevel === "raise") {
    return {
      isCheating: true,
      message: "손을 약간 내려주세요",
    }
  }

  return {
    isCheating: false,
    message: null,
  }
}

/**
 * 양쪽 팔 치팅 감지
 */
export function detectBothArmsCheating(
  landmarks: Landmark[],
  calibration: CalibrationData | null
): {
  left: CheatingResult
  right: CheatingResult
  anyCheating: boolean
} {
  const left = detectCheating(landmarks, "left", calibration)
  const right = detectCheating(landmarks, "right", calibration)

  return {
    left,
    right,
    anyCheating: left.isCheating || right.isCheating,
  }
}
