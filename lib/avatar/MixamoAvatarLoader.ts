"use client"

import * as THREE from "three"
import type { TransformedPose } from "./types"

// FBXLoader를 동적으로 import (Next.js 호환성)
let FBXLoader: typeof import("three/examples/jsm/loaders/FBXLoader.js").FBXLoader | null = null

async function getFBXLoader() {
  if (!FBXLoader) {
    const module = await import("three/examples/jsm/loaders/FBXLoader.js")
    FBXLoader = module.FBXLoader
  }
  return FBXLoader
}

// Mixamo 뼈대 이름 매핑
const MIXAMO_BONE_NAMES = {
  hips: "mixamorigHips",
  spine: "mixamorigSpine",
  spine1: "mixamorigSpine1",
  spine2: "mixamorigSpine2",
  neck: "mixamorigNeck",
  head: "mixamorigHead",
  leftShoulder: "mixamorigLeftShoulder",
  leftArm: "mixamorigLeftArm",
  leftForeArm: "mixamorigLeftForeArm",
  leftHand: "mixamorigLeftHand",
  rightShoulder: "mixamorigRightShoulder",
  rightArm: "mixamorigRightArm",
  rightForeArm: "mixamorigRightForeArm",
  rightHand: "mixamorigRightHand",
  leftUpLeg: "mixamorigLeftUpLeg",
  leftLeg: "mixamorigLeftLeg",
  leftFoot: "mixamorigLeftFoot",
  rightUpLeg: "mixamorigRightUpLeg",
  rightLeg: "mixamorigRightLeg",
  rightFoot: "mixamorigRightFoot",
} as const

// MediaPipe 랜드마크 인덱스
const LANDMARK = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
}

export class MixamoAvatarLoader {
  private model: THREE.Group | null = null
  private skeleton: THREE.Skeleton | null = null
  private bones: Map<string, THREE.Bone> = new Map()
  private mixer: THREE.AnimationMixer | null = null
  private initialBoneRotations: Map<string, THREE.Quaternion> = new Map()
  private isLoaded = false

  async load(url: string): Promise<THREE.Group> {
    try {
      // URL 인코딩 (공백 처리)
      const encodedUrl = encodeURI(url)
      console.log("===== [MixamoAvatar] FBX 로드 시작 =====")
      console.log("[MixamoAvatar] 원본 경로:", url)
      console.log("[MixamoAvatar] 인코딩 경로:", encodedUrl)

      console.log("[MixamoAvatar] FBXLoader 가져오는 중...")
      const LoaderClass = await getFBXLoader()
      console.log("[MixamoAvatar] FBXLoader 준비 완료")
      const loader = new LoaderClass()

      return new Promise((resolve, reject) => {
        console.log("[MixamoAvatar] loader.load() 호출...")
        loader.load(
          encodedUrl,
          (fbx) => {
            console.log("===== [MixamoAvatar] FBX 로드 성공! =====")
            console.log("[MixamoAvatar] FBX 객체:", fbx)
            console.log("[MixamoAvatar] FBX children:", fbx.children.length)
            this.model = fbx

            // FBX는 cm 단위이므로 0.01 스케일로 m 단위 변환
            fbx.scale.set(0.01, 0.01, 0.01)
            console.log("[MixamoAvatar] 스케일 0.01 적용됨 (cm → m 변환)")

            // 그림자 설정 및 뼈대 수집
            let meshCount = 0
            let boneCount = 0
            fbx.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                meshCount++
                child.castShadow = true
                child.receiveShadow = true

                // 재질 개선
                if (child.material) {
                  const materials = Array.isArray(child.material)
                    ? child.material
                    : [child.material]

                  materials.forEach((mat) => {
                    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhongMaterial) {
                      mat.needsUpdate = true
                    }
                  })
                }
              }

              // 뼈대 수집
              if (child instanceof THREE.Bone) {
                boneCount++
                this.bones.set(child.name, child)
                // 초기 회전값 저장
                this.initialBoneRotations.set(child.name, child.quaternion.clone())
              }
            })
            console.log("[MixamoAvatar] 메쉬:", meshCount, "개, 뼈대:", boneCount, "개")

            // 스켈레톤 찾기
            fbx.traverse((child) => {
              if (child instanceof THREE.SkinnedMesh && child.skeleton) {
                this.skeleton = child.skeleton
                console.log("[MixamoAvatar] 스켈레톤 찾음:", child.skeleton.bones.length, "bones")
              }
            })

            // 애니메이션 믹서 생성
            this.mixer = new THREE.AnimationMixer(fbx)

            this.isLoaded = true
            console.log("===== [MixamoAvatar] 로드 완료 =====")
            console.log("[MixamoAvatar] 총 뼈대:", this.bones.size, "개")
            console.log("[MixamoAvatar] FBX 스케일:", fbx.scale)

            resolve(fbx)
          },
          (progress) => {
            const percent = progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : Math.round(progress.loaded / 1024)
            console.log("[MixamoAvatar] 로딩 진행:", percent, progress.total > 0 ? "%" : "KB")
          },
          (error: unknown) => {
            console.error("===== [MixamoAvatar] 로드 실패! =====")
            console.error("[MixamoAvatar] 에러 타입:", error instanceof Error ? error.name : "Unknown")
            console.error("[MixamoAvatar] 에러 메시지:", error instanceof Error ? error.message : error)
            reject(error)
          }
        )
      })
    } catch (error) {
      console.error("[MixamoAvatar] 초기화 실패:", error)
      throw error
    }
  }

  // 포즈 업데이트 (MediaPipe 랜드마크 기반)
  updatePose(pose: TransformedPose): void {
    if (!this.isLoaded || !pose || !pose.joints) return

    // 관절 위치 가져오기
    const leftShoulder = pose.joints.get(LANDMARK.LEFT_SHOULDER)
    const rightShoulder = pose.joints.get(LANDMARK.RIGHT_SHOULDER)
    const leftElbow = pose.joints.get(LANDMARK.LEFT_ELBOW)
    const rightElbow = pose.joints.get(LANDMARK.RIGHT_ELBOW)
    const leftWrist = pose.joints.get(LANDMARK.LEFT_WRIST)
    const rightWrist = pose.joints.get(LANDMARK.RIGHT_WRIST)
    const leftHip = pose.joints.get(LANDMARK.LEFT_HIP)
    const rightHip = pose.joints.get(LANDMARK.RIGHT_HIP)
    const leftKnee = pose.joints.get(LANDMARK.LEFT_KNEE)
    const rightKnee = pose.joints.get(LANDMARK.RIGHT_KNEE)
    const leftAnkle = pose.joints.get(LANDMARK.LEFT_ANKLE)
    const rightAnkle = pose.joints.get(LANDMARK.RIGHT_ANKLE)

    // 몸통 회전 계산
    if (leftShoulder && rightShoulder && leftHip && rightHip) {
      this.updateSpineRotation(leftShoulder, rightShoulder, leftHip, rightHip)
    }

    // 왼팔 회전
    if (leftShoulder && leftElbow) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.leftArm,
        leftShoulder,
        leftElbow,
        "arm",
        "left"
      )
    }
    if (leftElbow && leftWrist) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.leftForeArm,
        leftElbow,
        leftWrist,
        "forearm",
        "left"
      )
    }

    // 오른팔 회전
    if (rightShoulder && rightElbow) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.rightArm,
        rightShoulder,
        rightElbow,
        "arm",
        "right"
      )
    }
    if (rightElbow && rightWrist) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.rightForeArm,
        rightElbow,
        rightWrist,
        "forearm",
        "right"
      )
    }

    // 왼쪽 다리 회전
    if (leftHip && leftKnee) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.leftUpLeg,
        leftHip,
        leftKnee,
        "upleg",
        "left"
      )
    }
    if (leftKnee && leftAnkle) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.leftLeg,
        leftKnee,
        leftAnkle,
        "leg",
        "left"
      )
    }

    // 오른쪽 다리 회전
    if (rightHip && rightKnee) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.rightUpLeg,
        rightHip,
        rightKnee,
        "upleg",
        "right"
      )
    }
    if (rightKnee && rightAnkle) {
      this.updateLimbRotation(
        MIXAMO_BONE_NAMES.rightLeg,
        rightKnee,
        rightAnkle,
        "leg",
        "right"
      )
    }
  }

  // 척추 회전 업데이트
  private updateSpineRotation(
    leftShoulder: THREE.Vector3,
    rightShoulder: THREE.Vector3,
    leftHip: THREE.Vector3,
    rightHip: THREE.Vector3
  ): void {
    const spine = this.bones.get(MIXAMO_BONE_NAMES.spine)
    const spine1 = this.bones.get(MIXAMO_BONE_NAMES.spine1)

    if (!spine) return

    // 어깨 방향 벡터
    const shoulderDir = new THREE.Vector3()
      .subVectors(rightShoulder, leftShoulder)
      .normalize()

    // 몸통 중심
    const shoulderCenter = new THREE.Vector3()
      .addVectors(leftShoulder, rightShoulder)
      .multiplyScalar(0.5)
    const hipCenter = new THREE.Vector3()
      .addVectors(leftHip, rightHip)
      .multiplyScalar(0.5)

    // 위쪽 방향
    const upDir = new THREE.Vector3()
      .subVectors(shoulderCenter, hipCenter)
      .normalize()

    // 앞쪽 방향
    const forwardDir = new THREE.Vector3()
      .crossVectors(shoulderDir, upDir)
      .normalize()

    // 회전 행렬 생성
    const rotMatrix = new THREE.Matrix4()
    rotMatrix.makeBasis(shoulderDir, upDir, forwardDir)

    const targetQuat = new THREE.Quaternion()
    targetQuat.setFromRotationMatrix(rotMatrix)

    // 초기 회전과 합성
    const initialQuat = this.initialBoneRotations.get(MIXAMO_BONE_NAMES.spine)
    if (initialQuat) {
      // spine1에만 부분적으로 적용 (상체 비틀림)
      if (spine1) {
        const partialQuat = new THREE.Quaternion()
        partialQuat.slerpQuaternions(new THREE.Quaternion(), targetQuat, 0.3)
        spine1.quaternion.copy(initialQuat.clone().multiply(partialQuat))
      }
    }
  }

  // 팔다리 회전 업데이트
  private updateLimbRotation(
    boneName: string,
    startPos: THREE.Vector3,
    endPos: THREE.Vector3,
    limbType: "arm" | "forearm" | "upleg" | "leg",
    side: "left" | "right"
  ): void {
    const bone = this.bones.get(boneName)
    if (!bone) return

    // 방향 벡터 계산
    const direction = new THREE.Vector3()
      .subVectors(endPos, startPos)
      .normalize()

    // 기본 방향 (Mixamo 모델의 T-pose 기준)
    let defaultDir: THREE.Vector3

    switch (limbType) {
      case "arm":
        // T-pose에서 팔은 옆으로 뻗어있음
        defaultDir = new THREE.Vector3(side === "left" ? -1 : 1, 0, 0)
        break
      case "forearm":
        defaultDir = new THREE.Vector3(side === "left" ? -1 : 1, 0, 0)
        break
      case "upleg":
        // 다리는 아래로
        defaultDir = new THREE.Vector3(0, -1, 0)
        break
      case "leg":
        defaultDir = new THREE.Vector3(0, -1, 0)
        break
      default:
        defaultDir = new THREE.Vector3(0, -1, 0)
    }

    // 회전 계산
    const quaternion = new THREE.Quaternion()
    quaternion.setFromUnitVectors(defaultDir, direction)

    // 초기 회전과 합성
    const initialQuat = this.initialBoneRotations.get(boneName)
    if (initialQuat) {
      bone.quaternion.copy(initialQuat.clone().multiply(quaternion))
    } else {
      bone.quaternion.copy(quaternion)
    }
  }

  // 애니메이션 업데이트
  update(deltaTime: number): void {
    if (this.mixer) {
      this.mixer.update(deltaTime)
    }
  }

  // 모델 반환
  getModel(): THREE.Group | null {
    return this.model
  }

  // 로드 상태 확인
  getIsLoaded(): boolean {
    return this.isLoaded
  }

  // 리소스 정리
  dispose(): void {
    if (this.model) {
      this.model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose()
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose())
          } else if (child.material) {
            child.material.dispose()
          }
        }
      })
    }

    this.bones.clear()
    this.initialBoneRotations.clear()
    this.model = null
    this.skeleton = null
    this.mixer = null
    this.isLoaded = false
  }
}
