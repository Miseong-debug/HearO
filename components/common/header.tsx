"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Loader2, Users } from "lucide-react"
import { getProfiles, Profile, getCurrentProfileId } from "@/lib/profiles"
import { calculateLevel, getAvatar } from "@/lib/avatars"

export function Header() {
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null)
  const [hasProfiles, setHasProfiles] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadProfileData = async () => {
      try {
        const profiles = await getProfiles()
        setHasProfiles(profiles.length > 0)

        const currentId = getCurrentProfileId()
        if (currentId) {
          const profile = profiles.find(p => p.id === currentId) || null
          setCurrentProfile(profile)
        }
      } catch (error) {
        console.error("프로필 로드 실패:", error)
      }
      setLoading(false)
    }
    loadProfileData()
  }, [])

  const levelInfo = currentProfile ? calculateLevel(currentProfile.total_exp || 0) : null
  const avatar = currentProfile ? getAvatar(currentProfile.avatarId) : null
  const [imgError, setImgError] = useState(false)

  return (
    <header className="relative z-10 flex items-center justify-between p-6 md:p-8">
      <Link href="/" className="flex items-center gap-1 group">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/HearOLogo.png"
          alt="HearO"
          className="h-36 w-auto transition-transform group-hover:scale-105"
        />
        <div className="flex flex-col -ml-1">
          <span
            className="text-4xl font-bold tracking-tight bg-gradient-to-r from-violet-400 via-purple-400 to-fuchsia-400 bg-clip-text text-transparent leading-none"
          >
            HearO
          </span>
          <span className="text-sm text-muted-foreground/70 tracking-widest uppercase">
            Rehab RPG
          </span>
        </div>
      </Link>

      {loading ? (
        <div className="flex items-center gap-3 px-5 py-3 rounded-full bg-muted/40 border border-border/40 backdrop-blur-sm">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {currentProfile && levelInfo && avatar ? (
            <Link href="/profiles">
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-gradient-to-br from-gray-900 via-black to-gray-900 border border-yellow-500/30 hover:scale-105 hover:border-yellow-500/50 transition-all duration-200 cursor-pointer shadow-lg shadow-yellow-500/20">
                {/* 아바타 + 레벨 뱃지 */}
                <div className="relative flex-shrink-0">
                  <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-yellow-400/80 ring-2 ring-yellow-600/30 shadow-lg shadow-yellow-500/20">
                    {!imgError ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatar.image}
                        alt={avatar.name}
                        className="w-full h-full object-cover"
                        onError={() => setImgError(true)}
                      />
                    ) : (
                      <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${avatar.gradient} text-2xl`}>
                        {avatar.emoji}
                      </div>
                    )}
                  </div>
                  <span className="absolute -bottom-2 -right-2 bg-black border border-yellow-500 text-yellow-400 text-xs font-bold px-2 py-0.5 rounded-full shadow-md min-w-[2rem] text-center">
                    {levelInfo.level}
                  </span>
                </div>

                {/* 닉네임 + 경험치 */}
                <div className="flex flex-col min-w-0">
                  <span className="text-base font-bold text-yellow-50 truncate">{currentProfile.nickname}</span>
                  <div className="w-24 h-2 rounded-full bg-gray-800/50 overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-yellow-600 to-yellow-400 transition-all duration-500"
                      style={{ width: `${Math.max(4, levelInfo.progress * 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-gray-300 mt-0.5">
                    {levelInfo.currentExp}/{levelInfo.nextLevelExp} EXP
                  </span>
                </div>
              </div>
            </Link>
          ) : hasProfiles ? (
            <Link href="/profiles">
              <Button variant="outline" size="lg" className="bg-muted/40 border-border/40 backdrop-blur-sm hover:bg-muted/60 text-lg px-6 py-3">
                <Users className="w-6 h-6 mr-2" />
                프로필 선택
              </Button>
            </Link>
          ) : (
            <Link href="/profiles">
              <Button size="lg" className="bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-lg hover:opacity-90 text-lg px-6 py-3">
                시작하기
              </Button>
            </Link>
          )}
        </div>
      )}
    </header>
  )
}
