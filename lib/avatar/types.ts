import * as THREE from "three"

// MediaPipe 랜드마크 인덱스
export const LANDMARK_INDEX = {
  // 얼굴 (사용 안 함)
  NOSE: 0,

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

// 신체 부위 이름
export type BodyPartName =
  | "head"
  | "torso"
  | "leftUpperArm"
  | "leftLowerArm"
  | "rightUpperArm"
  | "rightLowerArm"
  | "leftUpperLeg"
  | "leftLowerLeg"
  | "rightUpperLeg"
  | "rightLowerLeg"

// 변환된 포즈 데이터
export interface TransformedPose {
  // 관절 위치 (Three.js 좌표)
  joints: Map<number, THREE.Vector3>

  // 신체 부위별 회전
  rotations: Record<BodyPartName, THREE.Quaternion>

  // 루트 위치 (엉덩이 중심)
  rootPosition: THREE.Vector3

  // 가시성 정보
  visibility: Map<number, number>
}

// 포즈 변환 설정
export interface PoseToAvatarConfig {
  scale: number           // 전체 스케일
  depthScale: number      // Z축 스케일
  mirrorX: boolean        // X축 미러링
  smoothing: number       // 스무딩 (0-1)
}

// 아바타 렌더링 설정
export interface AvatarConfig {
  showWireframe: boolean
  bodyColor: number       // hex color
  jointColor: number      // hex color
  opacity: number
}

// 신체 부위 정의
export interface BodyPartDef {
  geometry: "box" | "cylinder" | "sphere"
  size: number[]          // [width, height, depth] or [radius, height]
  color?: number
  position?: THREE.Vector3
}

// 아바타 파츠 맵
export type AvatarParts = Map<BodyPartName, THREE.Mesh>
