import type { ReportStatus, ReportTargetType } from '@prisma/client';

const NEXT: Record<ReportStatus, readonly ReportStatus[]> = {
  PENDING: ['REVIEWED', 'RESOLVED', 'REJECTED'],
  REVIEWED: ['RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

export function canTransition(from: ReportStatus, to: ReportStatus): boolean {
  return NEXT[from].includes(to);
}

export type ModerationAction = 'NONE' | 'REMOVE_CONTENT' | 'BAN_USER' | 'CLOSE_SPACE';

/** BAN_USER với POST/COMMENT = khóa tác giả của nội dung. REMOVE_CONTENT với USER = gỡ ảnh đại diện và ảnh bìa. */
export function allowedActions(type: ReportTargetType): ModerationAction[] {
  switch (type) {
    case 'USER':
      return ['NONE', 'REMOVE_CONTENT', 'BAN_USER'];
    case 'POST':
    case 'COMMENT':
      return ['NONE', 'REMOVE_CONTENT', 'BAN_USER'];
    case 'SPACE':
      return ['NONE', 'CLOSE_SPACE'];
  }
}

/** Báo cáo còn chờ admin: PENDING hoặc REVIEWED (BR-F12-03, BR-F12-07). */
export const OPEN_REPORT_STATUSES = ['PENDING', 'REVIEWED'] as const satisfies readonly ReportStatus[];

export function isOpenReport(status: ReportStatus): boolean {
  return (OPEN_REPORT_STATUSES as readonly ReportStatus[]).includes(status);
}

export type ReportBlocker = 'SELF' | 'OTHER_REQUIRES_DESCRIPTION';

/** BR-F12-02, BR-F12-04: lỗi dữ liệu của một báo cáo mới, trước khi tra đối tượng. */
export function reportBlocker(input: { reporterId: string; ownerId: string | null; reason: string; description: string }): ReportBlocker | null {
  if (input.ownerId === input.reporterId) return 'SELF';
  if (input.reason === 'OTHER' && !input.description.trim()) return 'OTHER_REQUIRES_DESCRIPTION';
  return null;
}
