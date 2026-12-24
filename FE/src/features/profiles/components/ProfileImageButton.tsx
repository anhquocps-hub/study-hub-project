import { Camera } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  toast,
} from '../../../shared/ui';
import { profileApi } from '../api';
import type { ProfileImageKind } from '../api/profile-api';
import { publishMyProfile } from '../hooks/useProfile';
import { ImageCropDialog } from './ImageCropDialog';
import styles from './ProfileView.module.css';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
/** Ảnh gốc được cắt và thu nhỏ ở trình duyệt, nên nhận ảnh gốc lớn hơn giới hạn 5 MB của ảnh gửi lên. */
const RAW_MAX_BYTES = 20 * 1024 * 1024;

const TEXT: Record<ProfileImageKind, { label: string; removeTitle: string; removeMessage: string; saved: string; removed: string }> = {
  avatar: {
    label: 'Đổi ảnh đại diện',
    removeTitle: 'Gỡ ảnh đại diện?',
    removeMessage: 'Hồ sơ, bài viết và tin nhắn của bạn sẽ hiện chữ cái đầu tên thay cho ảnh.',
    saved: 'Đã cập nhật ảnh đại diện.',
    removed: 'Đã gỡ ảnh đại diện.',
  },
  cover: {
    label: 'Đổi ảnh bìa',
    removeTitle: 'Gỡ ảnh bìa?',
    removeMessage: 'Hồ sơ của bạn sẽ quay về dải màu mặc định.',
    saved: 'Đã cập nhật ảnh bìa.',
    removed: 'Đã gỡ ảnh bìa.',
  },
};

interface ProfileImageButtonProps {
  kind: ProfileImageKind;
  hasImage: boolean;
}

/**
 * Nút đổi ảnh đại diện / ảnh bìa trên hồ sơ của chính mình (BR-F02-10).
 * Chưa có ảnh: bấm là mở chọn ảnh. Đã có ảnh: menu "Tải ảnh mới lên" / "Gỡ ảnh".
 */
export function ProfileImageButton({ kind, hasImage }: ProfileImageButtonProps) {
  const text = TEXT[kind];
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const afterMenuClose = useRef<(() => void) | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState<{ busy: boolean; error: string | null } | null>(null);

  const pick = () => input.current?.click();

  const onPicked = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = ''; // chọn lại đúng ảnh đó vẫn mở hộp thoại
    if (!chosen) return;
    if (!ACCEPT.includes(chosen.type)) {
      toast.error('Chỉ nhận ảnh JPEG, PNG hoặc WebP. Ảnh GIF không dùng được cho hồ sơ.');
      return;
    }
    if (chosen.size > RAW_MAX_BYTES) {
      toast.error('Ảnh quá lớn (trên 20 MB). Hãy chọn ảnh nhỏ hơn.');
      return;
    }
    setFile(chosen);
  };

  const save = async (image: Blob) => {
    publishMyProfile(await profileApi.setProfileImage(kind, image));
    setFile(null);
    toast.success(text.saved);
    trigger.current?.focus();
  };

  const remove = async () => {
    setConfirm({ busy: true, error: null });
    try {
      publishMyProfile(await profileApi.removeProfileImage(kind));
      setConfirm(null);
      toast.success(text.removed);
    } catch (error) {
      setConfirm({ busy: false, error: getErrorMessage(error) });
    }
  };

  const button = (
    <button
      ref={trigger}
      type="button"
      className={kind === 'avatar' ? styles.avatarButton : styles.coverButton}
      aria-label={text.label}
      onClick={hasImage ? undefined : pick}
    >
      <Camera size={18} aria-hidden="true" />
      {kind === 'cover' && <span className={styles.coverButtonText}>{text.label}</span>}
    </button>
  );

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT.join(',')}
        className={styles.fileInput}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onPicked}
      />
      {hasImage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              const action = afterMenuClose.current;
              if (!action) return;
              afterMenuClose.current = null;
              event.preventDefault();
              trigger.current?.focus();
              action();
            }}
          >
            <DropdownMenuItem onSelect={() => (afterMenuClose.current = pick)}>Tải ảnh mới lên</DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => (afterMenuClose.current = () => setConfirm({ busy: false, error: null }))}
            >
              Gỡ ảnh
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        button
      )}

      {file && (
        <ImageCropDialog
          file={file}
          kind={kind}
          onSave={save}
          onClose={() => {
            setFile(null);
            trigger.current?.focus();
          }}
        />
      )}
      {confirm && (
        <ConfirmDialog
          title={text.removeTitle}
          message={text.removeMessage}
          confirmLabel="Gỡ ảnh"
          isBusy={confirm.busy}
          error={confirm.error}
          onConfirm={() => void remove()}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}
