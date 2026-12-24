import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { Button, Modal } from '../../../shared/ui';
import type { ProfileImageKind } from '../api/profile-api';
import styles from './ImageCropDialog.module.css';

/** Khung cắt và kích thước ảnh xuất ra: avatar vuông, ảnh bìa 3:1 (BR-F02-10). */
const SPEC: Record<ProfileImageKind, { title: string; aspect: number; outW: number; outH: number }> = {
  avatar: { title: 'Cắt ảnh đại diện', aspect: 1, outW: 512, outH: 512 },
  cover: { title: 'Cắt ảnh bìa', aspect: 3, outW: 1500, outH: 500 },
};
const MAX_ZOOM = 3;
const STEP = 10; // px mỗi lần bấm phím mũi tên

interface Size {
  w: number;
  h: number;
}

/** Giữ ảnh luôn phủ kín khung: không để lộ khoảng trống khi kéo. */
function clamp(offset: { x: number; y: number }, frame: Size, shown: Size) {
  return {
    x: Math.min(0, Math.max(frame.w - shown.w, offset.x)),
    y: Math.min(0, Math.max(frame.h - shown.h, offset.y)),
  };
}

/** Vẽ phần ảnh nằm trong khung ra canvas cỡ chuẩn, xuất WebP (trình duyệt không hỗ trợ thì PNG). */
function exportCrop(image: HTMLImageElement, kind: ProfileImageKind, frame: Size, scale: number, offset: { x: number; y: number }) {
  const { outW, outH } = SPEC[kind];
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('canvas'));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, -offset.x / scale, -offset.y / scale, frame.w / scale, frame.h / scale, 0, 0, outW, outH);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/webp', 0.9),
  );
}

interface ImageCropDialogProps {
  file: File;
  kind: ProfileImageKind;
  onClose: () => void;
  /** Gửi ảnh đã cắt; lỗi được ném ra để hộp thoại hiện và cho thử lại. */
  onSave: (image: Blob) => Promise<void>;
}

/**
 * Cắt ảnh trước khi tải lên: kéo (chuột / cảm ứng) hoặc phím mũi tên để chọn vùng, thanh trượt hoặc phím +/− để phóng to.
 * Cắt và thu nhỏ ngay trên trình duyệt nên BE không cần thư viện xử lý ảnh và file gửi lên nhỏ.
 */
export function ImageCropDialog({ file, kind, onClose, onSave }: ImageCropDialogProps) {
  const spec = SPEC[kind];
  const [url, setUrl] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; start: { x: number; y: number } } | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [frame, setFrame] = useState<Size>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tạo URL tạm trong effect (không trong useState): StrictMode chạy effect hai lần, URL tạo một lần sẽ bị thu hồi mất.
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  // Khung co theo bề ngang hộp thoại (360px → 1280px).
  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const w = node.clientWidth;
      setFrame({ w, h: w / spec.aspect });
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [spec.aspect]);

  const base = natural && frame.w ? Math.max(frame.w / natural.w, frame.h / natural.h) : 1;
  const scale = base * zoom;
  const shown = natural ? { w: natural.w * scale, h: natural.h * scale } : { w: 0, h: 0 };

  // Lần đầu có cả ảnh lẫn khung: canh giữa. Khung đổi cỡ sau đó: chỉ giữ ảnh phủ kín khung.
  const centered = useRef(false);
  useEffect(() => {
    if (!natural || !frame.w) return;
    if (!centered.current) {
      centered.current = true;
      setOffset({ x: (frame.w - shown.w) / 2, y: (frame.h - shown.h) / 2 });
    } else {
      setOffset((prev) => clamp(prev, frame, shown));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi ảnh hoặc khung đổi; phóng to xử lý ở changeZoom
  }, [natural, frame.w, frame.h]);

  /** Phóng quanh tâm khung để vùng đang xem không trượt đi. */
  const changeZoom = (next: number) => {
    if (!natural) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const ratio = z / zoom;
    const cx = frame.w / 2;
    const cy = frame.h / 2;
    const nextShown = { w: natural.w * base * z, h: natural.h * base * z };
    setZoom(z);
    setOffset(clamp({ x: cx - (cx - offset.x) * ratio, y: cy - (cy - offset.y) * ratio }, frame, nextShown));
  };

  const move = (dx: number, dy: number) => setOffset((prev) => clamp({ x: prev.x + dx, y: prev.y + dy }, frame, shown));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!natural || busy) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, start: offset };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    setOffset(clamp({ x: d.start.x + event.clientX - d.x, y: d.start.y + event.clientY - d.y }, frame, shown));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => move(STEP, 0),
      ArrowRight: () => move(-STEP, 0),
      ArrowUp: () => move(0, STEP),
      ArrowDown: () => move(0, -STEP),
      '+': () => changeZoom(zoom + 0.1),
      '=': () => changeZoom(zoom + 0.1),
      '-': () => changeZoom(zoom - 0.1),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const save = async () => {
    if (!imageRef.current || !natural || busy) return;
    setBusy(true);
    setError(null);
    try {
      let image: Blob;
      try {
        image = await exportCrop(imageRef.current, kind, frame, scale, offset);
      } catch {
        throw new Error('crop');
      }
      await onSave(image);
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message === 'crop'
          ? 'Trình duyệt không cắt được ảnh này. Hãy thử ảnh khác.'
          : getErrorMessage(caught),
      );
      setBusy(false);
    }
  };

  return (
    <Modal title={spec.title} onClose={onClose} isBusy={busy}>
      <div className={styles.body}>
        <div
          ref={frameRef}
          className={`${styles.frame} ${kind === 'avatar' ? styles.round : ''}`}
          style={{ height: frame.h || undefined, aspectRatio: frame.h ? undefined : String(spec.aspect) }}
          role="group"
          aria-label="Vùng cắt ảnh. Kéo hoặc dùng phím mũi tên để di chuyển, phím + và − để phóng to, thu nhỏ."
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {url && !loadFailed && (
            <img
              ref={imageRef}
              src={url}
              alt=""
              draggable={false}
              className={styles.image}
              style={{ width: shown.w || undefined, height: shown.h || undefined, transform: `translate(${offset.x}px, ${offset.y}px)` }}
              onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
              onError={() => setLoadFailed(true)}
            />
          )}
          <span className={styles.mask} aria-hidden="true" />
        </div>

        {loadFailed ? (
          <p className={styles.error} role="alert">
            Không đọc được ảnh này. Hãy chọn ảnh JPEG, PNG hoặc WebP khác.
          </p>
        ) : (
          <label className={styles.zoom}>
            <span>Phóng to</span>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!natural || busy}
              onChange={(event) => changeZoom(Number(event.target.value))}
            />
          </label>
        )}

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <div className={styles.footer}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button onClick={() => void save()} disabled={!natural || loadFailed} isLoading={busy} loadingText="Đang tải lên…">
            Lưu ảnh
          </Button>
        </div>
      </div>
    </Modal>
  );
}
