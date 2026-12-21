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

/** BAN_USER với POST/COMMENT = khóa tác giả của nội dung. */
export function allowedActions(type: ReportTargetType): ModerationAction[] {
  switch (type) {
    case 'USER':
      return ['NONE', 'BAN_USER'];
    case 'POST':
    case 'COMMENT':
      return ['NONE', 'REMOVE_CONTENT', 'BAN_USER'];
    case 'SPACE':
      return ['NONE', 'CLOSE_SPACE'];
  }
}
