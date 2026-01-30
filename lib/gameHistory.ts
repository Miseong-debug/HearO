// 게임 히스토리 관리 (프로필 기반, Supabase + localStorage 폴백)

import { createClient } from "./supabase"
import { getCurrentProfileId } from "./profiles"

export type Theme = "dungeon" | "space" | "zombie" | "healing"

export interface GameHistory {
  id: string
  profile_id?: string
  theme: Theme
  nickname: string
  chapterTitle: string
  totalExp: number
  completedAt: string
  eventCount: number
  exerciseId?: string
}

const LOCAL_STORAGE_KEY = "hearo_game_history"

// =============================================
// Supabase 함수들
// =============================================

/**
 * 게임 히스토리 저장
 * - Supabase 사용 가능하고 프로필 선택된 경우: Supabase에 저장
 * - 그 외: localStorage에 저장
 */
export async function saveGameHistory(
  history: Omit<GameHistory, "id" | "profile_id">,
  profileId?: string
): Promise<boolean> {
  const supabase = createClient()
  const currentProfileId = profileId || getCurrentProfileId()

  if (supabase && currentProfileId) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        // Supabase에 저장 (프로필 ID 사용)
        const { error } = await supabase
          .from("game_history")
          .insert({
            profile_id: currentProfileId,
            theme: history.theme,
            nickname: history.nickname,
            chapter_title: history.chapterTitle,
            total_exp: history.totalExp,
            completed_at: history.completedAt,
            event_count: history.eventCount,
            exercise_id: history.exerciseId || null
          })

        if (error) {
          console.error("Supabase 히스토리 저장 실패:", error)
          // Supabase 실패 시 localStorage 폴백
          return saveToLocalStorage(history, currentProfileId)
        }
        return true
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // Supabase 없거나 로그인 안 된 경우 localStorage에 저장
  return saveToLocalStorage(history, currentProfileId || undefined)
}

/**
 * localStorage에 저장 (폴백)
 */
function saveToLocalStorage(
  history: Omit<GameHistory, "id" | "profile_id">,
  profileId?: string
): boolean {
  try {
    const existing = localStorage.getItem(LOCAL_STORAGE_KEY)
    const histories: GameHistory[] = existing ? JSON.parse(existing) : []

    const newHistory: GameHistory = {
      id: Date.now().toString(),
      profile_id: profileId,
      ...history
    }

    histories.unshift(newHistory)
    // 최근 50개만 유지
    const trimmed = histories.slice(0, 50)
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(trimmed))
    return true
  } catch (error) {
    console.error("localStorage 저장 실패:", error)
    return false
  }
}

/**
 * 게임 히스토리 조회
 * - 현재 선택된 프로필의 기록만 조회
 */
export async function getGameHistory(profileId?: string): Promise<GameHistory[]> {
  const supabase = createClient()
  const currentProfileId = profileId || getCurrentProfileId()

  if (supabase && currentProfileId) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        // Supabase에서 현재 프로필의 기록만 조회
        const { data, error } = await supabase
          .from("game_history")
          .select("*")
          .eq("profile_id", currentProfileId)
          .order("completed_at", { ascending: false })
          .limit(50)

        if (error) {
          console.error("Supabase 히스토리 조회 실패:", error)
          // Supabase 실패 시 localStorage 폴백
          return getFromLocalStorage(currentProfileId)
        }

        // Supabase 데이터를 GameHistory 형식으로 변환
        return (data || []).map(row => ({
          id: row.id,
          profile_id: row.profile_id,
          theme: row.theme as Theme,
          nickname: row.nickname,
          chapterTitle: row.chapter_title,
          totalExp: row.total_exp,
          completedAt: row.completed_at,
          eventCount: row.event_count,
          exerciseId: row.exercise_id
        }))
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // Supabase 없거나 로그인 안 된 경우 localStorage에서 조회
  return getFromLocalStorage(currentProfileId || undefined)
}

/**
 * localStorage에서 조회 (폴백)
 */
function getFromLocalStorage(profileId?: string): GameHistory[] {
  try {
    const existing = localStorage.getItem(LOCAL_STORAGE_KEY)
    const histories: GameHistory[] = existing ? JSON.parse(existing) : []

    // 프로필 ID가 있으면 해당 프로필의 기록만 필터링
    if (profileId) {
      return histories.filter(h => h.profile_id === profileId)
    }

    // 프로필 ID가 없으면 profile_id가 없는 레거시 기록 반환
    return histories.filter(h => !h.profile_id)
  } catch {
    return []
  }
}

/**
 * 특정 히스토리 삭제
 */
export async function deleteGameHistory(id: string): Promise<boolean> {
  const supabase = createClient()

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { error } = await supabase
          .from("game_history")
          .delete()
          .eq("id", id)

        if (error) {
          console.error("Supabase 히스토리 삭제 실패:", error)
          return false
        }
        return true
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // localStorage에서 삭제
  try {
    const existing = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (existing) {
      const histories: GameHistory[] = JSON.parse(existing)
      const filtered = histories.filter(h => h.id !== id)
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered))
    }
    return true
  } catch {
    return false
  }
}

/**
 * 프로필의 총 통계 조회
 */
export async function getProfileStats(profileId?: string): Promise<{ totalGames: number; totalExp: number } | null> {
  const supabase = createClient()
  const currentProfileId = profileId || getCurrentProfileId()

  if (supabase && currentProfileId) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { data, error } = await supabase
          .from("game_history")
          .select("total_exp")
          .eq("profile_id", currentProfileId)

        if (error) {
          console.error("Supabase 통계 조회 실패:", error)
          return null
        }

        const totalGames = data?.length || 0
        const totalExp = data?.reduce((sum, row) => sum + (row.total_exp || 0), 0) || 0

        return { totalGames, totalExp }
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // localStorage에서 통계 계산
  try {
    const histories = getFromLocalStorage(currentProfileId || undefined)
    return {
      totalGames: histories.length,
      totalExp: histories.reduce((sum, h) => sum + h.totalExp, 0)
    }
  } catch {
    return null
  }
}
