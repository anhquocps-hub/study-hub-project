-- F14b (BR-F14b-17, 18): ngành đã ẩn khỏi danh sách chọn, người đang dùng giữ nguyên.
ALTER TABLE "majors" ADD COLUMN "archived_at" TIMESTAMP(3);
