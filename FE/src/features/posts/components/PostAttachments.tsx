import { fileUrl } from '../../../services/http-client';
import type { Attachment } from '../model/post-schemas';
import styles from './PostAttachments.module.css';

/** "2,4 MB", "830 KB". */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Đuôi file in hoa để làm nhãn: "bao-cao.pdf" → "PDF". */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toUpperCase() : 'FILE';
}

/** Lưới ảnh (bấm để mở ảnh gốc) và danh sách file có tên + dung lượng. */
export function PostAttachments({ attachments }: { attachments: Attachment[] }) {
  const images = attachments.filter((a) => a.kind === 'IMAGE');
  const files = attachments.filter((a) => a.kind === 'FILE');
  if (!attachments.length) return null;

  return (
    <div className={styles.root}>
      {images.length > 0 && (
        <ul className={styles.grid} data-count={Math.min(images.length, 4)} aria-label="Ảnh đính kèm">
          {images.map((image) => (
            <li key={image.id}>
              <a href={fileUrl(image.url)} target="_blank" rel="noreferrer" className={styles.imageLink}>
                <img src={fileUrl(image.url)} alt={image.fileName} loading="lazy" className={styles.image} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className={styles.files} aria-label="Tệp đính kèm">
          {files.map((file) => (
            <li key={file.id}>
              <a href={fileUrl(file.url)} download={file.fileName} className={styles.file}>
                <span className={styles.ext}>{fileExtension(file.fileName)}</span>
                <span className={styles.fileName}>{file.fileName}</span>
                <span className={styles.size}>{formatFileSize(file.size)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
