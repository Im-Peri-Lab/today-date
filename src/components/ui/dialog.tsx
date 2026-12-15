"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { useDialogHistory } from "@/hooks/useDialogHistory"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"
import styles from "../screens.module.css"

/**
 * 모든 다이얼로그·바텀시트의 공용 루트. 열린 동안 history 항목을 하나 유지해 뒤로가기(Android
 * 버튼·제스처, iOS 스와이프) 1회에 이 다이얼로그만 닫는다(src/hooks/useDialogHistory.ts).
 * 뒤로가기 닫힘은 소비처의 onOpenChange(false) 로 전달되므로 저장 중 잠금 등 기존 가드가 그대로 적용된다.
 * 단 onHistoryBack 을 주면 뒤로가기 닫힘(기록 항목이 건너뛰어져 화면을 떠나는 경우 포함)은 onOpenChange 대신
 * 그것만 부른다 — 버튼 닫힘과 뒤로가기 닫힘의 후속 동작이 달라야 하는 다이얼로그용(CalendarTitlePrefixDialog).
 */
function Dialog({
  onHistoryBack,
  ...props
}: DialogPrimitive.Root.Props & { onHistoryBack?: () => void }) {
  const { open = false, onOpenChange } = props
  useDialogHistory(open, () => {
    if (onHistoryBack) {
      onHistoryBack()
      return
    }
    // 소비처는 첫 인자(open)만 사용한다. Base UI 이벤트 상세는 뒤로가기에 대응하는 값이 없어 비워 둔다.
    onOpenChange?.(false, undefined as unknown as DialogPrimitive.Root.ChangeEventDetails)
  })
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        styles.dialogOverlay,
        "fixed inset-0 isolate z-50 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          styles.dialogPopup,
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-[var(--s-card-bg,#ffffff)] p-4 text-sm text-[color:var(--s-ink,#1a1033)] ring-1 ring-[var(--s-card-border,rgba(0,0,0,0.06))] duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className={cn(
                  "absolute top-2 right-2 hover:text-[color:var(--s-accent,#1a1033)]",
                  styles.dialogCloseBtn
                )}
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">닫기</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t border-[var(--s-divider,rgba(0,0,0,0.08))] bg-[var(--s-track,#fafafa)] p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          닫기
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        // 다이얼로그 전용 제목 위계: 좁은 박스에 맞춰 페이지 h1(~27px)보다 한 단계 작은 20px.
        // 페이지 제목과 억지로 통일하지 않음(스킬 §6은 메인 화면 h1 전용).
        "font-heading text-xl leading-snug font-semibold tracking-[-0.01em]",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-[color:var(--s-sub,#6b7280)] *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-[color:var(--s-ink,#1a1033)]",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
