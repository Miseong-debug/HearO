import * as THREE from "three"
import type { BodyPartName, AvatarParts, TransformedPose } from "./types"
import {
  BODY_PART_DEFS,
  BODY_PART_COLORS,
  LIMB_CONNECTIONS,
  JOINT_SPHERE_RADIUS,
  DEFAULT_AVATAR_CONFIG,
} from "./constants"

export class AvatarBuilder {
  private parts: AvatarParts = new Map()
  private joints: Map<number, THREE.Mesh> = new Map()
  private group: THREE.Group

  constructor() {
    this.group = new THREE.Group()
    this.createBodyParts()
    this.createJoints()
  }

  // 그룹 반환 (씬에 추가할 때 사용)
  getGroup(): THREE.Group {
    return this.group
  }

  // 파츠 반환
  getParts(): AvatarParts {
    return this.parts
  }

  // 신체 부위 생성
  private createBodyParts(): void {
    const partNames: BodyPartName[] = [
      "head", "torso",
      "leftUpperArm", "leftLowerArm",
      "rightUpperArm", "rightLowerArm",
      "leftUpperLeg", "leftLowerLeg",
      "rightUpperLeg", "rightLowerLeg",
    ]

    for (const name of partNames) {
      const def = BODY_PART_DEFS[name]
      const color = BODY_PART_COLORS[name] ?? DEFAULT_AVATAR_CONFIG.bodyColor

      let geometry: THREE.BufferGeometry

      if (def.geometry === "box") {
        geometry = new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2])
      } else if (def.geometry === "cylinder") {
        geometry = new THREE.CylinderGeometry(
          def.size[0],     // radiusTop
          def.size[0],     // radiusBottom
          def.size[1],     // height
          8                // radialSegments
        )
      } else {
        geometry = new THREE.SphereGeometry(def.size[0], 8, 8)
      }

      const material = new THREE.MeshLambertMaterial({
        color,
        transparent: true,
        opacity: 0.9,
      })

      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = name
      mesh.castShadow = true
      mesh.receiveShadow = true

      this.parts.set(name, mesh)
      this.group.add(mesh)
    }
  }

  // 관절 구 생성
  private createJoints(): void {
    const jointIndices = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
    const jointGeometry = new THREE.SphereGeometry(JOINT_SPHERE_RADIUS, 8, 8)
    const jointMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8,
    })

    for (const idx of jointIndices) {
      const joint = new THREE.Mesh(jointGeometry, jointMaterial)
      joint.name = `joint_${idx}`
      this.joints.set(idx, joint)
      this.group.add(joint)
    }
  }

  // 포즈 업데이트
  updatePose(pose: TransformedPose): void {
    if (!pose || !pose.joints) return

    // 관절 위치 업데이트
    for (const [idx, position] of pose.joints) {
      const joint = this.joints.get(idx)
      if (joint) {
        joint.position.copy(position)

        // 가시성에 따른 투명도
        const visibility = pose.visibility.get(idx) ?? 1
        const material = joint.material as THREE.MeshBasicMaterial
        material.opacity = visibility * 0.8
      }
    }

    // 몸통 위치 및 회전 업데이트
    this.updateTorso(pose)

    // 머리 위치 업데이트
    this.updateHead(pose)

    // 팔다리 업데이트
    this.updateLimbs(pose)
  }

  // 몸통 업데이트
  private updateTorso(pose: TransformedPose): void {
    const torso = this.parts.get("torso")
    if (!torso) return

    const leftShoulder = pose.joints.get(11)
    const rightShoulder = pose.joints.get(12)
    const leftHip = pose.joints.get(23)
    const rightHip = pose.joints.get(24)

    if (leftShoulder && rightShoulder && leftHip && rightHip) {
      // 몸통 중심 계산
      const center = new THREE.Vector3()
        .addVectors(leftShoulder, rightShoulder)
        .add(leftHip)
        .add(rightHip)
        .multiplyScalar(0.25)

      torso.position.copy(center)

      // 몸통 회전 계산 (어깨 방향 기준)
      const shoulderDir = new THREE.Vector3()
        .subVectors(rightShoulder, leftShoulder)
        .normalize()

      const hipDir = new THREE.Vector3()
        .subVectors(rightHip, leftHip)
        .normalize()

      // 몸통의 "위" 방향 계산
      const shoulderCenter = new THREE.Vector3()
        .addVectors(leftShoulder, rightShoulder)
        .multiplyScalar(0.5)
      const hipCenter = new THREE.Vector3()
        .addVectors(leftHip, rightHip)
        .multiplyScalar(0.5)
      const upDir = new THREE.Vector3()
        .subVectors(shoulderCenter, hipCenter)
        .normalize()

      // 회전 행렬 생성
      const forwardDir = new THREE.Vector3()
        .crossVectors(shoulderDir, upDir)
        .normalize()

      const matrix = new THREE.Matrix4()
      matrix.makeBasis(shoulderDir, upDir, forwardDir)

      const quaternion = new THREE.Quaternion()
      quaternion.setFromRotationMatrix(matrix)
      torso.quaternion.copy(quaternion)
    }
  }

  // 머리 업데이트
  private updateHead(pose: TransformedPose): void {
    const head = this.parts.get("head")
    if (!head) return

    const leftShoulder = pose.joints.get(11)
    const rightShoulder = pose.joints.get(12)

    if (leftShoulder && rightShoulder) {
      // 어깨 중심에서 위로 오프셋
      const shoulderCenter = new THREE.Vector3()
        .addVectors(leftShoulder, rightShoulder)
        .multiplyScalar(0.5)

      head.position.copy(shoulderCenter)
      head.position.y += 0.35  // 머리 높이 오프셋
    }
  }

  // 팔다리 업데이트
  private updateLimbs(pose: TransformedPose): void {
    const limbParts: BodyPartName[] = [
      "leftUpperArm", "leftLowerArm",
      "rightUpperArm", "rightLowerArm",
      "leftUpperLeg", "leftLowerLeg",
      "rightUpperLeg", "rightLowerLeg",
    ]

    for (const partName of limbParts) {
      const mesh = this.parts.get(partName)
      const connection = LIMB_CONNECTIONS[partName]

      if (!mesh || !connection) continue

      const [startIdx, endIdx] = connection
      const startJoint = pose.joints.get(startIdx)
      const endJoint = pose.joints.get(endIdx)

      if (startJoint && endJoint) {
        // 중간 지점에 위치
        const midpoint = new THREE.Vector3()
          .addVectors(startJoint, endJoint)
          .multiplyScalar(0.5)
        mesh.position.copy(midpoint)

        // 방향 계산
        const direction = new THREE.Vector3()
          .subVectors(endJoint, startJoint)
          .normalize()

        // 실린더는 기본적으로 Y축 방향이므로, Y축에서 direction으로 회전
        const quaternion = new THREE.Quaternion()
        quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction)
        mesh.quaternion.copy(quaternion)

        // 길이 조절 (선택적)
        const length = startJoint.distanceTo(endJoint)
        const def = BODY_PART_DEFS[partName]
        if (def.geometry === "cylinder") {
          mesh.scale.y = length / def.size[1]
        }
      }
    }
  }

  // 리소스 정리
  dispose(): void {
    this.parts.forEach((mesh) => {
      mesh.geometry.dispose()
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose())
      } else {
        mesh.material.dispose()
      }
    })

    this.joints.forEach((mesh) => {
      mesh.geometry.dispose()
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose())
      } else {
        mesh.material.dispose()
      }
    })

    this.parts.clear()
    this.joints.clear()
  }
}
