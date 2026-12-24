import { hg } from "../design/tokens"
import type { SyncStatus, Lang } from "../types"
import { t } from "../types"

export default function SyncBadge({
  status,
  lang,
}: {
  status: SyncStatus
  lang: Lang
}) {
  const cfg = {
    synced: {
      dot: hg.green,
      label: t("synced", lang),
      bg: hg.greenTint,
      border: hg.greenLight,
      ink: hg.green,
    },
    pending: {
      dot: hg.gold,
      label: t("syncPending", lang),
      bg: hg.sand,
      border: hg.goldLight,
      ink: hg.goldInk,
    },
    offline: {
      dot: hg.quiet,
      label: t("offline", lang),
      bg: hg.linen,
      border: hg.line,
      ink: hg.quiet,
    },
  }[status]

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold shadow-[0_8px_18px_rgba(58,36,18,0.04)]"
      style={{
        background: cfg.bg,
        borderColor: cfg.border,
        color: cfg.ink,
        fontFamily: "'Nunito', sans-serif",
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{
          background: cfg.dot,
          animation:
            status === "pending" ? "pulse-soft 2s infinite" : undefined,
        }}
      />
      <span>{cfg.label}</span>
    </div>
  )
}
