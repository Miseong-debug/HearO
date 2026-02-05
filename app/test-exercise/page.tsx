"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChevronLeft,
  Camera as CameraIcon,
  Play,
  Pause,
  RotateCcw,
  Bug,
  CheckCircle,
  XCircle,
  AlertTriangle
} from "lucide-react"
import { ExerciseId, EXERCISE_LIST, getExerciseConfig, DEFAULT_EXERCISE } from "@/lib/exercises"

// 목표 각도 옵션
const TARGET_ANGLE_OPTIONS = [90, 120, 150, 180] as const
type TargetAngle = typeof TARGET_ANGLE_OPTIONS[number]
import { AngleInfo } from "@/app/exercise/hooks/useAngle"
import { getSavedCalibration, clearCalibrationStorage } from "@/app/exercise/hooks/useCalibration"

// 카메라 동적 로드
const Camera = dynamic(() => import("@/app/exercise/camera"), {
  ssr: false,
  loading: () => (
    <div className="aspect-video bg-black/50 rounded-xl flex items-center justify-center">
      <p className="text-muted-foreground">카메라 로딩 중...</p>
    </div>
  )
})

export default function TestExercisePage() {
  const router = useRouter()

  // 운동 선택
  const [selectedExerciseId, setSelectedExerciseId] = useState<ExerciseId>(DEFAULT_EXERCISE)
  const [selectedTargetAngle, setSelectedTargetAngle] = useState<TargetAngle>(120)
  const exerciseConfig = getExerciseConfig(selectedExerciseId)

  // 카메라/운동 상태
  const [isCameraReady, setIsCameraReady] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)

  // 운동 데이터
  const [reps, setReps] = useState(0)
  const [angles, setAngles] = useState<AngleInfo | null>(null)
  const [baselineAngle, setBaselineAngle] = useState<number | null>(null)
  const [isTargetReached, setIsTargetReached] = useState(false)

  // 디버그 정보
  const [debugInfo, setDebugInfo] = useState<{
    state: string
    targetAngle: number
    resetAngle: number
    cheating: boolean
    cheatingMsg: string | null
  } | null>(null)

  // 콜백
  const handleRepCount = useCallback((count: number) => {
    setReps(count)
  }, [])

  const handleAngleUpdate = useCallback((newAngles: AngleInfo) => {
    setAngles(newAngles)
  }, [])

  const handleTargetReached = useCallback(() => {
    setIsTargetReached(true)
  }, [])

  const handleCalibrationComplete = useCallback((angle: number) => {
    setBaselineAngle(angle)
  }, [])

  // 운동 변경
  const handleExerciseChange = (id: ExerciseId) => {
    setSelectedExerciseId(id)
    // 상태 리셋
    setReps(0)
    setIsTargetReached(false)
    setBaselineAngle(null)
    setDebugInfo(null)
    // 저장된 캘리브레이션 확인
    const saved = getSavedCalibration(id)
    if (saved) {
      setBaselineAngle(saved.baselineAngle)
    }
    // 카메라 리셋
    if (isCameraReady) {
      setCameraKey(prev => prev + 1)
    }
  }

  // 리셋
  const handleReset = () => {
    clearCalibrationStorage(selectedExerciseId)
    setReps(0)
    setBaselineAngle(null)
    setIsTargetReached(false)
    setDebugInfo(null)
    setCameraKey(prev => prev + 1)
  }

  // 전체 리셋
  const handleFullReset = () => {
    EXERCISE_LIST.forEach(ex => clearCalibrationStorage(ex.id))
    handleReset()
  }

  return (
    <main className="min-h-screen bg-gray-950 text-white p-4">
      {/* 헤더 */}
      <header className="flex items-center justify-between mb-4">
        <Link href="/">
          <Button variant="ghost" size="sm" className="gap-2">
            <ChevronLeft className="w-4 h-4" />
            홈으로
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Bug className="w-5 h-5 text-yellow-400" />
          <h1 className="font-bold text-lg">운동 테스트 모드</h1>
        </div>
        <div className="w-20" />
      </header>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 왼쪽: 운동 선택 */}
        <Card className="bg-gray-900 border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">운동 선택</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {EXERCISE_LIST.map((exercise) => (
              <button
                key={exercise.id}
                onClick={() => handleExerciseChange(exercise.id)}
                className={`w-full p-3 rounded-lg text-left transition-all ${
                  selectedExerciseId === exercise.id
                    ? `bg-gradient-to-r ${exercise.gradient} text-white`
                    : "bg-gray-800 hover:bg-gray-700"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{exercise.icon}</span>
                  <div>
                    <div className="font-medium text-sm">{exercise.name}</div>
                    <div className="text-xs opacity-70">{exercise.nameEn}</div>
                  </div>
                </div>
              </button>
            ))}

            {/* 목표 각도 선택 */}
            <div className="pt-4 border-t border-gray-700">
              <div className="text-sm text-gray-400 mb-2">목표 각도</div>
              <div className="grid grid-cols-4 gap-2">
                {TARGET_ANGLE_OPTIONS.map((angle) => (
                  <button
                    key={angle}
                    onClick={() => setSelectedTargetAngle(angle)}
                    className={`py-2 rounded-lg font-bold text-sm transition-all ${
                      selectedTargetAngle === angle
                        ? "bg-purple-500/30 border-2 border-purple-500 text-purple-300 shadow-[0_0_10px_oklch(0.6_0.25_300_/_0.3)]"
                        : "bg-gray-800 border-2 border-gray-700 text-gray-400 hover:border-gray-600"
                    }`}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 중앙: 카메라 */}
        <Card className="bg-gray-900 border-gray-800 lg:col-span-2">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <span className="text-xl">{exerciseConfig.icon}</span>
                {exerciseConfig.name}
                <span className={`px-2 py-0.5 rounded text-xs ${
                  exerciseConfig.posture === "front" ? "bg-blue-600" : "bg-purple-600"
                }`}>
                  {exerciseConfig.posture === "front" ? "정면" : "측면"}
                </span>
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleReset}
                  className="h-8"
                >
                  <RotateCcw className="w-3 h-3 mr-1" />
                  리셋
                </Button>
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-1">{exerciseConfig.postureGuide}</p>
          </CardHeader>
          <CardContent>
            {/* 카메라 영역 */}
            <div className="relative aspect-video bg-black rounded-xl overflow-hidden mb-4">
              {isCameraReady ? (
                <Camera
                  key={cameraKey}
                  onRepCount={handleRepCount}
                  onAngleUpdate={handleAngleUpdate}
                  onTargetReached={handleTargetReached}
                  onCalibrationComplete={handleCalibrationComplete}
                  isRunning={isRunning}
                  targetReps={99}
                  exerciseId={selectedExerciseId}
                  customTargetAngle={selectedTargetAngle}
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                  <CameraIcon className="w-16 h-16 text-gray-600" />
                  <Button
                    onClick={() => setIsCameraReady(true)}
                    className={`bg-gradient-to-r ${exerciseConfig.gradient}`}
                  >
                    <CameraIcon className="w-4 h-4 mr-2" />
                    카메라 시작
                  </Button>
                </div>
              )}
            </div>

            {/* 컨트롤 */}
            <div className="flex items-center justify-between gap-4">
              <Button
                size="lg"
                onClick={() => setIsRunning(!isRunning)}
                disabled={!isCameraReady}
                className={`flex-1 ${isRunning ? "bg-red-600 hover:bg-red-700" : `bg-gradient-to-r ${exerciseConfig.gradient}`}`}
              >
                {isRunning ? (
                  <>
                    <Pause className="w-5 h-5 mr-2" />
                    일시정지
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 mr-2" />
                    운동 시작
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 하단: 디버그 정보 */}
        <Card className="bg-gray-900 border-gray-800 lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Bug className="w-4 h-4 text-yellow-400" />
              디버그 정보
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {/* 카운트 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">카운트</div>
                <div className="text-3xl font-bold text-green-400">{reps}</div>
              </div>

              {/* 캘리브레이션 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">기준 각도</div>
                <div className="text-2xl font-bold">
                  {baselineAngle !== null ? (
                    <span className="text-blue-400">{baselineAngle}°</span>
                  ) : (
                    <span className="text-yellow-400">대기중</span>
                  )}
                </div>
              </div>

              {/* 목표 각도 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">목표 각도</div>
                <div className="text-2xl font-bold text-purple-400">
                  {selectedTargetAngle}°
                </div>
              </div>

              {/* 리셋 각도 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">리셋 각도</div>
                <div className="text-2xl font-bold text-orange-400">
                  0°
                </div>
              </div>

              {/* 왼쪽 어깨 각도 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">왼쪽 어깨</div>
                <div className="text-2xl font-bold text-cyan-400">
                  {angles?.leftShoulder ?? "-"}°
                </div>
              </div>

              {/* 오른쪽 어깨 각도 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">오른쪽 어깨</div>
                <div className="text-2xl font-bold text-cyan-400">
                  {angles?.rightShoulder ?? "-"}°
                </div>
              </div>

              {/* 왼쪽 팔꿈치 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">왼쪽 팔꿈치</div>
                <div className="text-2xl font-bold text-pink-400">
                  {angles?.leftElbow ?? "-"}°
                </div>
              </div>

              {/* 오른쪽 팔꿈치 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">오른쪽 팔꿈치</div>
                <div className="text-2xl font-bold text-pink-400">
                  {angles?.rightElbow ?? "-"}°
                </div>
              </div>

              {/* 운동 방향 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">카운트 방식</div>
                <div className="text-sm font-medium">
                  {exerciseConfig.countOnIncrease ? (
                    <span className="text-green-400">각도 증가 시 ↑</span>
                  ) : (
                    <span className="text-red-400">각도 감소 시 ↓</span>
                  )}
                </div>
              </div>

              {/* 팔꿈치 체크 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">팔꿈치 체크</div>
                <div className="text-sm font-medium">
                  {exerciseConfig.elbowCheck ? (
                    <span className="text-yellow-400">
                      {exerciseConfig.elbowCheck.minAngle}°~{exerciseConfig.elbowCheck.maxAngle}°
                    </span>
                  ) : (
                    <span className="text-gray-500">없음</span>
                  )}
                </div>
              </div>

              {/* 치팅 감지 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">치팅 감지</div>
                <div className="text-sm font-medium">
                  {exerciseConfig.cheatingDetection ? (
                    <span className="text-yellow-400 flex items-center justify-center gap-1">
                      <AlertTriangle className="w-4 h-4" />
                      활성화
                    </span>
                  ) : (
                    <span className="text-gray-500">비활성화</span>
                  )}
                </div>
              </div>

              {/* 상태 */}
              <div className="bg-gray-800 rounded-lg p-4 text-center">
                <div className="text-xs text-gray-400 mb-1">상태</div>
                <div className="text-sm font-medium">
                  {!isCameraReady ? (
                    <span className="text-gray-500">카메라 대기</span>
                  ) : !isRunning ? (
                    <span className="text-yellow-400">일시정지</span>
                  ) : isTargetReached ? (
                    <span className="text-green-400 flex items-center justify-center gap-1">
                      <CheckCircle className="w-4 h-4" />
                      완료
                    </span>
                  ) : (
                    <span className="text-blue-400">운동 중</span>
                  )}
                </div>
              </div>
            </div>

            {/* 운동 설명 */}
            <div className="mt-4 p-4 bg-gray-800 rounded-lg">
              <div className="text-xs text-gray-400 mb-2">운동 설명</div>
              <p className="text-sm">{exerciseConfig.description}</p>
              <p className="text-sm text-gray-400 mt-1">{exerciseConfig.instruction}</p>
              {exerciseConfig.setup && (
                <p className="text-sm text-yellow-400 mt-1">준비: {exerciseConfig.setup}</p>
              )}
            </div>

            {/* 전체 리셋 */}
            <div className="mt-4 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={handleFullReset}
                className="text-red-400 border-red-400/50 hover:bg-red-400/10"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                모든 캘리브레이션 초기화
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
