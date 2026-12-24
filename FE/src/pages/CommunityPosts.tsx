import { Lock } from 'lucide-react';
import { useState } from 'react';
import { MembershipButton, usePostCommunities, type Community } from '../features/communities';
import { PostCard, PostFormModal, postsApi, usePosts, useViewer } from '../features/posts';
import { Avatar, Button, EmptyState, ErrorState, Skeleton, toast } from '../shared/ui';
import styles from './CommunityPage.module.css';

interface Props {
  community: Community;
  onChange: (community: Community) => void;
}

/** Người chưa tham gia: chỉ biết có bao nhiêu bài, không thấy nội dung (BR-F03-12). */
function LockedPosts({ community, onChange }: Props) {
  const count = community.postCount;
  return (
    <div className={styles.locked}>
      <EmptyState
        icon={<Lock size={24} aria-hidden="true" />}
        title={count > 0 ? `Có ${count.toLocaleString('vi-VN')} bài viết trong cộng đồng` : 'Cộng đồng chưa có bài viết'}
        message="Bài viết trong cộng đồng chỉ thành viên xem được. Tham gia để xem, bình luận và đăng bài."
        action={<MembershipButton community={community} onChange={onChange} />}
      />
    </div>
  );
}

/** Tab "Bài viết" của cộng đồng: khung đăng bài (chọn sẵn cộng đồng này) + bài của cộng đồng. */
function MemberPosts({ community }: { community: Community }) {
  const { viewer, composerAuthor } = useViewer();
  const feed = usePosts('', 'feed', { communityId: community.id });
  const { state, retry, posts, create, update, remove, toggleLike } = feed;
  const postCommunities = usePostCommunities();
  const [editing, setEditing] = useState<string | null>(null);
  const editingPost = editing && editing !== 'new' ? (posts.find((post) => post.id === editing) ?? null) : null;
  // Danh sách đã tham gia có thể chưa tải xong (hoặc chưa kịp có cộng đồng vừa vào): luôn có cộng đồng đang xem.
  const communities = postCommunities.communities.some((c) => c.id === community.id)
    ? postCommunities.communities
    : [{ id: community.id, name: community.name }, ...postCommunities.communities];

  return (
    <div className={styles.posts}>
      <section className={styles.composer} aria-label="Đăng bài trong cộng đồng">
        <Avatar name={composerAuthor.fullName || '?'} src={composerAuthor.avatarUrl} decorative />
        <button type="button" className={styles.composerPrompt} onClick={() => setEditing('new')}>
          Đăng bài trong {community.name}…
        </button>
      </section>

      {state.status === 'loading' && (
        <div className={styles.list} role="status" aria-label="Đang tải bài viết">
          {[0, 1].map((key) => (
            <div key={key} className={styles.skeletonCard}>
              <Skeleton width="40%" />
              <Skeleton height="48px" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && <ErrorState title="Không tải được bài viết" message={state.message} onRetry={retry} />}
      {state.status === 'success' && (
        <div className={styles.list}>
          {posts.length === 0 && (
            <EmptyState
              title="Chưa có bài viết nào"
              message="Hãy mở đầu bằng một câu hỏi, tài liệu hay lời rủ lập nhóm. Chỉ thành viên cộng đồng xem được."
              action={<Button onClick={() => setEditing('new')}>Viết bài đầu tiên</Button>}
            />
          )}
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={viewer}
              onEdit={(item) => setEditing(item.id)}
              onDelete={async (item) => {
                await remove(item.id);
                toast.success('Đã xóa bài viết.');
              }}
              onToggleLike={(item) => toggleLike(item.id)}
              onRecruitmentAction={(item, action) => feed.setRecruitmentStatus(item.id, action)}
              onRecruitmentChange={(item, recruitment) => feed.patchRecruitment(item.id, recruitment)}
              onCommentCountChange={(item, delta) => feed.adjustCommentCount(item.id, delta)}
            />
          ))}
          {feed.loadMoreError && (
            <p className={styles.loadMoreError} role="alert">
              {feed.loadMoreError}
            </p>
          )}
          {feed.hasMore && (
            <Button
              variant="secondary"
              onClick={() => void feed.loadMore()}
              isLoading={feed.isLoadingMore}
              loadingText="Đang tải thêm…"
            >
              Xem thêm bài viết
            </Button>
          )}
        </div>
      )}

      {(editing === 'new' || editingPost) && (
        <PostFormModal
          post={editingPost}
          author={composerAuthor}
          communities={communities}
          defaultCommunityId={community.id}
          searchCommunityMembers={postCommunities.searchMembers}
          onSubmit={async (input) => {
            if (editingPost) {
              await update(editingPost.id, input);
              toast.success('Đã lưu thay đổi.');
            } else if (input.communityId === community.id) {
              await create(input);
              toast.success('Đã đăng bài trong cộng đồng.');
            } else {
              // Đổi "Đăng ở" sang nơi khác: bài không thuộc danh sách này.
              await postsApi.createPost(input);
              toast.success('Đã đăng bài viết ở nơi khác.');
            }
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

export function CommunityPosts({ community, onChange }: Props) {
  return community.membership === 'MEMBER' ? (
    <MemberPosts community={community} />
  ) : (
    <LockedPosts community={community} onChange={onChange} />
  );
}
