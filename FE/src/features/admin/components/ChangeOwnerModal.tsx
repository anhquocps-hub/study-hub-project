import { useEffect, useState, type FormEvent } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { Avatar, Button, Modal, toast } from '../../../shared/ui';
import { adminApi } from '../api';
import { useCursorList } from '../hooks/useCursorList';
import type { AdminCommunity, OwnerCandidate, OwnerCandidatePage } from '../model/admin-schemas';
import styles from './Admin.module.css';
import { ListEmpty, ListError, ListSkeleton, LoadMoreRow } from './AdminParts';

const ROLE_NOTE: Record<OwnerCandidate['role'], string> = { OWNER: 'Chủ hiện tại', MODERATOR: 'Điều hành viên', MEMBER: 'Thành viên' };

interface ChangeOwnerModalProps {
  community: AdminCommunity;
  onClose: () => void;
  onChanged: () => void;
}

/** US-F15-02: admin chọn một thành viên làm chủ mới, khi chủ cũ bị khóa hoặc bỏ đi. */
export function ChangeOwnerModal({ community, onClose, onChanged }: ChangeOwnerModalProps) {
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<OwnerCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const list = useCursorList<OwnerCandidate, OwnerCandidatePage>(`owner:${community.id}:${q}`, (cursor, signal) =>
    adminApi.listOwnerCandidates(community.id, q, cursor, signal),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await adminApi.transferOwnership(community.id, selected.id);
      toast.success(`Đã chuyển quyền chủ cho ${selected.fullName}.`);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Đổi chủ “${community.name}”`} onClose={onClose} isBusy={busy}>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <p className={styles.muted}>
          {community.owner
            ? `Chủ hiện tại là ${community.owner.fullName}, sẽ thành Điều hành viên. Người được chọn nhận quyền ngay và nhận thông báo.`
            : 'Cộng đồng chưa có chủ. Người được chọn nhận quyền ngay và nhận thông báo.'}
        </p>
        <input
          type="search"
          className={styles.input}
          aria-label="Tìm thành viên theo tên"
          placeholder="Tìm thành viên theo tên…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault(); // Enter ở ô tìm không được đổi chủ
          }}
        />
        {list.state.status === 'loading' && <ListSkeleton label="Đang tải thành viên" />}
        {list.state.status === 'error' && <ListError title="Không tải được thành viên" message={list.state.message} onRetry={list.retry} />}
        {list.state.status === 'success' &&
          (list.state.items.length === 0 ? (
            <ListEmpty title="Không có thành viên nào khớp" hint="Thử tên khác." />
          ) : (
            <div>
              <ul className={styles.ownerList} aria-label="Chọn chủ mới">
                {list.state.items.map((member) => (
                  <li key={member.id}>
                    <label className={styles.ownerOption}>
                      <input
                        type="radio"
                        name="new-owner"
                        checked={selected?.id === member.id}
                        disabled={busy || member.role === 'OWNER'}
                        onChange={() => setSelected(member)}
                      />
                      <Avatar name={member.fullName} src={member.avatarUrl} decorative />
                      <span className={styles.ownerName}>{member.fullName}</span>
                      <span className={styles.muted}>{ROLE_NOTE[member.role]}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <LoadMoreRow hasMore={Boolean(list.state.nextCursor)} loading={list.loadingMore} error={list.moreError} onMore={() => void list.loadMore()} />
            </div>
          ))}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.detailActions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" variant="danger" isLoading={busy} disabled={!selected}>
            {selected ? `Chuyển quyền cho ${selected.fullName}` : 'Chuyển quyền'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
