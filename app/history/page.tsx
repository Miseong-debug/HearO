"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CalendarClock, Play, Star, Sword, Rocket, Skull, Heart, User, ChevronDown } from "lucide-react"
import { Header } from "@/components/common"
import { getGameHistory, GameHistory, Theme } from "@/lib/gameHistory"
import { getProfiles, getCurrentProfileId, setCurrentProfile, Profile } from "@/lib/profiles"
import { calculateLevel } from "@/lib/avatars"
import { ProfileAvatar } from "@/components/profile"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const themeIcons: Record<Theme, React.ReactNode> = {
  dungeon: <Sword className="w-4 h-4" />,
  space: <Rocket className="w-4 h-4" />,
  zombie: <Skull className="w-4 h-4" />,
  healing: <Heart className="w-4 h-4" />
}

const themeNames: Record<Theme, string> = {
  dungeon: "던전/판타지",
  space: "우주/SF",
  zombie: "좀비 서바이벌",
  healing: "일상/힐링"
}

const themeColors: Record<Theme, string> = {
  dungeon: "from-purple-500 to-indigo-600",
  space: "from-blue-500 to-cyan-500",
  zombie: "from-green-600 to-emerald-500",
  healing: "from-pink-400 to-rose-500"
}

export default function HistoryPage() {
  const [records, setRecords] = useState<GameHistory[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [currentProfile, setCurrentProfileState] = useState<Profile | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)

  const loadData = useCallback(async () => {
    try {
      // 프로필 목록 로드
      const profileList = await getProfiles()
      setProfiles(profileList)

      // 현재 프로필 ID로 프로필 찾기
      const currentId = getCurrentProfileId()
      const current = profileList.find(p => p.id === currentId) || profileList[0] || null
      setCurrentProfileState(current)

      // 현재 프로필의 기록 로드
      if (current) {
        const histories = await getGameHistory(current.id)
        setRecords(histories)
      }
    } catch {
      console.error("데이터 로드 실패")
    }
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleProfileChange = async (profile: Profile) => {
    setCurrentProfile(profile.id)
    setCurrentProfileState(profile)

    // 해당 프로필의 기록 로드
    const histories = await getGameHistory(profile.id)
    setRecords(histories)
  }

  const formatDate = (isoString: string) => {
    const date = new Date(isoString)
    return date.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    })
  }

  return (
    <main className="min-h-screen epic-gradient relative overflow-hidden">
      {/* 헤더 */}
      <Header />

      <div className="relative z-10 max-w-4xl mx-auto space-y-6 md:space-y-8 px-4 md:px-8 pb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl md:text-4xl font-black tracking-tight bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent drop-shadow-[0_0_18px_oklch(0.7_0.25_260_/_0.6)]">
              모험 기록
            </h1>
            <p className="text-sm md:text-base text-muted-foreground">
              당신이 완료한 모험들을 확인하세요
            </p>
          </div>

          {/* 프로필 선택 드롭다운 */}
          {profiles.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2 bg-gradient-to-br from-gray-900 via-black to-gray-900 border-yellow-500/30 text-yellow-50 hover:border-yellow-500/50">
                  {currentProfile ? (
                    <ProfileAvatar avatarId={currentProfile.avatarId} level={calculateLevel(currentProfile.total_exp || 0).level} size="sm" showLevel className="w-6 h-6" />
                  ) : (
                    <User className="w-4 h-4 text-yellow-400" />
                  )}
                  <span>{currentProfile?.nickname || "프로필 선택"}</span>
                  <ChevronDown className="w-4 h-4 text-yellow-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-gradient-to-br from-gray-900 via-black to-gray-900 border-yellow-500/30">
                {profiles.map((profile) => (
                  <DropdownMenuItem
                    key={profile.id}
                    onClick={() => handleProfileChange(profile)}
                    className={`gap-2 cursor-pointer text-gray-300 hover:text-yellow-50 ${
                      currentProfile?.id === profile.id ? "bg-yellow-500/10" : ""
                    }`}
                  >
                    <ProfileAvatar avatarId={profile.avatarId} level={calculateLevel(profile.total_exp || 0).level} size="sm" showLevel className="w-6 h-6" />
                    <span>{profile.nickname}</span>
                    {currentProfile?.id === profile.id && (
                      <span className="text-xs text-yellow-400 ml-auto">현재</span>
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/adventure">
            <Button className="h-10 bg-gradient-to-r from-primary via-accent to-secondary text-xs md:text-sm">
              <Play className="w-4 h-4 mr-1" />
              새로운 모험 시작하기
            </Button>
          </Link>
        </div>

        {/* 기록 리스트 */}
        <section className="space-y-4">
          {isLoaded && records.length > 0 && records.map((rec) => (
            <Card
              key={rec.id}
              className="relative overflow-hidden backdrop-blur-2xl bg-card/40 border border-border/40 rounded-3xl shadow-[0_0_30px_oklch(0.65_0.25_285_/_0.25)]"
            >
              <div
                className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${themeColors[rec.theme]}`}
                aria-hidden
              />
              <div
                className="absolute inset-0 pointer-events-none opacity-10"
                style={{
                  background:
                    "radial-gradient(circle at 0% 0%, oklch(0.65 0.25 285 / 0.5), transparent 60%)",
                }}
              />

              <CardHeader className="relative z-10 flex flex-row items-start justify-between gap-4">
                <div className="space-y-2">
                  <CardTitle className="flex items-center gap-2 text-base md:text-lg">
                    <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${themeColors[rec.theme]} flex items-center justify-center text-white`}>
                      {themeIcons[rec.theme]}
                    </div>
                    {rec.chapterTitle}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-4 text-xs md:text-sm">
                    <span className="flex items-center gap-1">
                      <CalendarClock className="w-4 h-4" />
                      {formatDate(rec.completedAt)}
                    </span>
                    <span className="text-muted-foreground">
                      {themeNames[rec.theme]}
                    </span>
                  </CardDescription>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1 text-amber-400">
                    <Star className="w-5 h-5 fill-current" />
                    <span className="text-xl font-bold">{rec.totalExp}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {rec.eventCount}개 이벤트 클리어
                  </p>
                </div>
              </CardHeader>

              <CardContent className="relative z-10">
                <div className="flex justify-end">
                  <Link href={`/adventure`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 bg-muted/40 border-border/40 hover:bg-muted/60 text-xs"
                    >
                      <Play className="w-3 h-3 mr-1" />
                      다시 도전하기
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}

          {isLoaded && records.length === 0 && (
            <Card className="backdrop-blur-xl bg-card/40 border-border/40 rounded-3xl">
              <CardContent className="p-12 text-center">
                <p className="text-muted-foreground mb-4">
                  {currentProfile
                    ? `${currentProfile.nickname}님의 모험 기록이 없습니다`
                    : "아직 완료한 모험이 없습니다"}
                </p>
                <Link href="/adventure">
                  <Button className="bg-gradient-to-r from-primary via-accent to-secondary">
                    <Play className="w-4 h-4 mr-2" />
                    첫 모험 시작하기
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {!isLoaded && (
            <div className="text-center py-12">
              <p className="text-muted-foreground">로딩 중...</p>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
