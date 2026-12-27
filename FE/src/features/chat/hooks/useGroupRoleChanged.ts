import { useEffect, useRef } from 'react';
import { onUserEvent } from '../api/chat-api';

/**
 * F15: nghe `GROUP_ROLE_CHANGED { groupType, groupId }`, BE phát khi quyền chủ của nhóm vừa đổi người.
 * Nơi gọi tải lại dữ liệu của mình để nhãn vai trò và các nút đúng ngay, không cần tải lại trang.
 */
export function useGroupRoleChanged(groupType: 'COMMUNITY' | 'SPACE', groupId: string, onChange: () => void) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });
  useEffect(
    () =>
      onUserEvent('GROUP_ROLE_CHANGED', (payload) => {
        const event = (payload ?? {}) as { groupType?: unknown; groupId?: unknown };
        if (event.groupType === groupType && event.groupId === groupId) callback.current();
      }),
    [groupType, groupId],
  );
}
