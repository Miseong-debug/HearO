"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { ExerciseId, getExerciseConfig, DEFAULT_EXERCISE, CalibrationData, LANDMARKS } from "@/lib/exercises"
import {
  calculateShoulderWidth,
  calculateNormalizedWristX,
  calculateElbowHipDistance,
} from "@/lib/cheating-detection"

export type CalibrationState = "idle" | "calibrating" | "completed"

export type CalibrationResult = {
  baselineAngle: number
  calibratedAt: Date
}

// 기존 단순 저장 형식 (하위 호환)
interface LegacySavedCalibration {
  baselineAngle: number
  savedAt: string
}

// 확장된 저장 형식 (HearO_v3 벤치마킹)
type SavedCalibration = CalibrationData

type Landmark = {
  x: number
  y: number
  z: number
  visibility?: number
}

// 운동별 캘리브레이션 저장 키 생성
function getCalibrationStorageKey(exerciseId: ExerciseId): string {
  return `hearo-calibration-${exerciseId}`
}

// localStorage에서 캘리브레이션 값 로드 (레거시 형식 자동 변환)
function loadCalibrationFromStorage(exerciseId: ExerciseId): SavedCalibration | null {
  if (typeof window === "undefined") return null
  try {
    const key = getCalibrationStorageKey(exerciseId)
    const saved = localStorage.getItem(key)
    if (saved) {
      const parsed = JSON.parse(saved)

      // 레거시 형식 감지 및 변환 (shoulderWidth 없으면 레거시)
      if (!("shoulderWidth" in parsed)) {
        const legacy = parsed as LegacySavedCalibration
        // 레거시 형식을 확장 형식으로 변환 (기본값 사용)
        const extended: CalibrationData = {
          baselineAngle: legacy.baselineAngle,
          leftShoulderAngle: legacy.baselineAngle,
          rightShoulderAngle: legacy.baselineAngle,
          leftWristX: 0,
          rightWristX: 0,
          leftElbowHipDistance: 0.3,  // 기본 추정값
          rightElbowHipDistance: 0.3,
          shoulderWidth: 0.25,  // 기본 추정값
          timestamp: Date.now(),
          savedAt: legacy.savedAt,
        }
        return extended
      }

      return parsed as CalibrationData
    }
  } catch (error) {
    console.error("[Calibration] localStorage 로드 실패:", error)
  }
  return null
}

// localStorage에 캘리브레이션 값 저장 (확장 형식)
function saveCalibrationToStorage(exerciseId: ExerciseId, data: CalibrationData): void {
  if (typeof window === "undefined") return
  try {
    const key = getCalibrationStorageKey(exerciseId)
    localStorage.setItem(key, JSON.stringify(data))
    console.log(`[Calibration] ${exerciseId} localStorage에 저장:`, data)
  } catch (error) {
    console.error("[Calibration] localStorage 저장 실패:", error)
  }
}

// 랜드마크에서 확장 캘리브레이션 데이터 생성
function createCalibrationData(
  landmarks: Landmark[],
  baselineAngle: number
): CalibrationData {
  const shoulderWidth = calculateShoulderWidth(landmarks)
  const leftWristX = calculateNormalizedWristX(landmarks, "left")
  const rightWristX = calculateNormalizedWristX(landmarks, "right")
  const leftElbowHipDistance = calculateElbowHipDistance(landmarks, "left")
  const rightElbowHipDistance = calculateElbowHipDistance(landmarks, "right")

  // 각 어깨 각도 계산 (어깨-팔꿈치-힙)
  const leftShoulderAngle = calculateShoulderAngle(landmarks, "left")
  const rightShoulderAngle = calculateShoulderAngle(landmarks, "right")

  return {
    baselineAngle,
    leftShoulderAngle,
    rightShoulderAngle,
    leftWristX,
    rightWristX,
    leftElbowHipDistance,
    rightElbowHipDistance,
    shoulderWidth,
    timestamp: Date.now(),
    savedAt: new Date().toISOString().split("T")[0],
  }
}

// 어깨 각도 계산 (Hip - Shoulder - Elbow)
function calculateShoulderAngle(landmarks: Landmark[], side: "left" | "right"): number {
  const shoulderIdx = side === "left" ? LANDMARKS.LEFT_SHOULDER : LANDMARKS.RIGHT_SHOULDER
  const elbowIdx = side === "left" ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW
  const hipIdx = side === "left" ? LANDMARKS.LEFT_HIP : LANDMARKS.RIGHT_HIP

  const shoulder = landmarks[shoulderIdx]
  const elbow = landmarks[elbowIdx]
  const hip = landmarks[hipIdx]

  if (!shoulder || !elbow || !hip) return 0

  // Hip - Shoulder - Elbow 각도 계산
  const v1 = { x: hip.x - shoulder.x, y: hip.y - shoulder.y }
  const v2 = { x: elbow.x - shoulder.x, y: elbow.y - shoulder.y }

  const dot = v1.x * v2.x + v1.y * v2.y
  const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y)
  const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y)

  if (mag1 === 0 || mag2 === 0) return 0

  const cosAngle = Math.max(-1, Math.min(1, dot / (mag1 * mag2)))
  return Math.round(Math.acos(cosAngle) * (180 / Math.PI))
}

// localStorage에서 캘리브레이션 값 삭제
export function clearCalibrationStorage(exerciseId?: ExerciseId): void {
  if (typeof window === "undefined") return
  try {
    if (exerciseId) {
      // 특정 운동만 삭제
      const key = getCalibrationStorageKey(exerciseId)
      localStorage.removeItem(key)
      console.log(`[Calibration] ${exerciseId} localStorage에서 삭제됨`)
    } else {
      // 모든 운동의 캘리브레이션 삭제
      const keys = Object.keys(localStorage).filter(k => k.startsWith("hearo-calibration-"))
      keys.forEach(key => localStorage.removeItem(key))
      console.log("[Calibration] 모든 캘리브레이션 localStorage에서 삭제됨")
    }
  } catch (error) {
    console.error("[Calibration] localStorage 삭제 실패:", error)
  }
}

// 저장된 캘리브레이션 값 가져오기 (외부에서 사용)
export function getSavedCalibration(exerciseId: ExerciseId): SavedCalibration | null {
  return loadCalibrationFromStorage(exerciseId)
}

export function useCalibration(exerciseId: ExerciseId = DEFAULT_EXERCISE) {
  const [state, setState] = useState<CalibrationState>("idle")
  const [countdown, setCountdown] = useState(3)
  const [baselineAngle, setBaselineAngle] = useState<number | null>(null)
  const [currentAngle, setCurrentAngle] = useState<number>(0)
  const [isLoadedFromStorage, setIsLoadedFromStorage] = useState(false)
  const [currentExerciseId, setCurrentExerciseId] = useState<ExerciseId>(exerciseId)
  // 확장된 캘리브레이션 데이터 (HearO_v3 벤치마킹)
  const [calibrationData, setCalibrationData] = useState<CalibrationData | null>(null)

  // 캘리브레이션 중 측정된 각도들
  const anglesSampledRef = useRef<number[]>([])
  // 캘리브레이션 중 수집된 랜드마크들 (확장 데이터용)
  const landmarksSampledRef = useRef<Landmark[][]>([])
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const calibrationStartTimeRef = useRef<number>(0)

  // 운동이 변경되면 해당 운동의 캘리브레이션 로드
  useEffect(() => {
    setCurrentExerciseId(exerciseId)
    const saved = loadCalibrationFromStorage(exerciseId)
    if (saved) {
      setBaselineAngle(saved.baselineAngle)
      setCalibrationData(saved)
      setState("completed")
      setIsLoadedFromStorage(true)
      console.log(`[Calibration] ${exerciseId} 저장된 값 로드:`, saved)
    } else {
      // 저장된 값이 없으면 초기 상태로
      setBaselineAngle(null)
      setCalibrationData(null)
      setState("idle")
      setIsLoadedFromStorage(false)
    }
  }, [exerciseId])

  // 캘리브레이션 시작
  const startCalibration = useCallback(() => {
    setState("calibrating")
    setCountdown(3)
    anglesSampledRef.current = []
    landmarksSampledRef.current = []
    calibrationStartTimeRef.current = Date.now()
    setIsLoadedFromStorage(false)

    // 카운트다운 시작
    countdownIntervalRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          // 카운트다운 종료
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current)
            countdownIntervalRef.current = null
          }

          // 평균 각도 계산
          const samples = anglesSampledRef.current
          const landmarkSamples = landmarksSampledRef.current
          const exerciseConfig = getExerciseConfig(currentExerciseId)

          let avgAngle: number
          let extendedData: CalibrationData

          if (samples.length > 0) {
            avgAngle = Math.round(
              samples.reduce((a, b) => a + b, 0) / samples.length
            )

            // 확장 데이터 생성 (마지막 랜드마크 샘플 사용)
            if (landmarkSamples.length > 0) {
              const lastLandmarks = landmarkSamples[landmarkSamples.length - 1]
              extendedData = createCalibrationData(lastLandmarks, avgAngle)
            } else {
              // 랜드마크 샘플이 없으면 기본값으로 확장 데이터 생성
              extendedData = {
                baselineAngle: avgAngle,
                leftShoulderAngle: avgAngle,
                rightShoulderAngle: avgAngle,
                leftWristX: 0,
                rightWristX: 0,
                leftElbowHipDistance: 0.3,
                rightElbowHipDistance: 0.3,
                shoulderWidth: 0.25,
                timestamp: Date.now(),
                savedAt: new Date().toISOString().split("T")[0],
              }
            }

            console.log(`[Calibration] ${currentExerciseId} 기준 각도 설정:`, avgAngle, "샘플 수:", samples.length)
          } else {
            // 샘플이 없으면 기본값 사용
            avgAngle = exerciseConfig.defaultBaselineAngle
            extendedData = {
              baselineAngle: avgAngle,
              leftShoulderAngle: avgAngle,
              rightShoulderAngle: avgAngle,
              leftWristX: 0,
              rightWristX: 0,
              leftElbowHipDistance: 0.3,
              rightElbowHipDistance: 0.3,
              shoulderWidth: 0.25,
              timestamp: Date.now(),
              savedAt: new Date().toISOString().split("T")[0],
            }
            console.log(`[Calibration] ${currentExerciseId} 샘플 없음, 기본값 사용:`, avgAngle)
          }

          setBaselineAngle(avgAngle)
          setCalibrationData(extendedData)
          // localStorage에 확장 데이터 저장
          saveCalibrationToStorage(currentExerciseId, extendedData)

          setState("completed")
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [currentExerciseId])

  // 캘리브레이션 중 각도 샘플 추가 (랜드마크도 함께 저장)
  const addAngleSample = useCallback((angle: number, landmarks?: Landmark[]) => {
    if (state === "calibrating") {
      anglesSampledRef.current.push(angle)
      if (landmarks && landmarks.length >= 33) {
        landmarksSampledRef.current.push([...landmarks])
      }
      setCurrentAngle(angle)
    }
  }, [state])

  // 캘리브레이션 리셋 (현재 세션만 - localStorage 유지)
  const resetCalibration = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current)
      countdownIntervalRef.current = null
    }
    setState("idle")
    setCountdown(3)
    setBaselineAngle(null)
    setCalibrationData(null)
    setCurrentAngle(0)
    anglesSampledRef.current = []
    landmarksSampledRef.current = []
    setIsLoadedFromStorage(false)
  }, [])

  // 캘리브레이션 완전 초기화 (localStorage도 삭제)
  const clearCalibration = useCallback(() => {
    clearCalibrationStorage(currentExerciseId)
    resetCalibration()
  }, [currentExerciseId, resetCalibration])

  // 캘리브레이션 건너뛰기 (기본값 사용)
  const skipCalibration = useCallback(() => {
    const exerciseConfig = getExerciseConfig(currentExerciseId)
    const defaultAngle = exerciseConfig.defaultBaselineAngle

    // 기본값으로 확장 데이터 생성
    const extendedData: CalibrationData = {
      baselineAngle: defaultAngle,
      leftShoulderAngle: defaultAngle,
      rightShoulderAngle: defaultAngle,
      leftWristX: 0,
      rightWristX: 0,
      leftElbowHipDistance: 0.3,
      rightElbowHipDistance: 0.3,
      shoulderWidth: 0.25,
      timestamp: Date.now(),
      savedAt: new Date().toISOString().split("T")[0],
    }

    setBaselineAngle(defaultAngle)
    setCalibrationData(extendedData)
    saveCalibrationToStorage(currentExerciseId, extendedData)
    setState("completed")
    console.log(`[Calibration] ${currentExerciseId} 건너뛰기 - 기본값 사용:`, defaultAngle)
  }, [currentExerciseId])

  return {
    state,
    countdown,
    baselineAngle,
    currentAngle,
    startCalibration,
    addAngleSample,
    resetCalibration,
    clearCalibration,
    skipCalibration,
    isCalibrating: state === "calibrating",
    isCompleted: state === "completed",
    isLoadedFromStorage,
    exerciseId: currentExerciseId,
    // 확장된 캘리브레이션 데이터 (HearO_v3 벤치마킹)
    calibrationData,
  }
}
