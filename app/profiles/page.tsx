"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Plus, Trash2, Play, Gamepad2, ChevronLeft, Loader2, Check, Lock, Star, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Profile,
  getProfiles,
  createProfile,
  deleteProfile,
  updateProfile,
  setCurrentProfile,
  MAX_PROFILES,
} from "@/lib/profiles"
import {
  AVATAR_OPTIONS,
  AVATAR_CATEGORIES,
  getAvatar,
  calculateLevel,
} from "@/lib/avatars"
import ProfileAvatar from "@/components/ProfileAvatar"

// 아바타 선택 그리드 (생성/편집 공용)
function AvatarGrid({
  selectedAvatarId,
  onSelect,
  avatarFilter,
  onFilterChange,
  playerLevel,
}: {
  selectedAvatarId: string
  onSelect: (id: string) => void
  avatarFilter: string
  onFilterChange: (f: string) => void
  playerLevel: number
}) {
  const filteredAvatars = avatarFilter === "all"
    ? AVATAR_OPTIONS
    : AVATAR_OPTIONS.filter((a) => a.category === avatarFilter)

  return (
    <div>
      <Label className="text-muted-foreground">캐릭터 선택</Label>

      <div className="flex gap-2 mt-2 mb-3">
        {AVATAR_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onFilterChange(cat.id)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
              avatarFilter === cat.id
                ? "bg-primary text-primary-foreground"
                : "bg-muted/40 text-muted-foreground hover:bg-muted/60"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-3">
        {filteredAvatars.map((avatar) => {
          const isSelected = selectedAvatarId === avatar.id
          const isLocked = avatar.unlockLevel > playerLevel

          return (
            <button
              key={avatar.id}
              type="button"
              onClick={() => {
                if (!isLocked) onSelect(avatar.id)
              }}
              disabled={isLocked}
              className={`relative p-2 rounded-xl border-2 transition-all ${
                isLocked
                  ? "border-border/20 opacity-50 cursor-not-allowed"
                  : isSelected
                  ? "border-primary bg-primary/10 scale-105 shadow-lg"
                  : "border-border/40 hover:border-border/60 hover:bg-muted/30"
              }`}
            >
              {isSelected && !isLocked && (
                <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary flex items-center justify-center z-10">
                  <Check className="w-3 h-3 text-white" />
                </div>
              )}

              {isLocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-10 rounded-xl bg-black/40">
                  <Lock className="w-4 h-4 text-white/80 mb-0.5" />
                  <span className="text-[9px] text-white/80 font-bold">
                    Lv.{avatar.unlockLevel}
                  </span>
                </div>
              )}

              <div className={isLocked ? "grayscale" : ""}>
                <ProfileAvatar avatarId={avatar.id} size="lg" className="w-full h-auto aspect-square mx-auto" />
              </div>
              <p className="text-[10px] text-center mt-1 font-medium truncate">
                {avatar.name}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function ProfilesPage() {
  const router = useRouter()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [newNickname, setNewNickname] = useState("")
  const [selectedAvatarId, setSelectedAvatarId] = useState(AVATAR_OPTIONS[0].id)
  const [avatarFilter, setAvatarFilter] = useState<string>("all")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)

  // 편집 모드
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null)
  const [editNickname, setEditNickname] = useState("")
  const [editAvatarId, setEditAvatarId] = useState("")
  const [editFilter, setEditFilter] = useState<string>("all")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    loadProfiles()
  }, [])

  const loadProfiles = async () => {
    setIsLoading(true)
    try {
      const data = await getProfiles()
      setProfiles(data)
    } catch (error) {
      console.error("프로필 로드 실패:", error)
    }
    setIsLoading(false)
  }

  const handleSelectProfile = (profile: Profile) => {
    setCurrentProfile(profile.id)
    router.push("/adventure")
  }

  const handleCreateProfile = async () => {
    if (newNickname.trim().length < 2) return
    if (profiles.length >= MAX_PROFILES) return

    const avatar = getAvatar(selectedAvatarId)

    setIsCreating(true)
    try {
      await createProfile(newNickname.trim(), selectedAvatarId, avatar.emoji)
      await loadProfiles()
      setNewNickname("")
      setSelectedAvatarId(AVATAR_OPTIONS[0].id)
      setAvatarFilter("all")
      setIsDialogOpen(false)
    } catch (error) {
      console.error("프로필 생성 실패:", error)
    }
    setIsCreating(false)
  }

  const handleDeleteProfile = async (id: string) => {
    try {
      await deleteProfile(id)
      await loadProfiles()
    } catch (error) {
      console.error("프로필 삭제 실패:", error)
    }
    setDeleteConfirmId(null)
  }

  const openEditDialog = (profile: Profile) => {
    setEditingProfile(profile)
    setEditNickname(profile.nickname)
    setEditAvatarId(profile.avatarId)
    setEditFilter("all")
  }

  const handleSaveEdit = async () => {
    if (!editingProfile) return
    if (editNickname.trim().length < 2) return

    const avatar = getAvatar(editAvatarId)

    setIsSaving(true)
    try {
      await updateProfile(editingProfile.id, {
        nickname: editNickname.trim(),
        avatarId: editAvatarId,
        avatar_emoji: avatar.emoji,
      })
      await loadProfiles()
      setEditingProfile(null)
    } catch (error) {
      console.error("프로필 수정 실패:", error)
    }
    setIsSaving(false)
  }

  const filteredAvatars = avatarFilter === "all"
    ? AVATAR_OPTIONS
    : AVATAR_OPTIONS.filter((a) => a.category === avatarFilter)

  const selectedAvatar = getAvatar(selectedAvatarId)
  const editAvatar = getAvatar(editAvatarId)
  const editLevel = editingProfile ? calculateLevel(editingProfile.total_exp || 0) : null

  return (
    <div className="min-h-screen epic-gradient flex flex-col items-center justify-center p-4">
      {/* 뒤로가기 */}
      <div className="absolute top-4 left-4">
        <Link href="/">
          <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground">
            <ChevronLeft className="w-4 h-4" />
            홈으로
          </Button>
        </Link>
      </div>

      {/* 로고 */}
      <div className="mb-12 text-center">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent mb-2">
          HearO
        </h1>
        <p className="text-muted-foreground">누가 플레이하나요?</p>
      </div>

      {/* 로딩 */}
      {isLoading && (
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p>프로필 불러오는 중...</p>
        </div>
      )}

      {/* 프로필 그리드 */}
      {!isLoading && (
        <div className="flex flex-wrap justify-center gap-6 max-w-4xl">
          {profiles.map((profile) => {
            const levelInfo = calculateLevel(profile.total_exp || 0)

            return (
              <div key={profile.id} className="group relative">
                {/* 삭제 확인 */}
                {deleteConfirmId === profile.id ? (
                  <div className="w-40 h-56 flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-black to-gray-900 rounded-xl p-3 border border-yellow-500/30">
                    <p className="text-yellow-50 text-sm text-center mb-3">삭제할까요?</p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDeleteProfile(profile.id)}
                      >
                        삭제
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteConfirmId(null)}
                      >
                        취소
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => handleSelectProfile(profile)}
                    className="cursor-pointer transition-transform hover:scale-105 w-40"
                  >
                    {/* 아바타 + 레벨 */}
                    <div className="relative mb-2 flex justify-center">
                      <ProfileAvatar
                        avatarId={profile.avatarId}
                        level={levelInfo.level}
                        size="2xl"
                        showLevel
                      />
                      {/* 호버 시 플레이 아이콘 */}
                      <div className="absolute inset-0 flex justify-center">
                        <div className="w-32 h-32 rounded-xl bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Play className="w-12 h-12 text-yellow-400" />
                        </div>
                      </div>
                    </div>

                    {/* 닉네임 + 레벨 뱃지 */}
                    <div className="text-center">
                      <p className="text-yellow-50 font-bold truncate">
                        {profile.nickname}
                      </p>
                      <div className="flex items-center justify-center gap-1.5 mt-0.5">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black border border-yellow-500 text-yellow-400">
                          Lv.{levelInfo.level}
                        </span>
                        <span className="text-[10px] text-yellow-500/70">
                          {levelInfo.title}
                        </span>
                      </div>
                    </div>

                    {/* 경험치 바 */}
                    <div className="mt-2 px-2">
                      <div className="w-full h-1.5 rounded-full bg-gray-800/50 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-yellow-600 to-yellow-400 transition-all"
                          style={{ width: `${levelInfo.progress * 100}%` }}
                        />
                      </div>
                      <p className="text-[9px] text-gray-300 text-center mt-0.5">
                        {levelInfo.currentExp} / {levelInfo.nextLevelExp} EXP
                      </p>
                    </div>

                    {/* 통계 */}
                    <div className="flex justify-center gap-3 mt-1.5 text-xs text-gray-300">
                      <span className="flex items-center gap-1">
                        <Star className="w-3 h-3 text-yellow-500" />
                        {(profile.total_exp || 0).toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <Gamepad2 className="w-3 h-3 text-yellow-500" />
                        {profile.total_games || 0}
                      </span>
                    </div>

                    {/* 편집 버튼 */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditDialog(profile)
                      }}
                      className="absolute -top-2 -left-2 w-7 h-7 bg-yellow-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    >
                      <Pencil className="w-3.5 h-3.5 text-black" />
                    </button>

                    {/* 삭제 버튼 */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteConfirmId(profile.id)
                      }}
                      className="absolute -top-2 -right-2 w-7 h-7 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-white" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {/* 프로필 추가 버튼 */}
          {profiles.length < MAX_PROFILES && (
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <div className="cursor-pointer transition-transform hover:scale-105 w-40">
                  <div className="w-32 h-32 mx-auto rounded-xl border-2 border-dashed border-border/60 flex items-center justify-center mb-2 hover:border-primary/60 transition-colors">
                    <Plus className="w-14 h-14 text-muted-foreground" />
                  </div>
                  <p className="text-muted-foreground text-center text-sm">프로필 추가</p>
                </div>
              </DialogTrigger>
              <DialogContent className="bg-card border-border max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="text-foreground">새 프로필 만들기</DialogTitle>
                </DialogHeader>
                <div className="space-y-5 pt-4">
                  <div>
                    <Label htmlFor="nickname" className="text-muted-foreground">닉네임</Label>
                    <Input
                      id="nickname"
                      value={newNickname}
                      onChange={(e) => setNewNickname(e.target.value)}
                      placeholder="닉네임을 입력하세요"
                      className="mt-2 bg-input border-border text-foreground"
                      maxLength={20}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !isCreating) handleCreateProfile()
                      }}
                    />
                    <p className="text-xs text-muted-foreground mt-1">2-20자 사이로 입력해주세요</p>
                  </div>

                  <AvatarGrid
                    selectedAvatarId={selectedAvatarId}
                    onSelect={setSelectedAvatarId}
                    avatarFilter={avatarFilter}
                    onFilterChange={setAvatarFilter}
                    playerLevel={1}
                  />

                  {newNickname.trim().length >= 2 && (
                    <div className="flex items-center gap-4 p-4 bg-gradient-to-br from-gray-900 via-black to-gray-900 rounded-xl border border-yellow-500/30">
                      <ProfileAvatar avatarId={selectedAvatarId} size="lg" showLevel level={1} />
                      <div>
                        <p className="text-yellow-50 font-bold text-lg">{newNickname.trim()}</p>
                        <p className="text-gray-300 text-sm">{selectedAvatar.description}</p>
                        <p className="text-xs text-yellow-500/70 mt-0.5">Lv.1 초보 재활러</p>
                      </div>
                    </div>
                  )}

                  <Button
                    onClick={handleCreateProfile}
                    disabled={newNickname.trim().length < 2 || isCreating}
                    className="w-full"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        생성 중...
                      </>
                    ) : (
                      "프로필 만들기"
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}

      {/* 프로필 편집 다이얼로그 */}
      <Dialog open={editingProfile !== null} onOpenChange={(open) => { if (!open) setEditingProfile(null) }}>
        <DialogContent className="bg-card border-border max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">프로필 수정</DialogTitle>
          </DialogHeader>
          {editingProfile && editLevel && (
            <div className="space-y-5 pt-4">
              {/* 현재 프로필 미리보기 */}
              <div className="flex items-center gap-4 p-4 bg-gradient-to-br from-gray-900 via-black to-gray-900 rounded-xl border border-yellow-500/30">
                <ProfileAvatar avatarId={editAvatarId} level={editLevel.level} size="xl" showLevel />
                <div className="flex-1">
                  <p className="text-yellow-50 font-bold text-lg">{editNickname || editingProfile.nickname}</p>
                  <p className="text-gray-300 text-sm">{editAvatar.description}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black border border-yellow-500 text-yellow-400">
                      Lv.{editLevel.level}
                    </span>
                    <span className="text-xs text-yellow-500/70">{editLevel.title}</span>
                  </div>
                </div>
              </div>

              {/* 닉네임 수정 */}
              <div>
                <Label htmlFor="edit-nickname" className="text-muted-foreground">닉네임</Label>
                <Input
                  id="edit-nickname"
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  placeholder="닉네임을 입력하세요"
                  className="mt-2 bg-input border-border text-foreground"
                  maxLength={20}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isSaving) handleSaveEdit()
                  }}
                />
              </div>

              {/* 아바타 선택 */}
              <AvatarGrid
                selectedAvatarId={editAvatarId}
                onSelect={setEditAvatarId}
                avatarFilter={editFilter}
                onFilterChange={setEditFilter}
                playerLevel={editLevel.level}
              />

              {/* 저장/취소 */}
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setEditingProfile(null)}
                  className="flex-1"
                >
                  취소
                </Button>
                <Button
                  onClick={handleSaveEdit}
                  disabled={editNickname.trim().length < 2 || isSaving}
                  className="flex-1"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      저장 중...
                    </>
                  ) : (
                    "저장"
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 안내 메시지 */}
      {!isLoading && profiles.length === 0 && (
        <p className="text-muted-foreground mt-8 text-center">
          아직 프로필이 없습니다.<br />
          프로필을 추가해서 모험을 시작하세요!
        </p>
      )}

      {!isLoading && profiles.length >= MAX_PROFILES && (
        <p className="text-muted-foreground mt-8 text-sm">
          최대 {MAX_PROFILES}개의 프로필을 만들 수 있습니다
        </p>
      )}
    </div>
  )
}
