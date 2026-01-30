"use client"

import { Button } from "@/components/ui/button"
import { Sword, Mountain, Gift, Crown, BookOpen, Play, Loader2, ChevronRight } from "lucide-react"
import { EventType, StoryEvent } from "../hooks/useGameState"
import { useState, useEffect, useRef, useMemo } from "react"

interface StoryPanelProps {
  event: StoryEvent
  onStartExercise: () => void
  onNextEvent: () => void
  imageUrl: string | null
  isImageLoading: boolean
  audioUrl: string | null
  isMuted: boolean
}

const eventIcons: Record<EventType, React.ReactNode> = {
  story: <BookOpen className="w-5 h-5" />,
  battle: <Sword className="w-5 h-5" />,
  obstacle: <Mountain className="w-5 h-5" />,
  treasure: <Gift className="w-5 h-5" />,
  boss: <Crown className="w-5 h-5" />
}

const eventLabels: Record<EventType, string> = {
  story: "스토리",
  battle: "전투!",
  obstacle: "장애물!",
  treasure: "보물 발견!",
  boss: "보스 등장!"
}

const eventColors: Record<EventType, string> = {
  story: "from-blue-500 to-indigo-500",
  battle: "from-red-500 to-orange-500",
  obstacle: "from-amber-500 to-yellow-500",
  treasure: "from-emerald-500 to-teal-500",
  boss: "from-purple-500 to-pink-500"
}

export default function StoryPanel({ event, onStartExercise, onNextEvent, imageUrl, isImageLoading, audioUrl, isMuted }: StoryPanelProps) {
  const isExerciseEvent = event.type !== "story"
  const icon = eventIcons[event.type]
  const label = eventLabels[event.type]
  const colorClass = eventColors[event.type]

  // 문장 단위 타이핑 애니메이션
  const [displayedSentences, setDisplayedSentences] = useState<string[]>([])
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0)
  const [currentCharIndex, setCurrentCharIndex] = useState(0)
  const [isTyping, setIsTyping] = useState(true)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [imageError, setImageError] = useState(false)

  // TTS 오디오 ref
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null)

  // 문장 분리 (마침표, 느낌표, 물음표 기준)
  const sentences = useMemo(
    () => event.narrative.match(/[^.!?]+[.!?]+/g) || [event.narrative],
    [event.narrative]
  )

  // TTS 재생
  useEffect(() => {
    if (!audioUrl) return

    // 이전 오디오 정리
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause()
      ttsAudioRef.current.src = ""
    }

    const audio = new Audio(audioUrl)
    audio.volume = 0.8
    audio.muted = isMuted
    ttsAudioRef.current = audio

    // 오디오 로드 후 재생
    audio.addEventListener("canplaythrough", () => {
      if (!isMuted) {
        audio.play().catch(err => {
          console.warn("[TTS] 자동 재생 실패:", err)
        })
      }
    })

    audio.addEventListener("error", (e) => {
      console.warn("[TTS] 오디오 로드 실패:", audioUrl, e)
    })

    audio.load()

    return () => {
      audio.pause()
      audio.src = ""
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- isMuted is handled in separate effect
  }, [audioUrl])

  // 음소거 상태 변경 시 적용
  useEffect(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.muted = isMuted
    }
  }, [isMuted])

  useEffect(() => {
    setDisplayedSentences([])
    setCurrentSentenceIndex(0)
    setCurrentCharIndex(0)
    setIsTyping(true)
    setImageLoaded(false)
    setImageError(false)
  }, [event.narrative])

  useEffect(() => {
    if (currentSentenceIndex >= sentences.length) {
      setIsTyping(false)
      return
    }

    const currentSentence = sentences[currentSentenceIndex]

    if (currentCharIndex < currentSentence.length) {
      // 글자 단위 타이핑 (50ms per character - 더 천천히)
      const timer = setTimeout(() => {
        setDisplayedSentences(prev => {
          const newSentences = [...prev]
          newSentences[currentSentenceIndex] = currentSentence.slice(0, currentCharIndex + 1)
          return newSentences
        })
        setCurrentCharIndex(prev => prev + 1)
      }, 50)
      return () => clearTimeout(timer)
    } else {
      // 문장 완료 후 다음 문장으로 (800ms 대기)
      const timer = setTimeout(() => {
        setCurrentSentenceIndex(prev => prev + 1)
        setCurrentCharIndex(0)
      }, 800)
      return () => clearTimeout(timer)
    }
  }, [currentSentenceIndex, currentCharIndex, sentences])

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* 배경 이미지 */}
      <div className="absolute inset-0 bg-gradient-to-b from-gray-900 to-black">
        {/* 로딩 표시 (이미지 로딩 중이고 에러가 없을 때만) */}
        {(isImageLoading || (imageUrl && !imageLoaded && !imageError)) && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="text-center">
              <Loader2 className="w-12 h-12 animate-spin text-primary mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">장면 로딩 중...</p>
            </div>
          </div>
        )}

        {/* 이미지 (에러가 없을 때만 표시) */}
        {imageUrl && !imageError && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={imageUrl}
            src={imageUrl}
            alt="Story scene"
            className={`w-full h-full object-cover transition-opacity duration-500 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
            style={{
              animation: imageLoaded ? "slowZoom 20s ease-out forwards" : "none"
            }}
            onLoad={() => setImageLoaded(true)}
            onError={() => {
              console.warn("[이미지] 로드 실패, 폴백 사용:", imageUrl)
              setImageError(true)
            }}
          />
        )}

        {/* 폴백 배경 (이미지 없거나 로드 실패 시) */}
        {(!imageUrl || imageError) && !isImageLoading && (
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 via-purple-900 to-gray-900">
            {/* 장식적인 요소 */}
            <div className="absolute inset-0 opacity-30" style={{
              backgroundImage: "radial-gradient(circle at 30% 20%, oklch(0.6 0.2 280) 0%, transparent 40%), radial-gradient(circle at 70% 80%, oklch(0.5 0.2 320) 0%, transparent 40%)"
            }} />
          </div>
        )}

        {/* 이미지 오버레이 (하단 그라데이션) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
      </div>

      {/* 이벤트 타입 배지 (좌상단) */}
      <div className="absolute top-4 left-4 z-10">
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r ${colorClass} text-white text-sm font-medium shadow-lg`}>
          {icon}
          <span>{label}</span>
        </div>
      </div>

      {/* 하단 자막 영역 */}
      <div className="absolute bottom-0 left-0 right-0 p-6 z-10">
        {/* 내러티브 (문장별 자막 스타일) */}
        <div className="bg-black/70 backdrop-blur-sm rounded-2xl p-5 mb-4 min-h-[100px]">
          <div className="space-y-2">
            {displayedSentences.map((sentence, index) => (
              <p
                key={index}
                className={`text-white text-lg md:text-xl leading-relaxed font-medium transition-opacity duration-300 ${
                  index < currentSentenceIndex ? "opacity-70" : "opacity-100"
                }`}
              >
                {sentence}
                {index === currentSentenceIndex && isTyping && (
                  <span className="animate-pulse ml-1">|</span>
                )}
              </p>
            ))}
          </div>
        </div>

        {/* 스토리 이벤트일 경우 다음 버튼 */}
        {!isExerciseEvent && !isTyping && (
          <div className="text-center animate-fade-in">
            <Button
              size="lg"
              className="h-14 px-10 text-lg font-semibold bg-gradient-to-r from-primary via-accent to-secondary text-primary-foreground shadow-[0_0_30px_oklch(0.7_0.25_260_/_0.5)] hover:scale-105 transition-all"
              onClick={onNextEvent}
            >
              다음으로
              <ChevronRight className="w-5 h-5 ml-2" />
            </Button>
          </div>
        )}

        {/* 운동 이벤트일 경우 시작 버튼 */}
        {isExerciseEvent && !isTyping && (
          <div className="text-center animate-fade-in">
            <div className="mb-3 text-white/90">
              <span className="text-3xl font-bold text-primary drop-shadow-glow">{event.exerciseTarget}회</span>
              <span className="ml-2 text-lg">팔 들어올리기로 해결하세요!</span>
            </div>

            {event.reward && (
              <p className="text-sm text-white/70 mb-4">
                보상: <span className="text-amber-400 font-medium">+{event.reward.exp} 경험치</span>
                {event.reward.item && (
                  <span className="ml-2 text-emerald-400">+ {event.reward.item}</span>
                )}
              </p>
            )}

            <Button
              size="lg"
              className="h-14 px-10 text-lg font-semibold bg-gradient-to-r from-primary via-accent to-secondary text-primary-foreground shadow-[0_0_30px_oklch(0.7_0.25_260_/_0.5)] hover:scale-105 transition-all"
              onClick={onStartExercise}
            >
              <Play className="w-5 h-5 mr-2" />
              {event.type === "boss" ? "최종 전투 시작!" : "도전 시작!"}
            </Button>
          </div>
        )}
      </div>

      {/* CSS 애니메이션 */}
      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slowZoom {
          from { transform: scale(1); }
          to { transform: scale(1.1); }
        }
        .animate-fade-in {
          animation: fadeIn 0.5s ease-out;
        }
        .drop-shadow-glow {
          filter: drop-shadow(0 0 10px oklch(0.7 0.25 260 / 0.7));
        }
      `}</style>
    </div>
  )
}
