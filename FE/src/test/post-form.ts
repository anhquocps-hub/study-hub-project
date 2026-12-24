import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { POST_TYPE_LABELS, type PostType } from '../features/posts/model/post-schemas';

/** Chọn loại bài trong hộp soạn bài: mở viên "Loại bài viết" rồi bấm mục tương ứng. */
export async function choosePostType(user: UserEvent, type: PostType) {
  await user.click(screen.getByRole('button', { name: /^Loại bài viết:/ }));
  await user.click(await screen.findByRole('menuitemradio', { name: POST_TYPE_LABELS[type] }));
}
