export function slugify(text: string): string {
    return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Bỏ dấu để tìm kiếm: "co so" vẫn tìm ra "Cơ sở". Khác slugify: giữ lại ký hiệu như + và #. */
export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase().trim();
}

/** Khóa so sánh tên, để chống trùng. Giống slugify nhưng giữ + và #, và giữ mọi loại chữ (日本語). */
export function nameKey(name: string): string {
  return normalizeSearch(name).replace(/[^\p{L}\p{N}+#]+/gu, '-').replace(/^-+|-+$/g, '');
}