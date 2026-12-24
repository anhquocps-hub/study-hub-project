import { Check, Link2, Lock, Search, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { getErrorMessage } from "../../../services/http-client";
import { useAsyncData } from "../../../shared/hooks/use-async-data";
import { Avatar, Button, Modal, Skeleton, toast } from "../../../shared/ui";
import { postsApi, type ShareTarget } from "../api";
import type { Post } from "../model/post-schemas";
import styles from "./SharePostDialog.module.css";

const NOTE_MAX = 1000;

type SendState = "sending" | "sent" | { error: string };

/** Liên kết tuyệt đối tới trang chi tiết bài. */
export const postUrl = (postId: string) =>
  `${window.location.origin}/posts/${encodeURIComponent(postId)}`;

/** Bỏ dấu, viết thường: để tìm "khong gian" vẫn ra "Không gian". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

interface SharePostDialogProps {
  post: Post;
  onClose: () => void;
}

/**
 * "Chia sẻ": gửi bài vào chat của một không gian nhóm hoặc tin nhắn riêng với bạn bè (mỗi nơi một nút "Gửi",
 * gửi được nhiều nơi), kèm lời nhắn tùy chọn; hoặc sao chép liên kết bài.
 */
export function SharePostDialog({ post, onClose }: SharePostDialogProps) {
  // Bài trong cộng đồng chỉ chia sẻ được bằng liên kết (BE từ chối gửi vào chat): không cần tải nơi gửi.
  const community = post.community;
  const { state, retry } = useAsyncData(`share-targets:${post.id}`, (signal) =>
    community
      ? Promise.resolve({ spaces: [], friends: [] })
      : postsApi.listShareTargets(signal),
  );
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [sends, setSends] = useState<Record<string, SendState>>({});
  const isSending = Object.values(sends).some((s) => s === "sending");

  const send = async (key: string, target: ShareTarget) => {
    if (sends[key] === "sending" || sends[key] === "sent") return;
    setSends((all) => ({ ...all, [key]: "sending" }));
    try {
      await postsApi.sharePost(post.id, target, note.trim());
      setSends((all) => ({ ...all, [key]: "sent" }));
    } catch (error) {
      setSends((all) => ({ ...all, [key]: { error: getErrorMessage(error) } }));
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(postUrl(post.id));
      toast.success("Đã sao chép liên kết bài viết.");
    } catch {
      toast.error(
        "Không sao chép được liên kết. Hãy mở bài và sao chép địa chỉ trên thanh trình duyệt.",
      );
    }
  };

  const needle = fold(query.trim());
  const matches = (text: string) => !needle || fold(text).includes(needle);
  const spaces =
    state.status === "success"
      ? state.data.spaces.filter((s) => matches(s.name))
      : [];
  const friends =
    state.status === "success"
      ? state.data.friends.filter((f) => matches(f.fullName))
      : [];
  const hasAnyTarget =
    state.status === "success" &&
    (state.data.spaces.length > 0 || state.data.friends.length > 0);
  const excerpt = (post.title ?? post.content).replace(/\s+/g, " ").trim();

  const row = (
    key: string,
    target: ShareTarget,
    name: string,
    avatar: ReactNode,
    meta: string | null,
  ) => {
    const s = sends[key];
    const error = typeof s === "object" ? s.error : null;
    return (
      <li key={key} className={styles.row}>
        {avatar}
        <span className={styles.rowBody}>
          <span className={styles.rowName}>{name}</span>
          {error ? (
            <span className={styles.rowError} role="alert">
              {error}
            </span>
          ) : (
            meta && <span className={styles.rowMeta}>{meta}</span>
          )}
        </span>
        {s === "sent" ? (
          <span className={styles.sent} role="status">
            <Check size={16} aria-hidden="true" />
            Đã gửi
          </span>
        ) : (
          <Button
            variant="secondary"
            className={styles.sendBtn}
            isLoading={s === "sending"}
            aria-label={`Gửi tới ${name}`}
            onClick={() => void send(key, target)}
          >
            {error ? "Thử lại" : "Gửi"}
          </Button>
        )}
      </li>
    );
  };

  return (
    <Modal title="Chia sẻ bài viết" onClose={onClose} isBusy={isSending}>
      <div className={styles.body}>
        <p className={styles.preview}>
          <strong>{post.author.fullName}</strong>
          <span className={styles.previewText}>{excerpt}</span>
        </p>

        {community ? (
          <p className={styles.communityNote}>
            <Lock size={16} aria-hidden="true" />
            <span>
              Bài này chỉ dành cho thành viên <strong>{community.name}</strong>.
              Hãy sao chép liên kết để gửi; người nhận cần là thành viên mới xem
              được.
            </span>
          </p>
        ) : (
          <>
            <label className={styles.field}>
              <span className={styles.label}>
                Lời nhắn <span className={styles.optional}>(tùy chọn)</span>
              </span>
              <textarea
                className={styles.textarea}
                value={note}
                maxLength={NOTE_MAX}
                rows={2}
                placeholder="vd: Bài này đúng thứ nhóm mình đang cần nè"
                onChange={(event) => setNote(event.target.value)}
              />
            </label>

            {state.status === "loading" && (
              <div
                className={styles.list}
                role="status"
                aria-label="Đang tải nơi chia sẻ"
              >
                {[0, 1, 2].map((key) => (
                  <Skeleton key={key} height="44px" />
                ))}
              </div>
            )}

            {state.status === "error" && (
              <p className={styles.loadError} role="alert">
                Không tải được danh sách không gian nhóm và bạn bè.{" "}
                {state.message}{" "}
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={retry}
                >
                  Thử lại
                </button>
              </p>
            )}

            {state.status === "success" && !hasAnyTarget && (
              <p className={styles.empty}>
                Bạn chưa ở không gian nhóm nào và chưa có bạn bè để gửi. Hãy sao
                chép liên kết bên dưới để chia sẻ.
              </p>
            )}

            {hasAnyTarget && (
              <>
                <label className={styles.search}>
                  <Search
                    size={16}
                    aria-hidden="true"
                    className={styles.searchIcon}
                  />
                  <input
                    type="search"
                    className={styles.searchInput}
                    value={query}
                    placeholder="Tìm không gian nhóm hoặc bạn bè"
                    aria-label="Tìm không gian nhóm hoặc bạn bè"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>

                <div className={styles.targets}>
                  {spaces.length > 0 && (
                    <section aria-labelledby="share-spaces">
                      <h3 id="share-spaces" className={styles.groupTitle}>
                        Không gian nhóm
                      </h3>
                      <ul className={styles.list}>
                        {spaces.map((space) =>
                          row(
                            `space:${space.id}`,
                            { spaceId: space.id },
                            space.name,
                            <span
                              className={styles.spaceIcon}
                              aria-hidden="true"
                            >
                              <Users size={18} />
                            </span>,
                            "Gửi vào kênh chung của nhóm",
                          ),
                        )}
                      </ul>
                    </section>
                  )}
                  {friends.length > 0 && (
                    <section aria-labelledby="share-friends">
                      <h3 id="share-friends" className={styles.groupTitle}>
                        Bạn bè
                      </h3>
                      <ul className={styles.list}>
                        {friends.map((friend) =>
                          row(
                            `user:${friend.id}`,
                            { userId: friend.id },
                            friend.fullName,
                            <Avatar
                              name={friend.fullName}
                              src={friend.avatarUrl}
                              className={styles.avatar}
                            />,
                            friend.universityName,
                          ),
                        )}
                      </ul>
                    </section>
                  )}
                  {spaces.length === 0 && friends.length === 0 && (
                    <p className={styles.empty}>
                      Không có không gian nhóm hay bạn bè nào khớp “
                      {query.trim()}”.
                    </p>
                  )}
                </div>
              </>
            )}
          </>
        )}

        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => void copyLink()}>
            <Link2 size={16} aria-hidden="true" />
            Sao chép liên kết
          </Button>
          <Button onClick={onClose} disabled={isSending}>
            Xong
          </Button>
        </div>
      </div>
    </Modal>
  );
}
