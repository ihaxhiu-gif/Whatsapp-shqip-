import React from "react";

interface UserAvatarProps {
  name: string;
  initials: string;
  color: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  online?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "w-7 h-7 text-[11px]",
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-20 h-20 text-2xl",
};

const DOT_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "w-2 h-2",
  sm: "w-2.5 h-2.5",
  md: "w-3 h-3",
  lg: "w-3.5 h-3.5",
  xl: "w-4 h-4",
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  initials,
  color,
  avatarUrl,
  size = "md",
  online = false,
  className = "",
}) => {
  return (
    <div className={`relative shrink-0 ${className}`}>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover shadow-xs bg-slate-200 dark:bg-slate-700`}
        />
      ) : (
        <div
          className={`${SIZE_CLASSES[size]} rounded-full flex items-center justify-center font-semibold text-white shadow-xs`}
          style={{ backgroundColor: color || "#008069" }}
        >
          {initials}
        </div>
      )}
      {online && (
        <span
          className={`absolute bottom-0 right-0 ${DOT_CLASSES[size]} rounded-full bg-emerald-500 border-2 border-white dark:border-[#111b21]`}
        />
      )}
    </div>
  );
};
