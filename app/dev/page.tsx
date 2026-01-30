"use client"

import { useEffect, useRef, useState } from "react"
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision"
import * as THREE from "three"

// ===========================================
// 타입
// ===========================================
type Landmark = { x: number; y: number; z: number; visibility?: number }

// ===========================================
// 벡터 기반 회전 계산 (Kalidokit 대신 직접 구현)
// ===========================================
function landmarkToVector(lm: Landmark): THREE.Vector3 {
  // MediaPipe: x(오른쪽+), y(아래+), z(카메라 방향+)
  // Three.js: x(오른쪽+), y(위+), z(카메라 방향+)
  return new THREE.Vector3(
    (lm.x - 0.5) * 2,  // 중앙 기준 -1~1
    -(lm.y - 0.5) * 2, // Y축 반전
    -lm.z * 2          // Z축 반전
  )
}

// 두 랜드마크 사이의 방향으로 회전 계산
function calcRotationFromLandmarks(
  from: Landmark,
  to: Landmark,
  defaultDir: THREE.Vector3 = new THREE.Vector3(0, -1, 0) // 기본: 아래 방향
): THREE.Quaternion {
  const fromVec = landmarkToVector(from)
  const toVec = landmarkToVector(to)

  // 방향 벡터 계산
  const direction = toVec.clone().sub(fromVec).normalize()

  // 기본 방향에서 현재 방향으로의 회전
  const quaternion = new THREE.Quaternion()
  quaternion.setFromUnitVectors(defaultDir, direction)

  return quaternion
}

// 스무딩 적용
function lerpQuaternion(
  current: THREE.Quaternion,
  target: THREE.Quaternion,
  factor: number = 0.3
): void {
  current.slerp(target, factor)
}

// ===========================================
// 메인 컴포넌트
// ===========================================
export default function DevPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const threeContainerRef = useRef<HTMLDivElement>(null)
  const landmarkerRef = useRef<PoseLandmarker | null>(null)
  const partsRef = useRef<{
    root: THREE.Object3D
    spine: THREE.Object3D
    leftUpperArm: THREE.Object3D
    leftLowerArm: THREE.Object3D
    rightUpperArm: THREE.Object3D
    rightLowerArm: THREE.Object3D
    leftUpperLeg: THREE.Object3D
    leftLowerLeg: THREE.Object3D
    rightUpperLeg: THREE.Object3D
    rightLowerLeg: THREE.Object3D
  } | null>(null)

  const [status, setStatus] = useState({ camera: false, mediapipe: false })
  const [isTracking, setIsTracking] = useState(false)
  const [debugInfo, setDebugInfo] = useState({
    fps: 0,
    landmarks: 0,
  })
  const lastLogTimeRef = useRef(0)
  const frameCountRef = useRef(0)
  const lastFpsTimeRef = useRef(Date.now())

  // ===========================================
  // 1. MediaPipe 초기화
  // ===========================================
  useEffect(() => {
    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        )
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        })
        landmarkerRef.current = landmarker
        setStatus(s => ({ ...s, mediapipe: true }))
        console.log("MediaPipe 초기화 완료")
      } catch (e) {
        console.error("MediaPipe 초기화 실패:", e)
      }
    }
    init()
  }, [])

  // ===========================================
  // 2. 카메라 시작
  // ===========================================
  useEffect(() => {
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 }
        })
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
          setStatus(s => ({ ...s, camera: true }))
          console.log("카메라 시작 완료")
        }
      } catch (e) {
        console.error("카메라 시작 실패:", e)
      }
    }
    startCamera()
  }, [])

  // ===========================================
  // 3. Three.js 씬 생성
  // ===========================================
  useEffect(() => {
    if (!threeContainerRef.current) return

    const container = threeContainerRef.current
    const width = container.clientWidth
    const height = container.clientHeight

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1a2e)

    // Camera
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100)
    camera.position.set(0, 1, 3)
    camera.lookAt(0, 1, 0)

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.appendChild(renderer.domElement)

    // Light
    scene.add(new THREE.AmbientLight(0xffffff, 0.6))
    const light = new THREE.DirectionalLight(0xffffff, 1)
    light.position.set(2, 3, 2)
    scene.add(light)

    // Grid
    scene.add(new THREE.GridHelper(4, 10, 0x444466, 0x333344))

    // ===========================================
    // 스틱맨 생성 (계층 구조 - 회전 피봇 기반)
    // ===========================================
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4488ff })
    const jointMat = new THREE.MeshStandardMaterial({ color: 0xff6644 })
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffcc99 })

    // 루트 (전체 이동용)
    const root = new THREE.Object3D()
    root.position.y = 1
    scene.add(root)

    // 척추/몸통
    const spine = new THREE.Object3D()
    root.add(spine)

    const torsoMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.5, 0.2),
      bodyMat
    )
    torsoMesh.position.y = 0.25
    spine.add(torsoMesh)

    // 머리
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12), headMat)
    head.position.y = 0.65
    spine.add(head)

    // === 왼팔 ===
    const leftUpperArm = new THREE.Object3D()
    leftUpperArm.position.set(-0.22, 0.45, 0)
    spine.add(leftUpperArm)

    const leftUpperArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.28),
      bodyMat
    )
    leftUpperArmMesh.position.y = -0.14
    leftUpperArm.add(leftUpperArmMesh)

    const leftElbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.035), jointMat)
    leftElbowJoint.position.y = -0.28
    leftUpperArm.add(leftElbowJoint)

    const leftLowerArm = new THREE.Object3D()
    leftLowerArm.position.y = -0.28
    leftUpperArm.add(leftLowerArm)

    const leftLowerArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.025, 0.26),
      bodyMat
    )
    leftLowerArmMesh.position.y = -0.13
    leftLowerArm.add(leftLowerArmMesh)

    // === 오른팔 ===
    const rightUpperArm = new THREE.Object3D()
    rightUpperArm.position.set(0.22, 0.45, 0)
    spine.add(rightUpperArm)

    const rightUpperArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.28),
      bodyMat
    )
    rightUpperArmMesh.position.y = -0.14
    rightUpperArm.add(rightUpperArmMesh)

    const rightElbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.035), jointMat)
    rightElbowJoint.position.y = -0.28
    rightUpperArm.add(rightElbowJoint)

    const rightLowerArm = new THREE.Object3D()
    rightLowerArm.position.y = -0.28
    rightUpperArm.add(rightLowerArm)

    const rightLowerArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.025, 0.26),
      bodyMat
    )
    rightLowerArmMesh.position.y = -0.13
    rightLowerArm.add(rightLowerArmMesh)

    // === 왼다리 ===
    const leftUpperLeg = new THREE.Object3D()
    leftUpperLeg.position.set(-0.1, 0, 0)
    root.add(leftUpperLeg)

    const leftUpperLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.045, 0.4),
      bodyMat
    )
    leftUpperLegMesh.position.y = -0.2
    leftUpperLeg.add(leftUpperLegMesh)

    const leftKneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.04), jointMat)
    leftKneeJoint.position.y = -0.4
    leftUpperLeg.add(leftKneeJoint)

    const leftLowerLeg = new THREE.Object3D()
    leftLowerLeg.position.y = -0.4
    leftUpperLeg.add(leftLowerLeg)

    const leftLowerLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.4),
      bodyMat
    )
    leftLowerLegMesh.position.y = -0.2
    leftLowerLeg.add(leftLowerLegMesh)

    // === 오른다리 ===
    const rightUpperLeg = new THREE.Object3D()
    rightUpperLeg.position.set(0.1, 0, 0)
    root.add(rightUpperLeg)

    const rightUpperLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.045, 0.4),
      bodyMat
    )
    rightUpperLegMesh.position.y = -0.2
    rightUpperLeg.add(rightUpperLegMesh)

    const rightKneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.04), jointMat)
    rightKneeJoint.position.y = -0.4
    rightUpperLeg.add(rightKneeJoint)

    const rightLowerLeg = new THREE.Object3D()
    rightLowerLeg.position.y = -0.4
    rightUpperLeg.add(rightLowerLeg)

    const rightLowerLegMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.4),
      bodyMat
    )
    rightLowerLegMesh.position.y = -0.2
    rightLowerLeg.add(rightLowerLegMesh)

    // Refs 저장
    partsRef.current = {
      root,
      spine,
      leftUpperArm,
      leftLowerArm,
      rightUpperArm,
      rightLowerArm,
      leftUpperLeg,
      leftLowerLeg,
      rightUpperLeg,
      rightLowerLeg,
    }

    // 애니메이션 루프
    function animate() {
      requestAnimationFrame(animate)
      renderer.render(scene, camera)
    }
    animate()

    // 리사이즈
    const handleResize = () => {
      const w = container.clientWidth
      const h = container.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    window.addEventListener("resize", handleResize)

    return () => {
      window.removeEventListener("resize", handleResize)
      renderer.dispose()
      container.removeChild(renderer.domElement)
    }
  }, [])

  // ===========================================
  // 4. 포즈 감지 + 직접 회전 계산
  // ===========================================
  useEffect(() => {
    if (!status.camera || !status.mediapipe) return

    let running = true

    // MediaPipe 랜드마크 인덱스
    const LANDMARKS = {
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

    function detect() {
      if (!running) return

      const video = videoRef.current
      const canvas = canvasRef.current
      const landmarker = landmarkerRef.current
      const parts = partsRef.current

      if (video && canvas && landmarker && video.readyState >= 2) {
        // 포즈 감지
        const result = landmarker.detectForVideo(video, performance.now())
        const landmarks = result?.landmarks?.[0] as Landmark[] | undefined

        // 캔버스 그리기
        const ctx = canvas.getContext("2d")!
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        // FPS 계산
        frameCountRef.current++
        const now = Date.now()
        if (now - lastFpsTimeRef.current >= 1000) {
          setDebugInfo(prev => ({
            ...prev,
            fps: frameCountRef.current,
          }))
          frameCountRef.current = 0
          lastFpsTimeRef.current = now
        }

        if (landmarks && landmarks.length >= 33) {
          setIsTracking(true)
          setDebugInfo(prev => ({ ...prev, landmarks: landmarks.length }))

          // 디버그 로그 (1초에 한 번)
          const shouldLog = now - lastLogTimeRef.current > 2000
          if (shouldLog) {
            lastLogTimeRef.current = now
            console.log("=== 포즈 감지 ===")
            console.log("왼쪽 어깨:", landmarks[11])
            console.log("왼쪽 팔꿈치:", landmarks[13])
          }

          // 스켈레톤 그리기
          const connections = [
            [11, 13], [13, 15], [12, 14], [14, 16],
            [11, 12], [11, 23], [12, 24], [23, 24],
            [23, 25], [25, 27], [24, 26], [26, 28],
          ]
          ctx.strokeStyle = "#3b82f6"
          ctx.lineWidth = 3
          connections.forEach(([a, b]) => {
            if (landmarks[a] && landmarks[b]) {
              ctx.beginPath()
              ctx.moveTo(landmarks[a].x * 640, landmarks[a].y * 480)
              ctx.lineTo(landmarks[b].x * 640, landmarks[b].y * 480)
              ctx.stroke()
            }
          })

          // 관절점
          const keyPoints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
          keyPoints.forEach(i => {
            if (landmarks[i]) {
              ctx.beginPath()
              ctx.arc(landmarks[i].x * 640, landmarks[i].y * 480, 5, 0, Math.PI * 2)
              ctx.fillStyle = "#fff"
              ctx.fill()
            }
          })

          // ===========================================
          // 3D 캐릭터에 포즈 적용 (직접 계산)
          // ===========================================
          if (parts) {
            const L = LANDMARKS

            // 왼쪽 위팔: 어깨 → 팔꿈치 방향
            if (landmarks[L.LEFT_SHOULDER] && landmarks[L.LEFT_ELBOW]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.LEFT_SHOULDER],
                landmarks[L.LEFT_ELBOW]
              )
              lerpQuaternion(parts.leftUpperArm.quaternion, targetQuat, 0.3)
            }

            // 왼쪽 아래팔: 팔꿈치 → 손목 방향
            if (landmarks[L.LEFT_ELBOW] && landmarks[L.LEFT_WRIST]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.LEFT_ELBOW],
                landmarks[L.LEFT_WRIST]
              )
              lerpQuaternion(parts.leftLowerArm.quaternion, targetQuat, 0.3)
            }

            // 오른쪽 위팔: 어깨 → 팔꿈치 방향
            if (landmarks[L.RIGHT_SHOULDER] && landmarks[L.RIGHT_ELBOW]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.RIGHT_SHOULDER],
                landmarks[L.RIGHT_ELBOW]
              )
              lerpQuaternion(parts.rightUpperArm.quaternion, targetQuat, 0.3)
            }

            // 오른쪽 아래팔: 팔꿈치 → 손목 방향
            if (landmarks[L.RIGHT_ELBOW] && landmarks[L.RIGHT_WRIST]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.RIGHT_ELBOW],
                landmarks[L.RIGHT_WRIST]
              )
              lerpQuaternion(parts.rightLowerArm.quaternion, targetQuat, 0.3)
            }

            // 왼쪽 위다리: 엉덩이 → 무릎 방향
            if (landmarks[L.LEFT_HIP] && landmarks[L.LEFT_KNEE]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.LEFT_HIP],
                landmarks[L.LEFT_KNEE]
              )
              lerpQuaternion(parts.leftUpperLeg.quaternion, targetQuat, 0.3)
            }

            // 왼쪽 아래다리: 무릎 → 발목 방향
            if (landmarks[L.LEFT_KNEE] && landmarks[L.LEFT_ANKLE]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.LEFT_KNEE],
                landmarks[L.LEFT_ANKLE]
              )
              lerpQuaternion(parts.leftLowerLeg.quaternion, targetQuat, 0.3)
            }

            // 오른쪽 위다리: 엉덩이 → 무릎 방향
            if (landmarks[L.RIGHT_HIP] && landmarks[L.RIGHT_KNEE]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.RIGHT_HIP],
                landmarks[L.RIGHT_KNEE]
              )
              lerpQuaternion(parts.rightUpperLeg.quaternion, targetQuat, 0.3)
            }

            // 오른쪽 아래다리: 무릎 → 발목 방향
            if (landmarks[L.RIGHT_KNEE] && landmarks[L.RIGHT_ANKLE]) {
              const targetQuat = calcRotationFromLandmarks(
                landmarks[L.RIGHT_KNEE],
                landmarks[L.RIGHT_ANKLE]
              )
              lerpQuaternion(parts.rightLowerLeg.quaternion, targetQuat, 0.3)
            }
          }
        } else {
          setIsTracking(false)
        }
      }

      requestAnimationFrame(detect)
    }

    detect()
    return () => { running = false }
  }, [status.camera, status.mediapipe])

  // ===========================================
  // UI
  // ===========================================
  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">🔧 포즈 트래킹 테스트 (직접 계산)</h1>
        <div className="flex gap-2 text-sm">
          <span className={`px-2 py-1 rounded ${status.camera ? "bg-green-600" : "bg-red-600"}`}>
            Camera {status.camera ? "OK" : "..."}
          </span>
          <span className={`px-2 py-1 rounded ${status.mediapipe ? "bg-green-600" : "bg-red-600"}`}>
            MediaPipe {status.mediapipe ? "OK" : "..."}
          </span>
          <span className={`px-2 py-1 rounded ${isTracking ? "bg-green-600" : "bg-yellow-600"}`}>
            Tracking {isTracking ? "ON" : "OFF"}
          </span>
          <span className="px-2 py-1 rounded bg-blue-600">
            FPS: {debugInfo.fps}
          </span>
        </div>
      </div>

      {/* 메인 레이아웃 */}
      <div className="grid grid-cols-2 gap-4">
        {/* 왼쪽: 웹캠 */}
        <div className="bg-gray-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-700 text-sm font-medium">
            웹캠 + MediaPipe
          </div>
          <div className="relative" style={{ width: 640, height: 480 }}>
            <video
              ref={videoRef}
              width={640}
              height={480}
              className="absolute inset-0 scale-x-[-1]"
              playsInline
              muted
            />
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="absolute inset-0 scale-x-[-1]"
            />
          </div>
        </div>

        {/* 오른쪽: 3D 캐릭터 */}
        <div className="bg-gray-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-700 flex justify-between items-center">
            <span className="text-sm font-medium">3D 스틱맨</span>
            <span className={`text-xs px-2 py-1 rounded ${isTracking ? "bg-green-600" : "bg-yellow-600"}`}>
              {isTracking ? "실시간 추적 중" : "대기 중"}
            </span>
          </div>
          <div ref={threeContainerRef} style={{ width: "100%", height: 480 }} />
        </div>
      </div>

      {/* 하단: 디버그 정보 */}
      <div className="mt-4 bg-gray-800 rounded-xl p-4">
        <h3 className="font-bold mb-3">알고리즘 설명</h3>
        <div className="text-sm text-gray-400 space-y-2">
          <p><strong>1. 랜드마크 추출:</strong> MediaPipe가 33개의 신체 랜드마크 좌표 반환</p>
          <p><strong>2. 방향 벡터 계산:</strong> 두 관절 사이의 방향 벡터 계산 (예: 어깨→팔꿈치)</p>
          <p><strong>3. 회전 계산:</strong> 기본 방향(아래)에서 현재 방향으로의 Quaternion 회전 계산</p>
          <p><strong>4. 스무딩:</strong> Slerp로 부드러운 애니메이션 적용</p>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-4 text-xs font-mono">
          <div className="bg-gray-700 rounded p-2">
            <div className="text-cyan-400">랜드마크</div>
            <div>{debugInfo.landmarks}개</div>
          </div>
          <div className="bg-gray-700 rounded p-2">
            <div className="text-green-400">FPS</div>
            <div>{debugInfo.fps}</div>
          </div>
          <div className="bg-gray-700 rounded p-2">
            <div className="text-yellow-400">라이브러리</div>
            <div>없음 (직접 계산)</div>
          </div>
          <div className="bg-gray-700 rounded p-2">
            <div className="text-orange-400">회전 방식</div>
            <div>Quaternion</div>
          </div>
        </div>
      </div>
    </div>
  )
}
