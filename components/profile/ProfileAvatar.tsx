"use client"

import { useState } from "react"
import { getAvatar } from "@/lib/avatars"

interface ProfileAvatarProps {
  avatarId: string
  level?: number
  size?: "sm" | "md" | "lg" | "xl" | "2xl"
  className?: string
  showLevel?: boolean
}

const sizeMap = {
  sm: "w-8 h-8 text-lg",
  md: "w-12 h-12 text-2xl",
  lg: "w-16 h-16 text-3xl",
  xl: "w-24 h-24 text-5xl",
  "2xl": "w-32 h-32 text-6xl",
}

const badgeSizeMap = {
  sm: "w-4 h-4 text-[8px] -bottom-0.5 -right-0.5",
  md: "w-5 h-5 text-[9px] -bottom-0.5 -right-0.5",
  lg: "w-6 h-6 text-[10px] -bottom-1 -right-1",
  xl: "w-8 h-8 text-xs -bottom-1 -right-1",
  "2xl": "w-9 h-9 text-sm -bottom-1 -right-1",
}

export default function ProfileAvatar({
  avatarId,
  level,
  size = "md",
  className = "",
  showLevel = false,
}: ProfileAvatarProps) {
  const avatar = getAvatar(avatarId)
  const [imgError, setImgError] = useState(false)
  const sizeClass = sizeMap[size]
  const badgeClass = badgeSizeMap[size]

  return (
    <div className={`relative inline-flex ${className}`}>
      <div
        className={`rounded-xl overflow-hidden flex items-center justify-center bg-gradient-to-br ${avatar.gradient} border-2 border-yellow-400/80 ring-2 ring-yellow-600/30 shadow-lg shadow-yellow-500/20 ${sizeClass}`}
      >
        {!imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar.image}
            alt={avatar.name}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{avatar.emoji}</span>
        )}
      </div>

      {/* 레벨 뱃지 */}
      {showLevel && level != null && (
        <div
          className={`absolute ${badgeClass} rounded-full bg-black border border-yellow-500 flex items-center justify-center font-bold text-yellow-400 shadow-md`}
        >
          {level}
        </div>
      )}
    </div>
  )
}
