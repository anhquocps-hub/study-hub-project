/**
 * HTTP client dùng chung cho mọi request tới BE.
 * - Gửi kèm cookie phiên đăng nhập (credentials: 'include').
 * - Quá 15 giây không có phản hồi thì tự hủy request.
 * - Mọi lỗi được chuyển thành ApiError để giao diện hiển thị thống nhất.
 * - Trả về unknown: nơi gọi phải kiểm tra dữ liệu (bằng zod) trước khi dùng.
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
const REQUEST_TIMEOUT_MS = 15_000;

export const GENERIC_ERROR = 'Đã có lỗi xảy ra. Vui lòng thử lại.';
const NETWORK_ERROR = 'Không kết nối được máy chủ. Vui lòng thử lại.';
const TIMEOUT_ERROR = 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.';

export class ApiError extends Error {
  /** HTTP status của response; 0 nghĩa là lỗi mạng hoặc quá thời gian chờ. */
  readonly status: number;
  /** Lỗi theo từng trường form do BE trả về, ví dụ { email: 'Email đã được sử dụng.' }. */
  readonly fieldErrors: Record<string, string>;
  /** Mã lỗi máy đọc được (openapi `Error.code`), ví dụ COMMUNITY_MEMBERS_ONLY. */
  readonly code?: string;
  /** Dữ liệu kèm theo (openapi `Error.details`), ví dụ cộng đồng chứa bài bị khóa. */
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    fieldErrors: Record<string, string> = {},
    extra: { code?: string; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = extra.code;
    this.details = extra.details;
  }
}

/** Đọc body lỗi theo định dạng: { message, fieldErrors? }. */
function parseErrorBody(body: unknown): {
  message: string;
  fieldErrors: Record<string, string>;
  code?: string;
  details?: Record<string, unknown>;
} {
  if (typeof body !== 'object' || body === null) return { message: GENERIC_ERROR, fieldErrors: {} };
  const { message, fieldErrors, code, details } = body as { message?: unknown; fieldErrors?: unknown; code?: unknown; details?: unknown };

  const validFieldErrors: Record<string, string> = {};
  if (typeof fieldErrors === 'object' && fieldErrors !== null) {
    for (const [field, value] of Object.entries(fieldErrors)) {
      if (typeof value === 'string') validFieldErrors[field] = value;
    }
  }

  return {
    message: typeof message === 'string' && message !== '' ? message : GENERIC_ERROR,
    fieldErrors: validFieldErrors,
    ...(typeof code === 'string' && { code }),
    ...(typeof details === 'object' && details !== null && { details: details as Record<string, unknown> }),
  };
}

// ——— Sự kiện phiên đăng nhập (AuthProvider lắng nghe) ———

export type AuthEvent = 'expired' | 'banned';
type AuthEventListener = (event: AuthEvent, message: string) => void;
const authListeners = new Set<AuthEventListener>();

/** Đăng ký nghe sự kiện hết phiên / bị khóa; trả về hàm hủy đăng ký. */
export function onAuthEvent(listener: AuthEventListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

function emitAuthEvent(event: AuthEvent, message: string) {
  authListeners.forEach((listener) => listener(event, message));
}

export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';

/** Các API xác thực: 401 ở đây là lỗi thật (sai mật khẩu, refresh token hỏng…), không refresh rồi thử lại. */
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
];

/** BE trả 403 với thông báo bắt đầu bằng câu này khi tài khoản bị khóa (middleware, login, refresh). */
const BANNED_PREFIX = 'Tài khoản của bạn đã bị khóa';

/**
 * Kết quả refresh:
 * - expired: refresh token hết hạn/không hợp lệ (4xx) → phải đăng nhập lại.
 * - banned: tài khoản bị khóa.
 * - unavailable: lỗi mạng hoặc máy chủ (5xx) → lỗi tạm thời, KHÔNG đăng xuất người dùng.
 */
type RefreshResult =
  | { ok: true }
  | { ok: false; kind: 'expired' | 'banned' | 'unavailable'; error: ApiError };

let refreshInFlight: Promise<RefreshResult> | null = null;

/**
 * Xin access token mới bằng refresh token (cookie). Nhiều request cùng gặp 401 thì dùng chung MỘT lần refresh:
 * BE xoay vòng refresh token (mỗi token dùng 1 lần), gọi song song sẽ làm các lần sau bị từ chối.
 */
function refreshSession(): Promise<RefreshResult> {
  refreshInFlight ??= fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
    .then(async (response): Promise<RefreshResult> => {
      if (response.ok) return { ok: true };
      const error = await toApiError(response);
      if (isBannedError(error)) return { ok: false, kind: 'banned', error };
      return { ok: false, kind: response.status >= 500 ? 'unavailable' : 'expired', error };
    })
    .catch((error: unknown): RefreshResult => ({
      ok: false,
      kind: 'unavailable',
      error: new ApiError(0, error instanceof DOMException && error.name === 'TimeoutError' ? TIMEOUT_ERROR : NETWORK_ERROR),
    }))
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/**
 * Dùng cho kết nối không đi qua `request` (socket chat, F09): xin access token mới.
 * Hết phiên hoặc bị khóa thì báo AuthEvent như request thường. Trả true nếu đã có token mới.
 */
export async function refreshAuthSession(): Promise<boolean> {
  const refreshed = await refreshSession();
  if (refreshed.ok) return true;
  if (refreshed.kind === 'banned') emitAuthEvent('banned', refreshed.error.message);
  else if (refreshed.kind === 'expired') emitAuthEvent('expired', SESSION_EXPIRED_MESSAGE);
  return false;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal,
      credentials: 'include',
      // Chỉ gắn Content-Type khi có body, để request GET không phải qua bước CORS preflight.
      // FormData (upload file): để trình duyệt tự đặt multipart/form-data kèm boundary.
      headers: init.body === undefined || init.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error; // Nơi gọi chủ động hủy: giữ nguyên lỗi gốc.
    if (timeoutSignal.aborted) throw new ApiError(0, TIMEOUT_ERROR);
    throw new ApiError(0, NETWORK_ERROR);
  }
}

function isBannedError(error: ApiError) {
  return error.status === 403 && error.message.startsWith(BANNED_PREFIX);
}

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const { message, fieldErrors, code, details } = parseErrorBody(body);
  return new ApiError(response.status, message, fieldErrors, { code, details });
}

export async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  let response = await send(path, init);

  const isAuthPath = NO_REFRESH_PATHS.includes(path.split('?')[0]);

  // Access token hết hạn (15 phút): refresh một lần rồi gửi lại.
  if (response.status === 401 && !isAuthPath) {
    const refreshed = await refreshSession();
    if (refreshed.ok) {
      response = await send(path, init);
    } else if (refreshed.kind === 'unavailable') {
      // Không xin được token mới vì mạng/máy chủ: giữ người dùng đăng nhập, báo lỗi để họ thử lại.
      throw refreshed.error;
    } else {
      const error = await toApiError(response);
      if (refreshed.kind === 'banned') emitAuthEvent('banned', refreshed.error.message);
      else emitAuthEvent('expired', SESSION_EXPIRED_MESSAGE);
      throw error;
    }
  }

  if (response.status === 204) return null;
  if (!response.ok) {
    const error = await toApiError(response);
    // Bị khóa giữa phiên: đăng xuất ở FE. (Ở /auth/login thì form tự hiện lỗi, không cần sự kiện.)
    if (!isAuthPath && isBannedError(error)) emitAuthEvent('banned', error.message);
    throw error;
  }
  return response.json().catch(() => null);
}

/** URL tải file BE trả về (vd "/files/abc.png" → "http://localhost:3000/files/abc.png"). URL đầy đủ hoặc blob: giữ nguyên. */
export function fileUrl(url: string): string {
  return url.startsWith('/') ? `${API_BASE_URL}${url}` : url;
}

/** Thông báo lỗi an toàn để hiện cho người dùng: chỉ dùng message của ApiError, còn lại là lỗi chung. */
export function getErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : GENERIC_ERROR;
}
