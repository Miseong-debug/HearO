// 프로필 관리 유틸리티 (Supabase + localStorage 폴백)

import { createClient } from "./supabase"
import { DEFAULT_AVATAR_ID } from "./avatars"

export interface Profile {
  id: string
  user_id?: string
  nickname: string
  avatar_emoji: string
  avatarId: string      // 게임 캐릭터 아바타 ID
  avatarColor?: string  // localStorage 호환용
  total_exp: number
  total_games: number
  created_at: string
  updated_at?: string
  lastPlayedAt?: string // localStorage 호환용
}

const PROFILES_KEY = "hearo_profiles"
const CURRENT_PROFILE_KEY = "hearo_current_profile"

// 아바타 이모지 팔레트
export const AVATAR_EMOJIS = [
  "🦸", "🧙", "🦹", "🧝", "🧚",
  "🦊", "🐺", "🦁", "🐯", "🦅",
  "⚔️", "🛡️", "🏹", "🔮", "💎"
]

// 아바타 색상 팔레트 (localStorage 호환)
export const AVATAR_COLORS = [
  "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7",
  "#DDA0DD", "#98D8C8", "#F7DC6F", "#BB8FCE", "#85C1E9",
]

// 최대 프로필 수
export const MAX_PROFILES = 5

// =============================================
// Supabase 함수들
// =============================================

/**
 * 프로필 목록 가져오기 (로그인 사용자)
 */
export async function getProfiles(): Promise<Profile[]> {
  const supabase = createClient()

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true })

        if (error) {
          console.error("프로필 조회 실패:", error)
          return getProfilesFromLocalStorage()
        }

        return (data || []).map(row => ({
          id: row.id,
          user_id: row.user_id,
          nickname: row.nickname,
          avatar_emoji: row.avatar_emoji || "🦸",
          avatarId: row.avatar_id || DEFAULT_AVATAR_ID,
          total_exp: row.total_exp || 0,
          total_games: row.total_games || 0,
          created_at: row.created_at,
          updated_at: row.updated_at
        }))
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  return getProfilesFromLocalStorage()
}

/**
 * 새 프로필 생성
 */
export async function createProfile(nickname: string, avatarId?: string, avatarEmoji?: string): Promise<Profile | null> {
  const supabase = createClient()
  const emoji = avatarEmoji || AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)]
  const finalAvatarId = avatarId || DEFAULT_AVATAR_ID

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { data, error } = await supabase
          .from("profiles")
          .insert({
            user_id: user.id,
            nickname,
            avatar_emoji: emoji,
            avatar_id: finalAvatarId,
            total_exp: 0,
            total_games: 0
          })
          .select()
          .single()

        if (error) {
          console.error("프로필 생성 실패:", error)
          return createProfileInLocalStorage(nickname, emoji, finalAvatarId)
        }

        return {
          id: data.id,
          user_id: data.user_id,
          nickname: data.nickname,
          avatar_emoji: data.avatar_emoji,
          avatarId: data.avatar_id || finalAvatarId,
          total_exp: data.total_exp,
          total_games: data.total_games,
          created_at: data.created_at
        }
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  return createProfileInLocalStorage(nickname, emoji, finalAvatarId)
}

/**
 * 프로필 삭제
 */
export async function deleteProfile(id: string): Promise<boolean> {
  const supabase = createClient()

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { error } = await supabase
          .from("profiles")
          .delete()
          .eq("id", id)
          .eq("user_id", user.id)

        if (error) {
          console.error("프로필 삭제 실패:", error)
          return false
        }

        // 현재 프로필이 삭제된 경우 초기화
        const currentId = getCurrentProfileId()
        if (currentId === id) {
          clearCurrentProfile()
        }

        return true
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // localStorage에서 삭제
  return deleteProfileFromLocalStorage(id)
}

/**
 * 프로필 업데이트
 */
export async function updateProfile(id: string, updates: Partial<Profile>): Promise<boolean> {
  const supabase = createClient()

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const updateData: Record<string, unknown> = {
            updated_at: new Date().toISOString()
          }
        if (updates.nickname !== undefined) updateData.nickname = updates.nickname
        if (updates.avatar_emoji !== undefined) updateData.avatar_emoji = updates.avatar_emoji
        if (updates.avatarId !== undefined) updateData.avatar_id = updates.avatarId

        const { error } = await supabase
          .from("profiles")
          .update(updateData)
          .eq("id", id)
          .eq("user_id", user.id)

        if (error) {
          console.error("프로필 업데이트 실패:", error)
          return false
        }
        return true
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // localStorage에서 업데이트
  return updateProfileInLocalStorage(id, updates)
}

/**
 * 특정 프로필 가져오기
 */
export async function getProfileById(id: string): Promise<Profile | null> {
  const supabase = createClient()

  if (supabase) {
    try {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", id)
          .eq("user_id", user.id)
          .single()

        if (error || !data) {
          return null
        }

        return {
          id: data.id,
          user_id: data.user_id,
          nickname: data.nickname,
          avatar_emoji: data.avatar_emoji || "🦸",
          avatarId: data.avatar_id || DEFAULT_AVATAR_ID,
          total_exp: data.total_exp || 0,
          total_games: data.total_games || 0,
          created_at: data.created_at,
          updated_at: data.updated_at
        }
      }
    } catch (error) {
      console.error("Supabase 연결 오류:", error)
    }
  }

  // localStorage에서 조회
  const profiles = getProfilesFromLocalStorage()
  return profiles.find(p => p.id === id) || null
}

// =============================================
// 현재 프로필 관리 (클라이언트 상태)
// =============================================

/**
 * 현재 선택된 프로필 ID 가져오기
 */
export function getCurrentProfileId(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem(CURRENT_PROFILE_KEY)
}

/**
 * 현재 프로필 설정
 */
export function setCurrentProfile(id: string): void {
  if (typeof window === "undefined") return
  localStorage.setItem(CURRENT_PROFILE_KEY, id)
}

/**
 * 현재 프로필 초기화
 */
export function clearCurrentProfile(): void {
  if (typeof window === "undefined") return
  localStorage.removeItem(CURRENT_PROFILE_KEY)
}

/**
 * 현재 선택된 프로필 가져오기 (async)
 */
export async function getCurrentProfile(): Promise<Profile | null> {
  const currentId = getCurrentProfileId()
  if (!currentId) return null
  return getProfileById(currentId)
}

// =============================================
// localStorage 폴백 함수들
// =============================================

function getProfilesFromLocalStorage(): Profile[] {
  if (typeof window === "undefined") return []
  try {
    const stored = localStorage.getItem(PROFILES_KEY)
    const profiles = stored ? JSON.parse(stored) : []
    // 기존 형식 호환
    return profiles.map((p: Profile & { gamesPlayed?: number }) => ({
      ...p,
      avatar_emoji: p.avatar_emoji || "🦸",
      avatarId: p.avatarId || DEFAULT_AVATAR_ID,
      total_exp: p.total_exp ?? 0,
      total_games: p.total_games ?? p.gamesPlayed ?? 0
    }))
  } catch {
    return []
  }
}

function saveProfilesToLocalStorage(profiles: Profile[]): void {
  if (typeof window === "undefined") return
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles))
}

function createProfileInLocalStorage(nickname: string, avatarEmoji: string, avatarId: string = DEFAULT_AVATAR_ID): Profile {
  const profiles = getProfilesFromLocalStorage()
  const usedColors = profiles.map(p => p.avatarColor)
  const availableColors = AVATAR_COLORS.filter(c => !usedColors.includes(c))
  const color = availableColors.length > 0
    ? availableColors[Math.floor(Math.random() * availableColors.length)]
    : AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]

  const newProfile: Profile = {
    id: Date.now().toString(),
    nickname,
    avatar_emoji: avatarEmoji,
    avatarId,
    avatarColor: color,
    total_exp: 0,
    total_games: 0,
    created_at: new Date().toISOString()
  }

  profiles.push(newProfile)
  saveProfilesToLocalStorage(profiles)
  return newProfile
}

function deleteProfileFromLocalStorage(id: string): boolean {
  try {
    const profiles = getProfilesFromLocalStorage().filter(p => p.id !== id)
    saveProfilesToLocalStorage(profiles)

    const currentId = getCurrentProfileId()
    if (currentId === id) {
      clearCurrentProfile()
    }
    return true
  } catch {
    return false
  }
}

function updateProfileInLocalStorage(id: string, updates: Partial<Profile>): boolean {
  try {
    const profiles = getProfilesFromLocalStorage()
    const index = profiles.findIndex(p => p.id === id)
    if (index !== -1) {
      profiles[index] = { ...profiles[index], ...updates }
      saveProfilesToLocalStorage(profiles)
      return true
    }
    return false
  } catch {
    return false
  }
}

/**
 * 프로필 게임 완료 기록 (통계는 Supabase 트리거가 자동 업데이트)
 * localStorage 폴백용
 */
export function recordGameComplete(profileId: string, expEarned: number): void {
  // localStorage 업데이트 (Supabase는 트리거로 자동 처리)
  const profiles = getProfilesFromLocalStorage()
  const profile = profiles.find(p => p.id === profileId)
  if (profile) {
    profile.total_exp = (profile.total_exp || 0) + expEarned
    profile.total_games = (profile.total_games || 0) + 1
    profile.lastPlayedAt = new Date().toISOString()
    saveProfilesToLocalStorage(profiles)
  }
}
