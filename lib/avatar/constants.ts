import type { BodyPartDef, BodyPartName, PoseToAvatarConfig, AvatarConfig } from "./types"

// 기본 포즈 변환 설정
export const DEFAULT_POSE_CONFIG: PoseToAvatarConfig = {
  scale: 3.0,
  depthScale: 2.0,
  mirrorX: true,      // 비디오가 미러링되어 있으므로
  smoothing: 0.3,     // 30% 스무딩
}

// 기본 아바타 설정
export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  showWireframe: false,
  bodyColor: 0x4a90d9,   // 밝은 파랑
  jointColor: 0xffffff,  // 흰색
  opacity: 1.0,
}

// 신체 부위별 색상
export const BODY_PART_COLORS: Partial<Record<BodyPartName, number>> = {
  head: 0xffcc99,         // 살색
  torso: 0x4a90d9,        // 파랑
  leftUpperArm: 0x5ba55b, // 초록
  leftLowerArm: 0x5ba55b,
  rightUpperArm: 0xe85d5d, // 빨강
  rightLowerArm: 0xe85d5d,
  leftUpperLeg: 0x5ba55b,
  leftLowerLeg: 0x5ba55b,
  rightUpperLeg: 0xe85d5d,
  rightLowerLeg: 0xe85d5d,
}

// 신체 부위 크기 정의
export const BODY_PART_DEFS: Record<BodyPartName, BodyPartDef> = {
  head: {
    geometry: "box",
    size: [0.2, 0.25, 0.2],
  },
  torso: {
    geometry: "box",
    size: [0.4, 0.5, 0.2],
  },
  leftUpperArm: {
    geometry: "cylinder",
    size: [0.05, 0.28],   // radius, height
  },
  leftLowerArm: {
    geometry: "cylinder",
    size: [0.04, 0.26],
  },
  rightUpperArm: {
    geometry: "cylinder",
    size: [0.05, 0.28],
  },
  rightLowerArm: {
    geometry: "cylinder",
    size: [0.04, 0.26],
  },
  leftUpperLeg: {
    geometry: "cylinder",
    size: [0.06, 0.38],
  },
  leftLowerLeg: {
    geometry: "cylinder",
    size: [0.05, 0.36],
  },
  rightUpperLeg: {
    geometry: "cylinder",
    size: [0.06, 0.38],
  },
  rightLowerLeg: {
    geometry: "cylinder",
    size: [0.05, 0.36],
  },
}

// 팔다리 연결 정의 (시작 관절, 끝 관절)
export const LIMB_CONNECTIONS: Record<BodyPartName, [number, number] | null> = {
  head: null,  // 특별 처리
  torso: null, // 특별 처리
  leftUpperArm: [11, 13],   // 어깨 → 팔꿈치
  leftLowerArm: [13, 15],   // 팔꿈치 → 손목
  rightUpperArm: [12, 14],
  rightLowerArm: [14, 16],
  leftUpperLeg: [23, 25],   // 엉덩이 → 무릎
  leftLowerLeg: [25, 27],   // 무릎 → 발목
  rightUpperLeg: [24, 26],
  rightLowerLeg: [26, 28],
}

// 관절 구 크기
export const JOINT_SPHERE_RADIUS = 0.04

// 사용하는 랜드마크 인덱스들
export const USED_LANDMARKS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
