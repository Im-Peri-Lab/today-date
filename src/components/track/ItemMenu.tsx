'use client'

import { MoreVertical, Pencil, FolderInput, CalendarCheck, CalendarPlus, Copy, Trash2, CheckCircle2, Undo2, Calendar } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { STATUS_MENU_LABELS } from '@/lib/labels'
import type { Status } from '@/types'
import styles from '@/components/screens.module.css'

interface ItemMenuProps {
  status: Status
  /** 방문 예정일(ISO). 위시리스트 항목에서만 의미 있음 */
  plannedAt?: string | null
  /** 정보 수정 → 상세의 등록 정보 블록을 편집모드로 연다 */
  onEditInfo: () => void
  /** 카테고리 변경 → 바텀시트에서 고르면 즉시 저장(정보 수정 화면 진입 없음) */
  onChangeCategory: () => void
  /** 기록 수정 → 상세의 방문 기록 블록을 편집모드로 연다 (다녀온 곳 전용) */
  onEditVisit: () => void
  /** 복사하기 → 등록 정보만 prefill 한 신규 폼으로 이동 (DB 즉시 생성 없음) */
  onDuplicate: () => void
  /** 캘린더에 추가 — 날짜(예정일·방문일)가 있는 항목에서만 넘긴다. 없으면 항목을 그리지 않는다. */
  onAddToCalendar?: () => void
  onDelete: () => void
  onMarkVisited: () => void
  onRevert: () => void
  /** 방문 예정일 항목 — 값 없으면 등록 다이얼로그, 있으면 확인 후 지우기("방문예정일 지우기"). 수정은 상세 연필에서만 */
  onEditPlanned: () => void
}

export function ItemMenu({
  status,
  plannedAt,
  onEditInfo,
  onChangeCategory,
  onEditVisit,
  onDuplicate,
  onAddToCalendar,
  onDelete,
  onMarkVisited,
  onRevert,
  onEditPlanned,
}: ItemMenuProps) {
  const isVisited = status === 'visited'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<button type="button" className={styles.iconBtn} aria-label="더보기" />}
      >
        <MoreVertical className="h-5 w-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={onEditInfo}>
          <Pencil />
          정보 수정
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onChangeCategory}>
          <FolderInput />
          카테고리 변경
        </DropdownMenuItem>
        {/* 기록 수정은 방문 기록이 있는 '다녀온 곳'에서만 노출 */}
        {isVisited && (
          <DropdownMenuItem onClick={onEditVisit}>
            <CalendarCheck />
            기록 수정
          </DropdownMenuItem>
        )}
        {/* 복사하기 — 정보/기록 수정과 같은 편집·생성 계열, 상태 변경보다 위 */}
        <DropdownMenuItem onClick={onDuplicate}>
          <Copy />
          복사하기
        </DropdownMenuItem>
        {onAddToCalendar && (
          <DropdownMenuItem onClick={onAddToCalendar}>
            <CalendarPlus />
            캘린더에 추가
          </DropdownMenuItem>
        )}
        {/* 방문 예정일 — 위시리스트 전용. 값이 없으면 등록 진입, 있으면 방문예정일 지우기(확인 후 지움) */}
        {!isVisited && (
          <DropdownMenuItem onClick={onEditPlanned}>
            <Calendar />
            {plannedAt ? '방문예정일 지우기' : '언제 갈까요?'}
          </DropdownMenuItem>
        )}
        {isVisited ? (
          <DropdownMenuItem onClick={onRevert}>
            <Undo2 />
            {STATUS_MENU_LABELS.wishlist}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={onMarkVisited}>
            <CheckCircle2 />
            {STATUS_MENU_LABELS.visited}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 />
          삭제
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
