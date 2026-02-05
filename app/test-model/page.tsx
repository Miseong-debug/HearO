"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import * as THREE from "three"
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import Link from "next/link"
import { ChevronLeft, RotateCcw, Play, Pause } from "lucide-react"

// 운동 타입 정의
type ExerciseType = "shoulderFlexion" | "shoulderAbduction" | "shoulderInternalRotation" | "shoulderExternalRotation"
type ArmSide = "left" | "right"

interface BoneRefs {
  leftShoulder: THREE.Bone | null
  rightShoulder: THREE.Bone | null
  leftArm: THREE.Bone | null
  rightArm: THREE.Bone | null
  leftForeArm: THREE.Bone | null
  rightForeArm: THREE.Bone | null
  leftHand: THREE.Bone | null
  rightHand: THREE.Bone | null
}

// 초기 rotation 저장용 (Idle 포즈 기준값)
interface InitialRotations {
  leftArm: THREE.Euler | null
  rightArm: THREE.Euler | null
  leftForeArm: THREE.Euler | null
  rightForeArm: THREE.Euler | null
}

// 운동별 애니메이션 설정
interface ExerciseConfig {
  name: string
  description: string
  icon: string
  gradient: string
  // 운동 시 추가 회전값 (초기 rotation 기준 상대값)
  getAnimation: (side: ArmSide, progress: number, targetAngle: number) => {
    armRotation?: { x?: number; y?: number; z?: number }
    foreArmRotation?: { x?: number; y?: number; z?: number }
  }
}

const EXERCISE_CONFIGS: Record<ExerciseType, ExerciseConfig> = {
  shoulderFlexion: {
    name: "어깨 굴곡",
    description: "팔을 앞으로 올리기",
    icon: "💪",
    gradient: "from-purple-500 to-pink-500",
    getAnimation: (side, progress, targetAngle) => {
      // X축 음수 = 앞으로 올리기
      const angle = THREE.MathUtils.degToRad(targetAngle * progress)
      return {
        armRotation: { x: -angle }
      }
    }
  },
  shoulderAbduction: {
    name: "어깨 외전",
    description: "팔을 옆으로 올리기",
    icon: "🙆",
    gradient: "from-blue-500 to-cyan-500",
    getAnimation: (side, progress, targetAngle) => {
      // Z축으로 올리기 (왼팔/오른팔 방향 다름)
      const angle = THREE.MathUtils.degToRad(targetAngle * progress)
      const direction = side === "left" ? 1 : -1
      return {
        armRotation: { z: direction * angle }
      }
    }
  },
  shoulderInternalRotation: {
    name: "어깨 내회전",
    description: "팔꿈치 굽혀 안쪽 회전",
    icon: "🔄",
    gradient: "from-green-500 to-emerald-500",
    getAnimation: (side, progress, targetAngle) => {
      const rotationAngle = THREE.MathUtils.degToRad(targetAngle * progress)
      const direction = side === "left" ? 1 : -1
      return {
        armRotation: { z: direction * Math.PI / 4 },  // 45도 벌림
        foreArmRotation: {
          y: direction * Math.PI / 2,  // 팔꿈치 90도
          x: direction * rotationAngle
        }
      }
    }
  },
  shoulderExternalRotation: {
    name: "어깨 외회전",
    description: "팔꿈치 굽혀 바깥 회전",
    icon: "🔃",
    gradient: "from-orange-500 to-amber-500",
    getAnimation: (side, progress, targetAngle) => {
      const rotationAngle = THREE.MathUtils.degToRad(targetAngle * progress)
      const direction = side === "left" ? -1 : 1
      return {
        armRotation: { z: (side === "left" ? 1 : -1) * Math.PI / 4 },
        foreArmRotation: {
          y: (side === "left" ? 1 : -1) * Math.PI / 2,
          x: direction * rotationAngle
        }
      }
    }
  }
}

const TARGET_ANGLES = [90, 120, 150, 180] as const

export default function TestModelPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const bonesRef = useRef<BoneRefs>({
    leftShoulder: null,
    rightShoulder: null,
    leftArm: null,
    rightArm: null,
    leftForeArm: null,
    rightForeArm: null,
    leftHand: null,
    rightHand: null
  })
  // Idle 포즈의 초기 rotation 저장
  const initialRotationsRef = useRef<InitialRotations>({
    leftArm: null,
    rightArm: null,
    leftForeArm: null,
    rightForeArm: null
  })
  const animationRef = useRef<number | null>(null)
  const startTimeRef = useRef<number>(0)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentExercise, setCurrentExercise] = useState<ExerciseType>("shoulderFlexion")
  const [isPlaying, setIsPlaying] = useState(false)
  const [targetAngle, setTargetAngle] = useState<number>(120)
  const [animationSpeed, setAnimationSpeed] = useState<number>(4)
  const [selectedArm, setSelectedArm] = useState<ArmSide>("right")

  // Idle 포즈로 리셋 (초기 rotation으로 복원)
  const resetToIdlePose = useCallback(() => {
    const bones = bonesRef.current
    const initial = initialRotationsRef.current

    if (bones.leftArm && initial.leftArm) {
      bones.leftArm.rotation.copy(initial.leftArm)
    }
    if (bones.rightArm && initial.rightArm) {
      bones.rightArm.rotation.copy(initial.rightArm)
    }
    if (bones.leftForeArm && initial.leftForeArm) {
      bones.leftForeArm.rotation.copy(initial.leftForeArm)
    }
    if (bones.rightForeArm && initial.rightForeArm) {
      bones.rightForeArm.rotation.copy(initial.rightForeArm)
    }
  }, [])

  // Three.js 초기화
  useEffect(() => {
    if (!containerRef.current) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x1a1a2e)

    const camera = new THREE.PerspectiveCamera(
      45,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    )
    camera.position.set(0, 100, 300)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight)
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.shadowMap.enabled = true
    containerRef.current.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 100, 0)

    // 조명
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
    scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
    directionalLight.position.set(100, 200, 100)
    directionalLight.castShadow = true
    scene.add(directionalLight)

    // 바닥 그리드
    const gridHelper = new THREE.GridHelper(400, 20, 0x444444, 0x222222)
    scene.add(gridHelper)

    // Idle FBX 모델 로드
    const loader = new FBXLoader()
    loader.load(
      "/models/Idle (1).fbx",  // Idle 포즈 FBX
      (fbx) => {
        console.log("=== Idle FBX 모델 로드 성공 ===")

        fbx.scale.setScalar(1)

        const box = new THREE.Box3().setFromObject(fbx)
        const center = box.getCenter(new THREE.Vector3())
        fbx.position.sub(center)
        fbx.position.y = 0

        scene.add(fbx)

        // === 전체 Bone 목록 및 초기 rotation 출력 ===
        console.log("=== 전체 Bone 목록 (초기 rotation 포함) ===")
        fbx.traverse((child) => {
          if ((child as THREE.Bone).isBone) {
            const bone = child as THREE.Bone
            const rot = bone.rotation
            console.log(`Bone: "${bone.name}" | rotation: x=${rot.x.toFixed(3)}, y=${rot.y.toFixed(3)}, z=${rot.z.toFixed(3)}`)
          }
        })

        // 뼈대 참조 저장 + 초기 rotation 저장
        fbx.traverse((child) => {
          if ((child as THREE.Bone).isBone) {
            const bone = child as THREE.Bone
            const name = bone.name

            if (name.includes("LeftShoulder") && !bonesRef.current.leftShoulder) {
              bonesRef.current.leftShoulder = bone
              console.log("✓ leftShoulder:", name)
            }
            else if (name.includes("RightShoulder") && !bonesRef.current.rightShoulder) {
              bonesRef.current.rightShoulder = bone
              console.log("✓ rightShoulder:", name)
            }
            else if (name.includes("LeftForeArm") && !bonesRef.current.leftForeArm) {
              bonesRef.current.leftForeArm = bone
              initialRotationsRef.current.leftForeArm = bone.rotation.clone()
              console.log("✓ leftForeArm:", name, "| initial rotation:", bone.rotation.toArray())
            }
            else if (name.includes("RightForeArm") && !bonesRef.current.rightForeArm) {
              bonesRef.current.rightForeArm = bone
              initialRotationsRef.current.rightForeArm = bone.rotation.clone()
              console.log("✓ rightForeArm:", name, "| initial rotation:", bone.rotation.toArray())
            }
            else if (name.includes("LeftArm") && !name.includes("ForeArm") && !bonesRef.current.leftArm) {
              bonesRef.current.leftArm = bone
              initialRotationsRef.current.leftArm = bone.rotation.clone()
              console.log("✓ leftArm:", name, "| initial rotation:", bone.rotation.toArray())
            }
            else if (name.includes("RightArm") && !name.includes("ForeArm") && !bonesRef.current.rightArm) {
              bonesRef.current.rightArm = bone
              initialRotationsRef.current.rightArm = bone.rotation.clone()
              console.log("✓ rightArm:", name, "| initial rotation:", bone.rotation.toArray())
            }
            else if (name.includes("LeftHand") && !bonesRef.current.leftHand) {
              bonesRef.current.leftHand = bone
              console.log("✓ leftHand:", name)
            }
            else if (name.includes("RightHand") && !bonesRef.current.rightHand) {
              bonesRef.current.rightHand = bone
              console.log("✓ rightHand:", name)
            }
          }
        })

        console.log("=== 뼈대 참조 완료 ===")
        console.log("bonesRef:", bonesRef.current)
        console.log("initialRotations:", initialRotationsRef.current)

        // SkeletonHelper (디버깅용)
        const skeletonHelper = new THREE.SkeletonHelper(fbx)
        scene.add(skeletonHelper)

        setIsLoading(false)
      },
      (progress) => {
        const percent = progress.total > 0 ? (progress.loaded / progress.total * 100).toFixed(1) : "..."
        console.log(`로딩 중: ${percent}%`)
      },
      (err) => {
        console.error("FBX 로드 에러:", err)
        setError("모델 로드 실패: " + String(err))
        setIsLoading(false)
      }
    )

    // 렌더 루프
    const animate = () => {
      requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // 리사이즈 핸들러
    const handleResize = () => {
      if (!containerRef.current) return
      camera.aspect = containerRef.current.clientWidth / containerRef.current.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight)
    }
    window.addEventListener("resize", handleResize)

    return () => {
      window.removeEventListener("resize", handleResize)
      renderer.dispose()
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement)
      }
    }
  }, [])

  // 운동 애니메이션 실행
  const runAnimation = useCallback(() => {
    if (!isPlaying) return

    const config = EXERCISE_CONFIGS[currentExercise]
    const elapsed = (Date.now() - startTimeRef.current) / 1000
    const cycleTime = animationSpeed

    // sin 함수로 부드러운 반복 (0 → 1 → 0)
    const normalizedTime = (elapsed % cycleTime) / cycleTime
    const progress = Math.sin(normalizedTime * Math.PI)

    // 선택된 팔의 애니메이션 계산
    const anim = config.getAnimation(selectedArm, progress, targetAngle)

    const bones = bonesRef.current
    const initial = initialRotationsRef.current
    const arm = selectedArm === "left" ? bones.leftArm : bones.rightArm
    const foreArm = selectedArm === "left" ? bones.leftForeArm : bones.rightForeArm
    const initialArm = selectedArm === "left" ? initial.leftArm : initial.rightArm
    const initialForeArm = selectedArm === "left" ? initial.leftForeArm : initial.rightForeArm

    // 팔 회전 적용 (초기값 + 추가 회전)
    if (arm && initialArm && anim.armRotation) {
      arm.rotation.set(
        initialArm.x + (anim.armRotation.x || 0),
        initialArm.y + (anim.armRotation.y || 0),
        initialArm.z + (anim.armRotation.z || 0)
      )
    }

    // 전완 회전 적용
    if (foreArm && initialForeArm && anim.foreArmRotation) {
      foreArm.rotation.set(
        initialForeArm.x + (anim.foreArmRotation.x || 0),
        initialForeArm.y + (anim.foreArmRotation.y || 0),
        initialForeArm.z + (anim.foreArmRotation.z || 0)
      )
    }

    animationRef.current = requestAnimationFrame(runAnimation)
  }, [isPlaying, currentExercise, targetAngle, animationSpeed, selectedArm])

  // 애니메이션 시작/정지
  useEffect(() => {
    if (isPlaying) {
      startTimeRef.current = Date.now()
      animationRef.current = requestAnimationFrame(runAnimation)
    } else {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [isPlaying, runAnimation])

  // 운동 변경 시 초기화
  const handleExerciseChange = (exercise: ExerciseType) => {
    setIsPlaying(false)
    resetToIdlePose()
    setCurrentExercise(exercise)
  }

  // 팔 선택 변경
  const handleArmChange = (arm: ArmSide) => {
    setIsPlaying(false)
    resetToIdlePose()
    setSelectedArm(arm)
  }

  // 포즈 리셋
  const resetPose = () => {
    setIsPlaying(false)
    resetToIdlePose()
  }

  // 재생/일시정지 토글
  const togglePlay = () => {
    if (isPlaying) {
      resetToIdlePose()
    }
    setIsPlaying(!isPlaying)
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
        <h1 className="font-bold text-lg">3D 운동 가이드 테스트 (Idle 포즈)</h1>
        <Button variant="outline" size="sm" onClick={resetPose}>
          <RotateCcw className="w-4 h-4 mr-1" />
          리셋
        </Button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* 3D 뷰어 */}
        <div className="lg:col-span-3">
          <Card className="bg-gray-900 border-gray-800">
            <CardContent className="p-0 relative">
              <div
                ref={containerRef}
                className="w-full h-[500px] rounded-lg overflow-hidden"
              >
                {isLoading && (
                  <div className="w-full h-full flex items-center justify-center bg-gray-900">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500 mx-auto mb-2" />
                      <p className="text-gray-400">Idle 모델 로딩 중...</p>
                    </div>
                  </div>
                )}
                {error && (
                  <div className="w-full h-full flex items-center justify-center bg-gray-900">
                    <p className="text-red-400">{error}</p>
                  </div>
                )}
              </div>

              {/* 재생 컨트롤 오버레이 */}
              {!isLoading && !error && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/60 backdrop-blur-sm px-6 py-3 rounded-full">
                  <Button
                    size="lg"
                    variant={isPlaying ? "destructive" : "default"}
                    onClick={togglePlay}
                    className="gap-2"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-5 h-5" />
                        정지
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5" />
                        재생
                      </>
                    )}
                  </Button>
                  <div className="text-sm">
                    <span className="text-gray-400">현재: </span>
                    <span className="text-white font-medium">
                      {EXERCISE_CONFIGS[currentExercise].name}
                    </span>
                    <span className="text-purple-400 ml-2">
                      ({selectedArm === "left" ? "왼팔" : "오른팔"})
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 운동 선택 패널 */}
        <div className="space-y-4">
          {/* 팔 선택 */}
          <Card className="bg-gray-900 border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">운동 팔 선택</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleArmChange("left")}
                  className={`py-3 px-4 rounded-lg border transition-all font-medium ${
                    selectedArm === "left"
                      ? "border-blue-500 bg-blue-500/20 text-blue-300"
                      : "border-gray-700 bg-gray-800/50 hover:bg-gray-800 text-gray-300"
                  }`}
                >
                  왼팔
                </button>
                <button
                  onClick={() => handleArmChange("right")}
                  className={`py-3 px-4 rounded-lg border transition-all font-medium ${
                    selectedArm === "right"
                      ? "border-green-500 bg-green-500/20 text-green-300"
                      : "border-gray-700 bg-gray-800/50 hover:bg-gray-800 text-gray-300"
                  }`}
                >
                  오른팔
                </button>
              </div>
            </CardContent>
          </Card>

          {/* 운동 종류 선택 */}
          <Card className="bg-gray-900 border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">운동 선택</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(Object.keys(EXERCISE_CONFIGS) as ExerciseType[]).map((key) => {
                const config = EXERCISE_CONFIGS[key]
                return (
                  <button
                    key={key}
                    onClick={() => handleExerciseChange(key)}
                    className={`w-full p-3 rounded-lg border transition-all text-left ${
                      currentExercise === key
                        ? "border-purple-500 bg-purple-500/20"
                        : "border-gray-700 bg-gray-800/50 hover:bg-gray-800"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${config.gradient} flex items-center justify-center text-xl`}>
                        {config.icon}
                      </div>
                      <div>
                        <div className="font-medium text-sm">{config.name}</div>
                        <div className="text-xs text-gray-400">{config.description}</div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </CardContent>
          </Card>

          {/* 목표 각도 선택 */}
          <Card className="bg-gray-900 border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">목표 각도</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                {TARGET_ANGLES.map((angle) => (
                  <button
                    key={angle}
                    onClick={() => setTargetAngle(angle)}
                    className={`py-2 px-3 rounded-lg border transition-all ${
                      targetAngle === angle
                        ? "border-purple-500 bg-purple-500/20 text-purple-300"
                        : "border-gray-700 bg-gray-800/50 hover:bg-gray-800 text-gray-300"
                    }`}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 애니메이션 속도 */}
          <Card className="bg-gray-900 border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">애니메이션 속도</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="2"
                  max="8"
                  step="0.5"
                  value={animationSpeed}
                  onChange={(e) => setAnimationSpeed(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="text-sm text-gray-400 w-12">{animationSpeed}초</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">1회 반복 시간</p>
            </CardContent>
          </Card>

          {/* 현재 상태 */}
          <Card className="bg-gray-900 border-gray-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">현재 상태</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-400">운동</span>
                <span className="text-white">{EXERCISE_CONFIGS[currentExercise].name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">선택 팔</span>
                <span className={selectedArm === "left" ? "text-blue-400" : "text-green-400"}>
                  {selectedArm === "left" ? "왼팔" : "오른팔"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">목표 각도</span>
                <span className="text-purple-400">{targetAngle}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">상태</span>
                <span className={isPlaying ? "text-green-400" : "text-gray-500"}>
                  {isPlaying ? "재생 중" : "정지"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 안내 */}
      <Card className="bg-gray-900 border-gray-800 mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Idle 포즈 기반 테스트</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-gray-400">
          <p className="mb-2">Idle FBX의 초기 포즈를 0° 기준으로 사용합니다.</p>
          <p>콘솔(F12)에서 각 bone의 초기 rotation 값을 확인하세요.</p>
        </CardContent>
      </Card>
    </main>
  )
}
