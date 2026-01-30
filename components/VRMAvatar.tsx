"use client"

import { useRef, useEffect, useState, MutableRefObject, memo } from "react"
import * as THREE from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { VRMLoaderPlugin, VRM, VRMHumanBoneName } from "@pixiv/three-vrm"
import * as Kalidokit from "kalidokit"

// 기존 Landmark 타입 + worldLandmarks 추가
interface Landmark {
  x: number
  y: number
  z: number
  visibility?: number
}

interface PoseData {
  landmarks: Landmark[]
  worldLandmarks?: Landmark[]  // 3D 좌표 (Kalidokit에 필요)
}

interface VRMAvatarProps {
  landmarksRef: MutableRefObject<Landmark[] | null>
  worldLandmarksRef?: MutableRefObject<Landmark[] | null>  // 3D 좌표 ref
  className?: string
  vrmUrl?: string
}

const LERP_AMOUNT = 0.3

// Kalidokit 회전을 VRM에 적용하는 헬퍼 함수 (교수님 코드)
function rigRotation(
  vrm: VRM,
  boneName: VRMHumanBoneName,
  rotation: { x: number; y: number; z: number } | null | undefined,
  dampener = 1,
  lerpAmount = 0.3
) {
  if (!rotation) return

  const bone = vrm.humanoid?.getNormalizedBoneNode(boneName)
  if (!bone) return

  // Kalidokit → VRM 좌표계 변환
  const targetQuaternion = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      rotation.x * -1,  // X축 반전
      rotation.y,       // Y축 유지
      rotation.z * -1   // Z축 반전 (거울 모드)
    )
  )

  bone.quaternion.slerp(targetQuaternion, lerpAmount * dampener)
}

function VRMAvatarInner({
  landmarksRef,
  worldLandmarksRef,
  className = "",
  vrmUrl = "/models/paladin.vrm",
}: VRMAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const vrmRef = useRef<VRM | null>(null)
  const clockRef = useRef<THREE.Clock>(new THREE.Clock())
  const animationFrameRef = useRef<number | null>(null)
  const isInitializedRef = useRef(false)
  const frameCountRef = useRef(0)

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [debugInfo, setDebugInfo] = useState({ mode: "로딩", fps: 0 })

  useEffect(() => {
    if (!containerRef.current) return
    if (isInitializedRef.current) return
    isInitializedRef.current = true

    const container = containerRef.current
    const width = container.clientWidth || 400
    const height = container.clientHeight || 600

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1a2e)
    sceneRef.current = scene

    // Camera
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100)
    camera.position.set(0, 1.0, 4)
    camera.lookAt(0, 1, 0)
    cameraRef.current = camera

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.style.position = "absolute"
    renderer.domElement.style.inset = "0"
    renderer.domElement.style.width = "100%"
    renderer.domElement.style.height = "100%"
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 1.5))
    const mainLight = new THREE.DirectionalLight(0xffffff, 1.5)
    mainLight.position.set(2, 3, 2)
    scene.add(mainLight)

    // Grid
    const grid = new THREE.GridHelper(4, 20, 0x444466, 0x333344)
    scene.add(grid)

    // VRM Loader
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))

    loader.load(
      vrmUrl,
      (gltf) => {
        const vrm = gltf.userData.vrm as VRM
        if (!vrm) {
          setLoadError("VRM 데이터 없음")
          setIsLoading(false)
          return
        }

        console.log("[VRMAvatar] ✅ VRM 로드 완료!")

        // 바닥 메시 숨기기
        vrm.scene.traverse((child) => {
          const mesh = child as THREE.Mesh
          if (mesh.isMesh) {
            const name = mesh.name.toLowerCase()
            if (name.includes('plane') || name.includes('ground') || name.includes('floor')) {
              mesh.visible = false
            }
          }
        })

        scene.add(vrm.scene)
        vrmRef.current = vrm
        setIsLoading(false)
      },
      undefined,
      (error) => {
        console.error("[VRMAvatar] 로드 실패:", error)
        setLoadError("VRM 로드 실패")
        setIsLoading(false)
      }
    )

    // Animation Loop
    let lastTime = performance.now()
    let fpsCounter = 0
    let lastFpsUpdate = 0

    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate)
      frameCountRef.current++
      const now = performance.now()
      const delta = (now - lastTime) / 1000
      lastTime = now

      // FPS 계산
      fpsCounter++
      if (now - lastFpsUpdate > 1000) {
        setDebugInfo(prev => ({ ...prev, fps: fpsCounter }))
        fpsCounter = 0
        lastFpsUpdate = now
      }

      const vrm = vrmRef.current
      const landmarks = landmarksRef.current
      const worldLandmarks = worldLandmarksRef?.current

      if (vrm && landmarks && landmarks.length >= 33) {
        // ★★★ Kalidokit으로 자동 계산 ★★★
        if (worldLandmarks && worldLandmarks.length >= 33) {
          // 3D 좌표가 있으면 Kalidokit 사용 (정확도 높음)
          try {
            const riggedPose = Kalidokit.Pose.solve(
              worldLandmarks,  // 3D world coordinates
              landmarks,       // 2D screen coordinates
              {
                runtime: "mediapipe",
                imageSize: { width: 640, height: 480 },
                enableLegs: true,
              }
            )

            if (riggedPose) {
              // 상체
              rigRotation(vrm, VRMHumanBoneName.Hips, riggedPose.Hips?.rotation)
              rigRotation(vrm, VRMHumanBoneName.Spine, riggedPose.Spine)
              rigRotation(vrm, VRMHumanBoneName.Chest, riggedPose.Chest)

              // 왼팔
              rigRotation(vrm, VRMHumanBoneName.LeftUpperArm, riggedPose.LeftUpperArm)
              rigRotation(vrm, VRMHumanBoneName.LeftLowerArm, riggedPose.LeftLowerArm)
              rigRotation(vrm, VRMHumanBoneName.LeftHand, riggedPose.LeftHand)

              // 오른팔
              rigRotation(vrm, VRMHumanBoneName.RightUpperArm, riggedPose.RightUpperArm)
              rigRotation(vrm, VRMHumanBoneName.RightLowerArm, riggedPose.RightLowerArm)
              rigRotation(vrm, VRMHumanBoneName.RightHand, riggedPose.RightHand)

              // 다리 (visibility 체크)
              const leftHipVis = (landmarks[23] as any)?.visibility ?? 0
              const rightHipVis = (landmarks[24] as any)?.visibility ?? 0
              const leftKneeVis = (landmarks[25] as any)?.visibility ?? 0
              const rightKneeVis = (landmarks[26] as any)?.visibility ?? 0

              if (leftHipVis > 0.5 && leftKneeVis > 0.5) {
                rigRotation(vrm, VRMHumanBoneName.LeftUpperLeg, riggedPose.LeftUpperLeg)
                rigRotation(vrm, VRMHumanBoneName.LeftLowerLeg, riggedPose.LeftLowerLeg)
              }

              if (rightHipVis > 0.5 && rightKneeVis > 0.5) {
                rigRotation(vrm, VRMHumanBoneName.RightUpperLeg, riggedPose.RightUpperLeg)
                rigRotation(vrm, VRMHumanBoneName.RightLowerLeg, riggedPose.RightLowerLeg)
              }

              if (frameCountRef.current % 60 === 0) {
                setDebugInfo(prev => ({ ...prev, mode: "🎯 Kalidokit (3D)" }))
              }
            }
          } catch (error) {
            console.error("[VRMAvatar] Kalidokit error:", error)
          }
        } else {
          // 2D만 있으면 2D 모드로 폴백
          try {
            // Kalidokit은 worldLandmarks 없이도 landmarks만으로 동작 가능
            const riggedPose = Kalidokit.Pose.solve(
              landmarks,   // 2D를 3D처럼 사용
              landmarks,
              {
                runtime: "mediapipe",
                imageSize: { width: 640, height: 480 },
                enableLegs: true,
              }
            )

            if (riggedPose) {
              rigRotation(vrm, VRMHumanBoneName.LeftUpperArm, riggedPose.LeftUpperArm)
              rigRotation(vrm, VRMHumanBoneName.LeftLowerArm, riggedPose.LeftLowerArm)
              rigRotation(vrm, VRMHumanBoneName.RightUpperArm, riggedPose.RightUpperArm)
              rigRotation(vrm, VRMHumanBoneName.RightLowerArm, riggedPose.RightLowerArm)

              if (frameCountRef.current % 60 === 0) {
                setDebugInfo(prev => ({ ...prev, mode: "🎯 Kalidokit (2D)" }))
              }
            }
          } catch (error) {
            console.error("[VRMAvatar] Kalidokit 2D error:", error)
          }
        }

        // VRM 업데이트 (스프링본 등) - 뼈대 리셋 문제로 비활성화
        // vrm.update(delta)
      } else if (vrm) {
        // 포즈 없음 - 테스트 모드
        const t = frameCountRef.current * 0.02
        const angle = Math.sin(t) * 0.3

        const leftArm = vrm.humanoid?.getNormalizedBoneNode(VRMHumanBoneName.LeftUpperArm)
        const rightArm = vrm.humanoid?.getNormalizedBoneNode(VRMHumanBoneName.RightUpperArm)

        if (leftArm) {
          leftArm.rotation.z = angle
        }
        if (rightArm) {
          rightArm.rotation.z = -angle
        }

        // vrm.update(delta)

        if (frameCountRef.current % 60 === 0) {
          setDebugInfo(prev => ({ ...prev, mode: "🔄 테스트" }))
        }
      }

      renderer.render(scene, camera)
    }
    animate()

    // Resize handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return
      const w = containerRef.current.clientWidth
      const h = containerRef.current.clientHeight
      if (w > 0 && h > 0) {
        rendererRef.current.setSize(w, h)
        cameraRef.current.aspect = w / h
        cameraRef.current.updateProjectionMatrix()
      }
    }
    window.addEventListener("resize", handleResize)

    return () => {
      window.removeEventListener("resize", handleResize)
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
      if (rendererRef.current && container) {
        rendererRef.current.dispose()
        try { container.removeChild(rendererRef.current.domElement) } catch {}
      }
      vrmRef.current = null
      isInitializedRef.current = false
    }
  }, [vrmUrl])

  return (
    <div
      ref={containerRef}
      className={`relative ${className}`}
      style={{ minWidth: 100, minHeight: 100 }}
    >
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900/80 z-10">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-purple-500 mx-auto mb-3" />
            <p className="text-white text-sm">VRM 로딩 중...</p>
          </div>
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900/80 z-10">
          <p className="text-red-500">{loadError}</p>
        </div>
      )}

      {/* 디버그 패널 */}
      <div className="absolute top-2 left-2 z-20 bg-black/80 text-white text-xs p-2 rounded font-mono">
        <div>{debugInfo.mode}</div>
        <div>FPS: {debugInfo.fps}</div>
      </div>
    </div>
  )
}

const VRMAvatar = memo(VRMAvatarInner)
export default VRMAvatar
