"use client"

import { RefObject, useCallback, useEffect, useRef, useState } from "react"
import { createPoseLandmarker, checkLightingQuality, checkLandmarkQuality, POSE_CONFIG } from "../pose-detector"

// Landmark 타입 정의
export type Landmark = {
  x: number
  y: number
  z: number
  visibility?: number
}

// 포즈 품질 상태
export type PoseQuality = {
  lighting: { isGood: boolean; message: string }
  landmarks: { isGood: boolean; message: string }
  overall: boolean
}

// 스켈레톤 연결 정의 (몸통만 - 얼굴 제외)
const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27],
  [24, 26], [26, 28],
]

const KEY_LANDMARKS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]

export function usePose(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onLandmarksDetected?: (landmarks: Landmark[]) => void,
  onNoLandmarks?: () => void
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const landmarkerRef = useRef<any>(null)
  const landmarksRef = useRef<Landmark[] | null>(null)
  // ★★★ 3D worldLandmarks 추가 ★★★
  const worldLandmarksRef = useRef<Landmark[] | null>(null)

  const [isReady, setIsReady] = useState(false)
  const [quality, setQuality] = useState<PoseQuality>({
    lighting: { isGood: true, message: "" },
    landmarks: { isGood: true, message: "" },
    overall: true,
  })

  const onLandmarksDetectedRef = useRef(onLandmarksDetected)
  const onNoLandmarksRef = useRef(onNoLandmarks)
  useEffect(() => {
    onLandmarksDetectedRef.current = onLandmarksDetected
    onNoLandmarksRef.current = onNoLandmarks
  })

  const prevLandmarksRef = useRef<Landmark[] | null>(null)
  const prevWorldLandmarksRef = useRef<Landmark[] | null>(null)
  const lightingCheckRef = useRef(0)
  const smoothingFactor = 0.7

  // 초기화
  useEffect(() => {
    let mounted = true
    async function init() {
      try {
        const landmarker = await createPoseLandmarker()
        if (mounted) {
          landmarkerRef.current = landmarker
          setIsReady(true)
        }
      } catch (error) {
        console.error("MediaPipe 초기화 실패:", error)
      }
    }
    init()
    return () => { mounted = false }
  }, [])

  const detectPoseRef = useRef<() => void>(() => {})

  const detectPoseImpl = () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const landmarker = landmarkerRef.current

    if (!video || !canvas || !landmarker) return

    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return
    }

    // 조명 체크 (30프레임마다)
    lightingCheckRef.current++
    if (lightingCheckRef.current % 30 === 0) {
      const lightingResult = checkLightingQuality(video)
      setQuality(prev => {
        if (
          prev.lighting.isGood === lightingResult.isGood &&
          prev.lighting.message === lightingResult.message
        ) {
          return prev
        }
        return {
          ...prev,
          lighting: { isGood: lightingResult.isGood, message: lightingResult.message }
        }
      })
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      landmarker.detectForVideo(video, performance.now(), (result: any) => {
        const rawPose: Landmark[] | null = result?.landmarks?.[0] || null
        // ★★★ worldLandmarks 추출 ★★★
        const rawWorldPose: Landmark[] | null = result?.worldLandmarks?.[0] || null

        if (rawPose) {
          // 2D 랜드마크 스무딩
          const prev = prevLandmarksRef.current
          let smoothedPose: Landmark[]

          if (!prev || prev.length !== rawPose.length) {
            smoothedPose = rawPose
          } else {
            smoothedPose = rawPose.map((lm, i) => ({
              x: prev[i].x * smoothingFactor + lm.x * (1 - smoothingFactor),
              y: prev[i].y * smoothingFactor + lm.y * (1 - smoothingFactor),
              z: prev[i].z * smoothingFactor + lm.z * (1 - smoothingFactor),
              visibility: lm.visibility,
            }))
          }
          prevLandmarksRef.current = smoothedPose
          landmarksRef.current = smoothedPose

          // ★★★ 3D worldLandmarks 스무딩 ★★★
          if (rawWorldPose) {
            const prevWorld = prevWorldLandmarksRef.current
            let smoothedWorldPose: Landmark[]

            if (!prevWorld || prevWorld.length !== rawWorldPose.length) {
              smoothedWorldPose = rawWorldPose
            } else {
              smoothedWorldPose = rawWorldPose.map((lm, i) => ({
                x: prevWorld[i].x * smoothingFactor + lm.x * (1 - smoothingFactor),
                y: prevWorld[i].y * smoothingFactor + lm.y * (1 - smoothingFactor),
                z: prevWorld[i].z * smoothingFactor + lm.z * (1 - smoothingFactor),
                visibility: lm.visibility,
              }))
            }
            prevWorldLandmarksRef.current = smoothedWorldPose
            worldLandmarksRef.current = smoothedWorldPose
          }

          onLandmarksDetectedRef.current?.(smoothedPose)

          const landmarkResult = checkLandmarkQuality(smoothedPose)
          setQuality(prev => {
            if (
              prev.landmarks.isGood === landmarkResult.isGood &&
              prev.landmarks.message === landmarkResult.message
            ) {
              return prev
            }
            return {
              ...prev,
              landmarks: { isGood: landmarkResult.isGood, message: landmarkResult.message },
              overall: prev.lighting.isGood && landmarkResult.isGood
            }
          })

          drawSkeleton(canvas, smoothedPose)
        } else {
          landmarksRef.current = null
          worldLandmarksRef.current = null
          onNoLandmarksRef.current?.()
          setQuality(prev => {
            if (!prev.landmarks.isGood && prev.landmarks.message === "포즈를 감지할 수 없습니다.") {
              return prev
            }
            return {
              ...prev,
              landmarks: { isGood: false, message: "포즈를 감지할 수 없습니다." },
              overall: false
            }
          })
          drawSkeleton(canvas, null)
        }
      })
    } catch {
      // 오류 발생 시 조용히 스킵
    }
  }

  useEffect(() => {
    detectPoseRef.current = detectPoseImpl
  })

  const detectPose = useCallback(() => {
    detectPoseRef.current()
  }, [])

  return {
    landmarksRef,
    worldLandmarksRef,
    detectPose,
    isReady,
    quality,
  }
}

function drawSkeleton(canvas: HTMLCanvasElement, pose: Landmark[] | null) {
  const ctx = canvas.getContext("2d")
  if (!ctx) return

  const width = canvas.width
  const height = canvas.height

  ctx.clearRect(0, 0, width, height)

  if (!pose) return

  POSE_CONNECTIONS.forEach(([a, b]) => {
    const p1 = pose[a]
    const p2 = pose[b]
    if (!p1 || !p2) return

    const v1 = p1.visibility ?? 1
    const v2 = p2.visibility ?? 1
    const avgVisibility = (v1 + v2) / 2

    if (avgVisibility < POSE_CONFIG.minVisibility) return

    const gradient = ctx.createLinearGradient(
      p1.x * width, p1.y * height,
      p2.x * width, p2.y * height
    )
    gradient.addColorStop(0, `rgba(59, 130, 246, ${avgVisibility})`)
    gradient.addColorStop(1, `rgba(147, 51, 234, ${avgVisibility})`)

    ctx.strokeStyle = gradient
    ctx.lineWidth = 4
    ctx.lineCap = "round"

    ctx.beginPath()
    ctx.moveTo(p1.x * width, p1.y * height)
    ctx.lineTo(p2.x * width, p2.y * height)
    ctx.stroke()
  })

  KEY_LANDMARKS.forEach((idx) => {
    const p = pose[idx]
    if (!p) return

    const visibility = p.visibility ?? 1
    if (visibility < POSE_CONFIG.minVisibility) return

    ctx.beginPath()
    ctx.arc(p.x * width, p.y * height, 8, 0, 2 * Math.PI)
    ctx.fillStyle = `rgba(59, 130, 246, ${visibility * 0.3})`
    ctx.fill()

    ctx.beginPath()
    ctx.arc(p.x * width, p.y * height, 5, 0, 2 * Math.PI)
    ctx.fillStyle = `rgba(255, 255, 255, ${visibility})`
    ctx.fill()

    ctx.strokeStyle = `rgba(59, 130, 246, ${visibility})`
    ctx.lineWidth = 2
    ctx.stroke()
  })
}
