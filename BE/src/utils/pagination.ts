/** Phân trang page/limit cho các bảng của Admin, cùng shape với GET /users. */
export interface PageQuery {
  page: number;
  limit: number;
}

export function skipTake({ page, limit }: PageQuery) {
  return { skip: (page - 1) * limit, take: limit };
}

export function toPaged<T>(items: T[], total: number, { page, limit }: PageQuery) {
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
