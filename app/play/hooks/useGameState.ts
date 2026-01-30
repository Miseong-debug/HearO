"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { recordGameComplete } from "@/lib/profiles"
import { AngleInfo } from "@/app/exercise/hooks/useAngle"
import { ExerciseId, DEFAULT_EXERCISE } from "@/lib/exercises"
import { saveGameHistory } from "@/lib/gameHistory"

export type Theme = "dungeon" | "space" | "zombie" | "healing"
export type EventType = "story" | "battle" | "obstacle" | "treasure" | "boss"

// 앱 테마 → JSON 테마 매핑
const themeToJsonTheme: Record<Theme, string> = {
  dungeon: "fantasy",
  space: "scifi",
  zombie: "martial",
  healing: "healing"
}

export interface StoryEvent {
  type: EventType
  narrative: string
  exerciseTarget?: number
  reward?: {
    exp: number
    item?: string
  }
}

export interface Chapter {
  title: string
  events: StoryEvent[]
}

export interface GameState {
  theme: Theme
  nickname: string
  chapter: Chapter | null
  currentEventIndex: number
  totalExp: number
  isExercising: boolean
  exerciseReps: number
  exerciseAngles: AngleInfo | null
  isLoading: boolean
  isCompleted: boolean
  currentImageUrl: string | null
  isImageLoading: boolean
  currentAudioUrl: string | null
  isAssetsPreloaded: boolean
}


export function useGameState(
  theme: Theme,
  eventCount: number,
  nickname: string,
  profileId?: string,
  exerciseId: ExerciseId = DEFAULT_EXERCISE
) {
  // 중복 로드 방지용 ref
  const hasLoadedRef = useRef(false)

  const [state, setState] = useState<GameState>({
    theme,
    nickname,
    chapter: null,
    currentEventIndex: 0,
    totalExp: 0,
    isExercising: false,
    exerciseReps: 0,
    exerciseAngles: null,
    isLoading: true,
    isCompleted: false,
    currentImageUrl: null,
    isImageLoading: false,
    currentAudioUrl: null,
    isAssetsPreloaded: false
  })

  // 프리렌더링된 에셋 경로 생성
  const getAssetPaths = useCallback((chapterNumber: number) => {
    const jsonTheme = themeToJsonTheme[theme]
    return {
      image: `/images/story/${jsonTheme}-${exerciseId}-ch${chapterNumber}.png`,
      audio: `/audio/story/${jsonTheme}-${exerciseId}-ch${chapterNumber}.wav`
    }
  }, [theme, exerciseId])

  // 에셋 프리로딩
  const preloadAssets = useCallback(async (totalChapters: number) => {
    console.log("[preloadAssets] 에셋 프리로딩 시작:", totalChapters, "챕터")

    const preloadPromises: Promise<void>[] = []

    for (let i = 1; i <= totalChapters; i++) {
      const { image, audio } = getAssetPaths(i)

      // 이미지 프리로드
      preloadPromises.push(
        new Promise((resolve) => {
          const img = new Image()
          img.onload = () => {
            console.log("[preload] 이미지 로드 완료:", image)
            resolve()
          }
          img.onerror = () => {
            console.warn("[preload] 이미지 로드 실패:", image)
            resolve()
          }
          img.src = image
        })
      )

      // 오디오 프리로드
      preloadPromises.push(
        new Promise((resolve) => {
          const audioEl = new Audio()
          audioEl.oncanplaythrough = () => {
            console.log("[preload] 오디오 로드 완료:", audio)
            resolve()
          }
          audioEl.onerror = () => {
            console.warn("[preload] 오디오 로드 실패:", audio)
            resolve()
          }
          audioEl.src = audio
          audioEl.load()
        })
      )
    }

    await Promise.all(preloadPromises)
    console.log("[preloadAssets] 모든 에셋 프리로딩 완료")
    setState(prev => ({ ...prev, isAssetsPreloaded: true }))
  }, [getAssetPaths])

  // 현재 챕터의 에셋 URL 설정
  const setCurrentAssets = useCallback((chapterNumber: number) => {
    const { image, audio } = getAssetPaths(chapterNumber)
    console.log("[setCurrentAssets] 챕터", chapterNumber, "에셋 설정:", { image, audio })

    setState(prev => ({
      ...prev,
      currentImageUrl: image,
      currentAudioUrl: audio,
      isImageLoading: false
    }))
  }, [getAssetPaths])

  // 챕터 로드
  const loadChapter = useCallback(async () => {
    setState(prev => ({ ...prev, isLoading: true }))

    try {
      const res = await fetch("/api/generate/chapter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme, eventCount, nickname, exerciseId })
      })

      if (!res.ok) throw new Error("챕터 로드 실패")

      const chapter: Chapter = await res.json()

      // 에셋 프리로딩 시작 (백그라운드)
      preloadAssets(chapter.events.length)

      // 첫 번째 챕터 에셋 즉시 설정
      const { image, audio } = getAssetPaths(1)

      setState(prev => ({
        ...prev,
        chapter,
        currentEventIndex: 0,
        isLoading: false,
        isCompleted: false,
        currentImageUrl: image,
        currentAudioUrl: audio,
        isImageLoading: false
      }))
    } catch (error) {
      console.error("챕터 로드 에러:", error)
      setState(prev => ({ ...prev, isLoading: false }))
    }
  }, [theme, eventCount, nickname, exerciseId, preloadAssets, getAssetPaths])

  // 현재 이벤트
  const currentEvent = state.chapter?.events[state.currentEventIndex] || null

  // 운동 시작
  const startExercise = useCallback(() => {
    setState(prev => ({
      ...prev,
      isExercising: true,
      exerciseReps: 0,
      exerciseAngles: null
    }))
  }, [])

  // 운동 진행 업데이트
  const updateExercise = useCallback((reps: number, angles: AngleInfo | null) => {
    setState(prev => ({
      ...prev,
      exerciseReps: reps,
      exerciseAngles: angles
    }))
  }, [])

  // 운동 완료 & 다음 이벤트로
  const completeExercise = useCallback(() => {
    setState(prev => {
      const event = prev.chapter?.events[prev.currentEventIndex]
      const expGain = event?.reward?.exp || 0

      return {
        ...prev,
        isExercising: false,
        totalExp: prev.totalExp + expGain
      }
    })
  }, [])

  // 다음 이벤트로 진행
  const nextEvent = useCallback(() => {
    setState(prev => {
      const nextIndex = prev.currentEventIndex + 1
      const totalEvents = prev.chapter?.events.length || 0

      if (nextIndex >= totalEvents) {
        return { ...prev, isCompleted: true, currentAudioUrl: null }
      }

      // 다음 챕터 에셋 설정 (챕터 번호 = nextIndex + 1)
      const { image, audio } = getAssetPaths(nextIndex + 1)

      return {
        ...prev,
        currentEventIndex: nextIndex,
        exerciseReps: 0,
        exerciseAngles: null,
        currentImageUrl: image,
        currentAudioUrl: audio,
        isImageLoading: false
      }
    })
  }, [getAssetPaths])

  // 게임 완료 시 히스토리 저장 및 프로필 통계 업데이트
  const saveToHistory = useCallback(async () => {
    if (!state.chapter) return

    try {
      // Supabase 또는 localStorage에 저장 (lib/gameHistory.ts 사용)
      await saveGameHistory({
        theme: state.theme,
        nickname: state.nickname,
        chapterTitle: state.chapter.title,
        totalExp: state.totalExp,
        completedAt: new Date().toISOString(),
        eventCount: state.chapter.events.length,
        exerciseId: exerciseId
      })

      // 프로필 통계 업데이트
      if (profileId) {
        recordGameComplete(profileId, state.totalExp)
      }
    } catch (error) {
      console.error("히스토리 저장 실패:", error)
    }
  }, [state.chapter, state.theme, state.nickname, state.totalExp, profileId, exerciseId])


  // 초기 로드 (중복 실행 방지)
  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    loadChapter()
  }, [loadChapter])

  // 이벤트 변경 로깅 (디버그용)
  useEffect(() => {
    console.log("[이벤트 변경]", {
      hasCurrentEvent: !!currentEvent,
      currentEventIndex: state.currentEventIndex,
      imageUrl: state.currentImageUrl,
      audioUrl: state.currentAudioUrl
    })
  }, [state.currentEventIndex, currentEvent, state.currentImageUrl, state.currentAudioUrl])

  return {
    state,
    currentEvent,
    loadChapter,
    startExercise,
    updateExercise,
    completeExercise,
    nextEvent,
    saveToHistory
  }
}
