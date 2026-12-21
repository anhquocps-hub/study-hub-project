import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { uploadsApi } from '../api';
import { ATTACHMENT_LIMITS, type Attachment } from '../model/post-schemas';

type Kind = Attachment['kind'];

export interface UploadItem {
  key: string;
  kind: Kind;
  fileName: string;
  size: number;
  status: 'uploading' | 'done' | 'error';
  /** Ảnh: blob URL khi đang tải, hoặc url BE khi đã xong. */
  previewUrl: string | null;
  attachment: Attachment | null;
  error: string | null;
}

const LABEL: Record<Kind, string> = { IMAGE: 'ảnh', FILE: 'file' };

function fromAttachment(attachment: Attachment): UploadItem {
  return {
    key: attachment.id,
    kind: attachment.kind,
    fileName: attachment.fileName,
    size: attachment.size,
    status: 'done',
    previewUrl: attachment.kind === 'IMAGE' ? attachment.url : null,
    attachment,
    error: null,
  };
}

/**
 * Đính kèm của form bài viết: file được upload ngay khi chọn (BR-F04-04),
 * form chỉ gửi id của những file đã upload xong.
 */
export function useAttachmentUploads(initial: Attachment[]) {
  const [items, setItems] = useState<UploadItem[]>(() => initial.map(fromAttachment));
  const [notice, setNotice] = useState<string | null>(null);
  const blobUrls = useRef<string[]>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const urls = blobUrls.current;
    return () => {
      mounted.current = false;
      urls.forEach((url) => URL.revokeObjectURL?.(url));
    };
  }, []);

  const update = (key: string, patch: Partial<UploadItem>) => {
    if (mounted.current) setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const addFiles = (kind: Kind, files: File[]) => {
    const limit = ATTACHMENT_LIMITS[kind];
    const room = limit.max - items.filter((item) => item.kind === kind).length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`Mỗi bài tối đa ${limit.max} ${LABEL[kind]}.`);

    const accepted = files.slice(0, Math.max(0, room)).filter((file) => {
      if (file.size <= limit.maxBytes) return true;
      problems.push(`"${file.name}" vượt quá ${limit.maxBytes / 1024 / 1024} MB.`);
      return false;
    });
    setNotice(problems.length ? problems.join(' ') : null);

    const added = accepted.map<UploadItem & { file: File }>((file) => {
      let previewUrl: string | null = null;
      if (kind === 'IMAGE' && typeof URL.createObjectURL === 'function') {
        previewUrl = URL.createObjectURL(file);
        blobUrls.current.push(previewUrl);
      }
      return {
        key: crypto.randomUUID(),
        kind,
        fileName: file.name,
        size: file.size,
        status: 'uploading',
        previewUrl,
        attachment: null,
        error: null,
        file,
      };
    });
    setItems((list) => [...list, ...added.map(({ file: _file, ...item }) => item)]);

    for (const item of added) {
      uploadsApi
        .uploadFile(item.file)
        .then((attachment) => update(item.key, { status: 'done', attachment }))
        .catch((error: unknown) => update(item.key, { status: 'error', error: getErrorMessage(error) }));
    }
  };

  const remove = useCallback((key: string) => {
    setItems((list) => list.filter((item) => item.key !== key));
    setNotice(null);
  }, []);

  return {
    items,
    notice,
    addFiles,
    remove,
    isUploading: items.some((item) => item.status === 'uploading'),
    hasErrors: items.some((item) => item.status === 'error'),
    attachmentIds: items.flatMap((item) => (item.attachment ? [item.attachment.id] : [])),
  };
}
