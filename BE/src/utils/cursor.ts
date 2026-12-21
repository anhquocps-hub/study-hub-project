import { BadRequestError } from './errors.js';

/** Cursor keyset (createdAt, id) — FE coi là chuỗi opaque (FE/src/shared/lib/pagination.ts). */
export interface Cursor {
  createdAt: string;
  id: string;
}

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

export function parseLimit(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

export function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ createdAt: row.createdAt.toISOString(), id: row.id })).toString('base64url');
}

export function decodeCursor(raw: string | undefined | null): Cursor | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    const v = value as Partial<Cursor>;
    if (typeof v.createdAt === 'string' && typeof v.id === 'string' && !Number.isNaN(Date.parse(v.createdAt))) {
      return { createdAt: v.createdAt, id: v.id };
    }
  } catch {
    // rơi xuống throw bên dưới
  }
  throw new BadRequestError('Tham số cursor không hợp lệ.');
}

/** Điều kiện "đứng sau cursor" cho orderBy [{ createdAt: 'desc' }, { id: 'desc' }]. */
export function afterCursor(cursor: Cursor | null) {
  if (!cursor) return {};
  const at = new Date(cursor.createdAt);
  return { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] };
}

export const NEWEST_FIRST = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

/** Điều kiện "đứng sau cursor" cho orderBy [{ createdAt: 'asc' }, { id: 'asc' }]. */
export function afterCursorAsc(cursor: Cursor | null) {
  if (!cursor) return {};
  const at = new Date(cursor.createdAt);
  return { OR: [{ createdAt: { gt: at } }, { createdAt: at, id: { gt: cursor.id } }] };
}

export const OLDEST_FIRST = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

/** rows phải được query với take = limit + 1. */
export function toPage<T extends { createdAt: Date; id: string }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
}
