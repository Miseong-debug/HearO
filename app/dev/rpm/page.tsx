"use client"

import { useEffect, useRef, useState } from "react"
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision"
import * as THREE from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"

type Landmark = { x: number; y: number; z: number; visibility?: number }

// Ready Player Me GLB URL
const GLB_URL = "https://models.readyplayer.me/64bfa15f0e72c63d7c3934a6.glb"

export default function RPMDevPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const landmarkerRef = useRef<PoseLandmarker | null>(null)
  const landmarksRef = useRef<Landmark[] | null>(null)

  // 뼈대 참조
  const bonesRef = useRef<{
    leftArm: THREE.Bone | null
    rightArm: THREE.Bone | null
    leftForeArm: THREE.Bone | null
    rightForeArm: THREE.Bone | null
    spine: THREE.Bone | null
  }>({
    leftArm: null,
    rightArm: null,
    leftForeArm: null,
    rightForeArm: null,
    spine: null
  })

  const [status, setStatus] = useState({
    camera: false,
    mediapipe: false,
    model: false
  })
  const [isTracking, setIsTracking] = useState(false)
  const [fps, setFps] = useState(0)
  const [debug, setDebug] = useState({ leftZ: 0, rightZ: 0, bonesFound: 0 })

  const frameCountRef = useRef(0)
  const lastFpsTimeRef = useRef(Date.now())

  // MediaPipe 초기화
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
        console.log("[RPM] MediaPipe 초기화 완료")
      } catch (e) {
        console.error("[RPM] MediaPipe 초기화 실패:", e)
      }
    }
    init()
  }, [])

  // 카메라 시작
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
          console.log("[RPM] 카메라 시작 완료")
        }
      } catch (e) {
        console.error("[RPM] 카메라 시작 실패:", e)
      }
    }
    startCamera()
  }, [])

  // Three.js + GLB 모델
  useEffect(() => {
    if (!containerRef.current) return

    const container = containerRef.current
    const width = container.clientWidth || 640
    const height = container.clientHeight || 480

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1a2e)

    // Camera
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 1000)
    camera.position.set(0, 1.0, 3)
    camera.lookAt(0, 1, 0)

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(renderer.domElement)

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 1.0))
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5)
    dirLight.position.set(2, 3, 2)
    scene.add(dirLight)
    const backLight = new THREE.DirectionalLight(0xffffff, 0.5)
    backLight.position.set(-2, 2, -2)
    scene.add(backLight)

    // Grid
    scene.add(new THREE.GridHelper(4, 20, 0x444444, 0x333333))

    // GLB 로더
    const loader = new GLTFLoader()
    console.log("[RPM] GLB 로딩 시작:", GLB_URL)

    loader.load(
      GLB_URL,
      (gltf) => {
        console.log("[RPM] GLB 로드 완료!")
        const model = gltf.scene

        // 크기/위치 조정
        model.position.set(0, 0, 0)
        model.scale.set(1, 1, 1)

        // 뼈대 찾기
        const allBones: string[] = []
        let foundCount = 0

        model.traverse((child) => {
          if ((child as THREE.Bone).isBone) {
            const bone = child as THREE.Bone
            allBones.push(bone.name)

            // Ready Player Me 표준 뼈대 이름
            if (bone.name === "LeftArm") {
              bonesRef.current.leftArm = bone
              foundCount++
              console.log("[RPM] ✓ LeftArm 발견")
            }
            if (bone.name === "RightArm") {
              bonesRef.current.rightArm = bone
              foundCount++
              console.log("[RPM] ✓ RightArm 발견")
            }
            if (bone.name === "LeftForeArm") {
              bonesRef.current.leftForeArm = bone
              foundCount++
              console.log("[RPM] ✓ LeftForeArm 발견")
            }
            if (bone.name === "RightForeArm") {
              bonesRef.current.rightForeArm = bone
              foundCount++
              console.log("[RPM] ✓ RightForeArm 발견")
            }
            if (bone.name === "Spine") {
              bonesRef.current.spine = bone
              foundCount++
            }
          }
        })

        console.log("[RPM] 전체 뼈대 목록:", allBones)
        console.log("[RPM] 찾은 뼈대 수:", foundCount)

        setDebug(prev => ({ ...prev, bonesFound: foundCount }))

        scene.add(model)
        setStatus(s => ({ ...s, model: true }))
      },
      (progress) => {
        if (progress.total) {
          console.log(`[RPM] 로딩: ${((progress.loaded / progress.total) * 100).toFixed(0)}%`)
        }
      },
      (error) => {
        console.error("[RPM] GLB 로드 실패:", error)
      }
    )

    // 애니메이션 루프
    let frame = 0

    const animate = () => {
      requestAnimationFrame(animate)
      frame++

      const bones = bonesRef.current
      const lm = landmarksRef.current

      // ★★★ MediaPipe 랜드마크로 팔 회전 ★★★
      if (lm && lm.length >= 33 && bones.leftArm && bones.rightArm) {
        // 왼팔 각도 (어깨11 → 팔꿈치13)
        const leftAngle = Math.atan2(
          lm[13].y - lm[11].y,
          lm[13].x - lm[11].x
        )

        // 오른팔 각도 (어깨12 → 팔꿈치14)
        const rightAngle = Math.atan2(
          lm[14].y - lm[12].y,
          lm[14].x - lm[12].x
        )

        // Ready Player Me: T-pose에서 팔이 옆으로 뻗어 있음
        // 카메라 미러링 고려하여 Z축 회전 적용
        bones.leftArm.rotation.z = -(leftAngle + Math.PI / 2)
        bones.rightArm.rotation.z = (rightAngle + Math.PI / 2)

        // 전완 (팔꿈치 굽힘)
        if (bones.leftForeArm && bones.rightForeArm) {
          const leftElbowAngle = Math.atan2(
            lm[15].y - lm[13].y,
            lm[15].x - lm[13].x
          )
          const rightElbowAngle = Math.atan2(
            lm[16].y - lm[14].y,
            lm[16].x - lm[14].x
          )

          bones.leftForeArm.rotation.z = -(leftElbowAngle - leftAngle) * 0.7
          bones.rightForeArm.rotation.z = (rightElbowAngle - rightAngle) * 0.7
        }

        // 디버그 업데이트
        if (frame % 30 === 0) {
          setDebug(prev => ({
            ...prev,
            leftZ: Math.round(leftAngle * 180 / Math.PI),
            rightZ: Math.round(rightAngle * 180 / Math.PI)
          }))
        }
      }
      // 테스트 모드: 랜드마크 없을 때 자동 스윙
      else if (bones.leftArm && bones.rightArm) {
        const swing = Math.sin(frame * 0.03) * 0.8
        bones.leftArm.rotation.z = swing
        bones.rightArm.rotation.z = -swing

        if (frame % 60 === 0) {
          console.log(`[RPM Test] swing: ${(swing * 180 / Math.PI).toFixed(0)}°`)
        }
      }

      renderer.render(scene, camera)
    }
    animate()

    // Resize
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
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  // 포즈 감지 루프
  useEffect(() => {
    if (!status.camera || !status.mediapipe) return

    let running = true

    function detect() {
      if (!running) return

      const video = videoRef.current
      const canvas = canvasRef.current
      const landmarker = landmarkerRef.current

      if (video && canvas && landmarker && video.readyState >= 2) {
        const result = landmarker.detectForVideo(video, performance.now())
        const landmarks = result?.landmarks?.[0] as Landmark[] | undefined

        // FPS
        frameCountRef.current++
        const now = Date.now()
        if (now - lastFpsTimeRef.current >= 1000) {
          setFps(frameCountRef.current)
          frameCountRef.current = 0
          lastFpsTimeRef.current = now
        }

        // 캔버스
        const ctx = canvas.getContext("2d")!
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        if (landmarks && landmarks.length >= 33) {
          setIsTracking(true)
          landmarksRef.current = landmarks
          drawSkeleton(ctx, landmarks, canvas.width, canvas.height)
        } else {
          setIsTracking(false)
          landmarksRef.current = null
        }
      }

      requestAnimationFrame(detect)
    }

    detect()
    return () => { running = false }
  }, [status.camera, status.mediapipe])

  // 스켈레톤 그리기
  const drawSkeleton = (ctx: CanvasRenderingContext2D, landmarks: Landmark[], w: number, h: number) => {
    const connections = [
      [11, 13], [13, 15], [12, 14], [14, 16],
      [11, 12], [11, 23], [12, 24], [23, 24],
      [23, 25], [25, 27], [24, 26], [26, 28],
    ]

    ctx.strokeStyle = "#22c55e"
    ctx.lineWidth = 3
    connections.forEach(([a, b]) => {
      if (landmarks[a] && landmarks[b]) {
        ctx.beginPath()
        ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h)
        ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h)
        ctx.stroke()
      }
    })

    const keyPoints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
    keyPoints.forEach(i => {
      if (landmarks[i]) {
        ctx.beginPath()
        ctx.arc(landmarks[i].x * w, landmarks[i].y * h, 5, 0, Math.PI * 2)
        ctx.fillStyle = "#fff"
        ctx.fill()
      }
    })
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Ready Player Me 아바타 테스트</h1>
        <div className="flex gap-2 text-sm">
          <span className={`px-2 py-1 rounded ${status.camera ? "bg-green-600" : "bg-red-600"}`}>
            Camera {status.camera ? "OK" : "..."}
          </span>
          <span className={`px-2 py-1 rounded ${status.mediapipe ? "bg-green-600" : "bg-red-600"}`}>
            MediaPipe {status.mediapipe ? "OK" : "..."}
          </span>
          <span className={`px-2 py-1 rounded ${status.model ? "bg-green-600" : "bg-yellow-600"}`}>
            Model {status.model ? "OK" : "로딩..."}
          </span>
          <span className={`px-2 py-1 rounded ${isTracking ? "bg-green-600" : "bg-yellow-600"}`}>
            {isTracking ? "추적 중" : "대기"}
          </span>
          <span className="px-2 py-1 rounded bg-blue-600">{fps} FPS</span>
        </div>
      </div>

      {/* 메인 */}
      <div className="grid grid-cols-2 gap-4">
        {/* 웹캠 */}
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

        {/* 3D 모델 */}
        <div className="bg-gray-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-700 flex justify-between items-center">
            <span className="text-sm font-medium">Ready Player Me 아바타</span>
            <span className={`text-xs px-2 py-1 rounded ${isTracking ? "bg-green-600" : "bg-yellow-600"}`}>
              {isTracking ? "실시간 반영" : "테스트 모드"}
            </span>
          </div>
          <div ref={containerRef} style={{ width: "100%", height: 480 }} className="relative">
            <div className="absolute top-2 left-2 z-10 bg-black/80 text-white text-xs p-2 rounded font-mono">
              <div>뼈대: {debug.bonesFound}개</div>
              <div>왼팔: {debug.leftZ}°</div>
              <div>오른팔: {debug.rightZ}°</div>
            </div>
          </div>
        </div>
      </div>

      {/* 설명 */}
      <div className="mt-4 bg-gray-800 rounded-xl p-4">
        <h3 className="font-bold mb-2">Ready Player Me GLB</h3>
        <div className="text-sm text-gray-400">
          <p>표준 뼈대: LeftArm, RightArm, LeftForeArm, RightForeArm</p>
          <p>포즈 없으면 자동 스윙 테스트, 포즈 감지되면 실시간 반영</p>
        </div>
      </div>
    </div>
  )
}
