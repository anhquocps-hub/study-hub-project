// Public API của feature communities (danh sách, chi tiết, tham gia/rời cộng đồng).
export { communitiesApi } from './api';
export { CommunitySettingsDialog } from './components/CommunitySettingsDialog';
export { CommunityAvatar, CommunityCard, communityMeta, VisibilityBadge } from './components/CommunityCard';
export { CommunityGate, JoinBar } from './components/CommunityGate';
export { CreateCommunityDialog } from './components/CreateCommunityDialog';
export { MembershipButton } from './components/MembershipButton';
export { useCommunities, useCommunity, useMyCommunities } from './hooks/useCommunities';
export { usePostCommunities } from './hooks/usePostCommunities';
export {
  canPreview,
  communityPermissions,
  normalizeSearch,
  ROLE_LABELS,
  TYPE_LABELS,
  VISIBILITY_LABELS,
  type Community,
  type CommunityMember,
  type CommunityRole,
  type CommunitySettingsInput,
  type MemberPage,
  type MemberRow,
  type CommunityType,
  type Membership,
  type Visibility,
} from './model/community-schemas';
