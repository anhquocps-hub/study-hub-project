// Public API của feature communities (danh sách, chi tiết, tham gia/rời cộng đồng).
export { CommunityAvatar, CommunityCard, communityMeta, VisibilityBadge } from './components/CommunityCard';
export { CommunityGate, JoinBar } from './components/CommunityGate';
export { CreateCommunityDialog } from './components/CreateCommunityDialog';
export { MembershipButton } from './components/MembershipButton';
export { useCommunities, useCommunity, useMyCommunities } from './hooks/useCommunities';
export { usePostCommunities } from './hooks/usePostCommunities';
export {
  canPreview,
  normalizeSearch,
  TYPE_LABELS,
  type Community,
  type CommunityMember,
  type CommunityType,
  type Membership,
  type Visibility,
} from './model/community-schemas';
