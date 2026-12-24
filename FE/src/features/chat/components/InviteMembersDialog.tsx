import { useMemo, useState } from 'react';
import { Check, Copy, Link2, Search, Trash2 } from 'lucide-react';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { Avatar, Button, EmptyState, ErrorState, Modal, SelectField, Skeleton, toast } from '../../../shared/ui';
import { spaceApi } from '../api';
import type { ChatRoom } from '../model/chat-schemas';
import {
  SPACE_MEMBER_LIMIT,
  inviteUrl,
  type InviteCandidate,
  type InviteLink,
  type InviteLinkExpiry,
  type InviteResult,
} from '../model/space-schemas';
import styles from './InviteMembersDialog.module.css';

type Tab = 'friends' | 'link';

const STATE_LABELS: Record<Exclude<InviteCandidate['state'], 'AVAILABLE'>, string> = {
  MEMBER: 'Đã trong nhóm',
  INVITED: 'Đã mời',
  BANNED: 'Đã bị chặn',
};

const SKIP_LABELS: Record<InviteResult['skipped'][number]['reason'], string> = {
  NOT_FRIEND: 'không còn là bạn bè',
  ALREADY_MEMBER: 'đã trong nhóm',
  ALREADY_INVITED: 'đã được mời',
  BANNED: 'đã bị chặn',
  SPACE_FULL: `nhóm đã đủ ${SPACE_MEMBER_LIMIT} người`,
};

const EXPIRY_OPTIONS = [
  { value: '1d', label: '1 ngày' },
  { value: '7d', label: '7 ngày' },
  { value: 'never', label: 'Không hết hạn' },
];

const MAX_USES_OPTIONS = [
  { value: '', label: 'Không giới hạn' },
  ...[1, 5, 10, 25, 50].map((n) => ({ value: String(n), label: `${n} lượt` })),
];

/** Bỏ dấu để tìm "tuan" ra "Tuấn". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

/** Trưởng nhóm / điều hành viên mời bạn bè vào Space, hoặc tạo link mời để gửi cho bất kỳ ai. */
export function InviteMembersDialog({ room, onClose }: { room: Pick<ChatRoom, 'id' | 'name'>; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('friends');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Mời vào ${room.name}`} onClose={onClose} isBusy={busy} size="md">
      <div className={styles.body}>
        <div className={styles.tabs} role="tablist" aria-label="Cách mời">
          {(['friends', 'link'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`invite-tab-${value}`}
              aria-controls={`invite-panel-${value}`}
              aria-selected={tab === value}
              className={tab === value ? `${styles.tab} ${styles.tabActive}` : styles.tab}
              onClick={() => setTab(value)}
            >
              {value === 'friends' ? 'Bạn bè' : 'Link mời'}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`invite-panel-${tab}`} aria-labelledby={`invite-tab-${tab}`}>
          {tab === 'friends' ? (
            <FriendsPanel spaceId={room.id} onBusy={setBusy} onUseLink={() => setTab('link')} />
          ) : (
            <LinkPanel spaceId={room.id} onBusy={setBusy} />
          )}
        </div>
      </div>
    </Modal>
  );
}

function FriendsPanel({ spaceId, onBusy, onUseLink }: { spaceId: string; onBusy: (busy: boolean) => void; onUseLink: () => void }) {
  const [reload, setReload] = useState(0);
  const { state, retry } = useAsyncData(`invite-candidates:${spaceId}:${reload}`, (signal) =>
    spaceApi.listInviteCandidates(spaceId, signal),
  );
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = state.status === 'success' ? state.data : [];
  const shown = useMemo(() => {
    const needle = fold(query.trim());
    return needle ? candidates.filter((c) => fold(c.user.fullName).includes(needle)) : candidates;
  }, [candidates, query]);

  if (state.status === 'loading') {
    return (
      <div className={styles.list} role="status" aria-label="Đang tải danh sách bạn bè">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} height="52px" />
        ))}
      </div>
    );
  }
  if (state.status === 'error') return <ErrorState title="Không tải được bạn bè" message={state.message} onRetry={retry} />;
  if (candidates.length === 0) {
    return (
      <EmptyState
        bare
        headingLevel="h3"
        title="Bạn chưa có bạn bè nào"
        message="Chỉ mời được bạn bè. Gửi link mời để bất kỳ ai cũng vào được nhóm."
        action={
          <Button variant="secondary" onClick={onUseLink}>
            Tạo link mời
          </Button>
        }
      />
    );
  }

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const send = async () => {
    setSending(true);
    onBusy(true);
    setError(null);
    try {
      const result = await spaceApi.inviteToSpace(spaceId, [...picked]);
      const nameOf = (id: string) => candidates.find((c) => c.user.id === id)?.user.fullName ?? 'Một người';
      if (result.invited.length) toast.success(`Đã gửi lời mời tới ${result.invited.length} người.`);
      if (result.skipped.length) {
        setError(
          `Chưa mời được: ${result.skipped.map((s) => `${nameOf(s.userId)} (${SKIP_LABELS[s.reason]})`).join(', ')}.`,
        );
      }
      setPicked(new Set());
      setReload((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
      onBusy(false);
    }
  };

  return (
    <div className={styles.panel}>
      <label className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm bạn bè theo tên…"
          aria-label="Tìm bạn bè"
        />
      </label>
      {shown.length === 0 ? (
        <p className={styles.muted}>Không có bạn bè nào tên “{query.trim()}”.</p>
      ) : (
        <ul className={styles.list} aria-label="Bạn bè">
          {shown.map(({ user, state: status }) => {
            const available = status === 'AVAILABLE';
            return (
              <li key={user.id}>
                <label className={available ? styles.row : `${styles.row} ${styles.rowDisabled}`}>
                  <input
                    type="checkbox"
                    className={styles.check}
                    checked={available ? picked.has(user.id) : status !== 'BANNED'}
                    disabled={!available || sending}
                    onChange={() => toggle(user.id)}
                  />
                  <Avatar name={user.fullName} src={user.avatarUrl} className={styles.avatar} decorative />
                  <span className={styles.person}>
                    <span className={styles.name}>{user.fullName}</span>
                    {user.universityName && <span className={styles.meta}>{user.universityName}</span>}
                  </span>
                  {!available && <span className={styles.state}>{STATE_LABELS[status]}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button onClick={() => void send()} disabled={picked.size === 0} isLoading={sending} loadingText="Đang gửi…">
          {picked.size ? `Gửi lời mời (${picked.size})` : 'Gửi lời mời'}
        </Button>
      </div>
    </div>
  );
}

function expiryText(link: InviteLink) {
  if (!link.expiresAt) return 'Không hết hạn';
  const at = new Date(link.expiresAt);
  return `Hết hạn ${at.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}`;
}

function LinkPanel({ spaceId, onBusy }: { spaceId: string; onBusy: (busy: boolean) => void }) {
  const [reload, setReload] = useState(0);
  const { state, retry } = useAsyncData(`invite-links:${spaceId}:${reload}`, (signal) => spaceApi.listInviteLinks(spaceId, signal));
  const [expiresIn, setExpiresIn] = useState<InviteLinkExpiry>('7d');
  const [maxUses, setMaxUses] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    onBusy(true);
    setError(null);
    try {
      await action();
      setReload((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
      onBusy(false);
    }
  };

  const copy = async (link: InviteLink) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(link.code));
      setCopied(link.id);
      toast.success('Đã sao chép link mời.');
      setTimeout(() => setCopied((current) => (current === link.id ? null : current)), 2000);
    } catch {
      setError('Không sao chép được. Hãy chọn link và sao chép thủ công.');
    }
  };

  const create = () =>
    run('create', async () => {
      const link = await spaceApi.createInviteLink(spaceId, { expiresIn, maxUses: maxUses ? Number(maxUses) : null });
      await copy(link);
    });

  return (
    <div className={styles.panel}>
      <p className={styles.muted}>Ai có link và đã đăng nhập đều vào được nhóm, không cần là bạn bè. Thu hồi link bất cứ lúc nào.</p>
      <div className={styles.linkForm}>
        <SelectField
          label="Hết hạn sau"
          value={expiresIn}
          onChange={(event) => setExpiresIn(event.target.value as InviteLinkExpiry)}
          options={EXPIRY_OPTIONS}
        />
        <SelectField
          label="Số lượt dùng"
          value={maxUses}
          onChange={(event) => setMaxUses(event.target.value)}
          options={MAX_USES_OPTIONS}
        />
        <Button onClick={() => void create()} isLoading={busy === 'create'} loadingText="Đang tạo…" disabled={busy !== null}>
          <Link2 size={16} aria-hidden="true" />
          Tạo link
        </Button>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <h3 className={styles.subTitle}>Link đang dùng được</h3>
      {state.status === 'loading' && <Skeleton height="64px" />}
      {state.status === 'error' && <ErrorState title="Không tải được link mời" message={state.message} onRetry={retry} />}
      {state.status === 'success' && state.data.length === 0 && <p className={styles.muted}>Chưa có link nào.</p>}
      {state.status === 'success' && state.data.length > 0 && (
        <ul className={styles.list} aria-label="Link mời">
          {state.data.map((link) => (
            <li key={link.id} className={styles.linkRow}>
              <div className={styles.linkInfo}>
                <input className={styles.linkUrl} value={inviteUrl(link.code)} readOnly aria-label="Link mời" onFocus={(e) => e.target.select()} />
                <span className={styles.meta}>
                  {expiryText(link)} · Đã dùng {link.uses}
                  {link.maxUses !== null ? `/${link.maxUses}` : ''} lượt · {link.createdBy.fullName} tạo
                </span>
              </div>
              <div className={styles.linkActions}>
                <Button variant="secondary" onClick={() => void copy(link)} aria-label="Sao chép link mời">
                  {copied === link.id ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied === link.id ? 'Đã chép' : 'Sao chép'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void run(link.id, () => spaceApi.revokeInviteLink(link.id))}
                  isLoading={busy === link.id}
                  disabled={busy !== null}
                  aria-label="Thu hồi link mời"
                >
                  <Trash2 size={16} aria-hidden="true" />
                  Thu hồi
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
