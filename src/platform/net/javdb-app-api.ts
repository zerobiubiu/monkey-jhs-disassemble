/**
 * JavDB 移动端 App API 客户端（X-JD v2 签名 + 设备登记）。
 *
 * 2026-12 上游协议升级：旧版 `jdSignature`（timestamp.namespace.md5）请求会被
 * 一律判为 `UpgradeRequired`（「請更新 App 到最新版本後再試」）。现行协议：
 * - 先向 `POST /api/v2/devices` 登记设备（用应用标识 AppKey 签名），取得 device_id / device_secret；
 * - 每次业务请求附带公共参数（app_channel / app_version / app_version_number / platform /
 *   system_version / device_model / device_name / device_uuid）与 X-JD 签名头
 *   （X-JD-Ts / X-JD-Nonce / X-JD-Sign / X-JD-Device）；
 * - 待签串 8 行（换行连接、末尾无换行）：
 *   `JD2` / method / path / urlencoded query / sha256hex(body) / ts / nonce / device_id，
 *   以 device_secret 做 HMAC-SHA256；
 * - 每个 nonce 只能使用一次（重放返回 `ReplayedRequest`），故每次重试都必须重新签名；
 * - `DeviceExpired` 时清除本机凭据并重新登记后重试一次。
 *
 * 设备凭据保存于 localStorage `jhs_app_device`（本机凭证，不随备份迁移）。
 * 参考：javdb-cli `internal/javdb/protocol/signature`（2026-12 协议实测）。
 */

/** App API 基址。 */
export const APP_API_ORIGIN = 'https://jdforrepam.com';

/** 登记新设备时使用的公开应用标识与签名密钥。 */
const APP_KEY_ID = 'zgderkluz0';
const APP_KEY_SECRET =
    'e1184d85e8e82e466ecc6d6932462eeae0ef6856f15288222234d107b1f812b6';

/** 客户端画像：随每个业务请求作为公共参数发送。 */
const APP_PROFILE: Readonly<Record<string, string>> = {
    app_channel: 'official',
    app_version: '1.9.44',
    app_version_number: '10944',
    platform: 'android',
    system_version: '13',
    device_model: 'Pixel 6',
    device_name: 'Pixel'
};

/** 签名协议版本与请求头常量。 */
const SIGNATURE_VERSION = 'JD2';
const APP_USER_AGENT = 'Dart/3.14 (dart:io)';
const DEVICE_REGISTER_PATH = '/api/v2/devices';

/** localStorage 中 App 令牌的键（移动端接口与网页登录两套体系）。 */
export const APP_AUTH_KEY = 'jhs_appAuthorization';
/** localStorage 中设备凭据的键。 */
const DEVICE_STORAGE_KEY = 'jhs_app_device';

/** App API 响应信封。 */
export interface AppResponse<T = unknown> {
    success: number;
    action?: string | null;
    message?: string | null;
    data: T | null;
}

/** 本机登记的设备凭据。 */
interface AppDevice {
    id: string;
    secret: string;
    uuid: string;
}

// ============ 令牌与错误判定 ============

/** 读取移动端 app 授权令牌（无则空串）。 */
export function getAppAuthToken(): string {
    return localStorage.getItem(APP_AUTH_KEY) || '';
}

/** 清除移动端 app 授权令牌（登录态失效时调用，避免继续携带过期令牌）。 */
export function clearAppAuthToken(): void {
    localStorage.removeItem(APP_AUTH_KEY);
}

/**
 * 移动端接口登录态失效文案判定（服务器 message）。
 * 「账号未登录」「請登錄帳號」「JWTVerificationError」等均属需要重新登录的提示。
 * @param message 服务器返回的 message
 * @returns 是否属于登录态失效
 */
export function isAppAuthErrorMessage(message: string): boolean {
    return /未登录|未登入|請先登入|请先登录|請登錄帳號|请登录账号|请登录帐号|帐号不存在|账号不存在|JWT/i.test(
        message
    );
}

// ============ 加密工具 ============

const textEncoder = new TextEncoder();

/** 字节缓冲转小写十六进制字符串。 */
function toHex(bytes: ArrayBuffer | Uint8Array): string {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let out = '';
    for (let i = 0; i < view.length; i++) {
        out += view[i].toString(16).padStart(2, '0');
    }
    return out;
}

/** 生成设备 UUID（优先原生 randomUUID，缺失时用随机字节十六进制）。 */
function newDeviceUuid(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

// ============ 签名与查询串 ============

/**
 * 构造请求查询串：合并公共参数与业务参数，按键排序（与上游 `url.Values.Encode()` 一致）。
 * @param deviceUuid 本机设备 UUID
 * @param params 业务参数
 * @returns urlencoded 查询串（无前导 ?）
 */
function buildQuery(deviceUuid: string, params: Record<string, unknown>): string {
    const merged: Record<string, unknown> = {
        ...APP_PROFILE,
        device_uuid: deviceUuid,
        ...params
    };
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
        if (value === undefined || value === null) continue;
        search.append(key, String(value));
    }
    search.sort();
    return search.toString();
}

/**
 * 生成一次性的 X-JD 签名头（每次调用都刷新 ts 与 nonce，禁止重放）。
 * @param deviceId 已登记设备 id（登记新设备时为 AppKeyId）
 * @param secret 设备密钥（登记新设备时为 AppKey）
 * @param method HTTP 方法
 * @param path 完整路径（含 /api 前缀）
 * @param query 实际发送的查询串（无前导 ?；POST 时为空串）
 * @param body 实际发送的请求体（无请求体时为空串）
 * @returns 签名请求头
 */
async function buildSignHeaders(
    deviceId: string,
    secret: string,
    method: 'GET' | 'POST',
    path: string,
    query: string,
    body: string
): Promise<Record<string, string>> {
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const bodyHash = toHex(await crypto.subtle.digest('SHA-256', textEncoder.encode(body)));
    const message = [SIGNATURE_VERSION, method, path, query, bodyHash, ts, nonce, deviceId].join(
        '\n'
    );
    const key = await crypto.subtle.importKey(
        'raw',
        textEncoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
    return {
        'X-JD-Ts': ts,
        'X-JD-Nonce': nonce,
        'X-JD-Sign': toHex(signature)
    };
}

// ============ 设备凭据管理 ============

/** 读取本机保存的设备凭据；缺失或损坏返回 null。 */
function readStoredDevice(): AppDevice | null {
    try {
        const raw = localStorage.getItem(DEVICE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<AppDevice>;
        if (
            typeof parsed.id === 'string' &&
            parsed.id &&
            typeof parsed.secret === 'string' &&
            parsed.secret
        ) {
            return {
                id: parsed.id,
                secret: parsed.secret,
                uuid:
                    typeof parsed.uuid === 'string' && parsed.uuid
                        ? parsed.uuid
                        : newDeviceUuid()
            };
        }
    } catch {
        /* 凭据损坏按未登记处理 */
    }
    return null;
}

/** 保存设备凭据到本机。 */
function saveStoredDevice(device: AppDevice): void {
    try {
        localStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify(device));
    } catch {
        /* 存储不可用时仅本次会话生效 */
    }
}

/** 清除与给定设备一致的本地凭据（避免误删另一标签页刚登记的新设备）。 */
function forgetStoredDevice(device: AppDevice): void {
    try {
        const raw = localStorage.getItem(DEVICE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<AppDevice>;
        if (parsed.id !== device.id) return;
    } catch {
        /* 损坏凭据直接删除 */
    }
    try {
        localStorage.removeItem(DEVICE_STORAGE_KEY);
    } catch {
        /* 忽略存储异常 */
    }
}

/**
 * 判断响应是否为业务信封。
 * 只认上游 JSON 信封必有的 success / action 字段；不得凭 message 判定，
 * 否则 Error 实例（自带 message）会被当成信封，导致超时/网络错误不重试、
 * 调用方把错误文本当业务 message 渲染。
 */
function isAppResponse(value: unknown): value is AppResponse {
    return (
        typeof value === 'object' &&
        value !== null &&
        !(value instanceof Error) &&
        ('success' in value || 'action' in value)
    );
}

/**
 * 单次发送（不重试；重试由上层重新签名后发起）。
 * gmHttp 对非 2xx 会 reject 解析后的 JSON 信封，这里归一为返回值。
 */
async function sendOnce<T>(
    method: 'GET' | 'POST',
    url: string,
    body: string | undefined,
    headers: Record<string, string>
): Promise<AppResponse<T>> {
    try {
        // 必须显式传 null：gmRequest 的 data 默认参数为 {}，传 undefined 会被默认值
        // 接住变成空对象并作为请求体/查询参数发出，导致签名与发送内容不一致。
        const result = await gmHttp.gmRequest(method, url, body ?? null, null, headers, false, 1);
        return result as AppResponse<T>;
    } catch (error: unknown) {
        if (isAppResponse(error)) return error as AppResponse<T>;
        throw error;
    }
}

/** 向服务端登记新设备并返回凭据。 */
async function registerDevice(): Promise<AppDevice> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Accept-Language': 'zh-CN',
        'User-Agent': APP_USER_AGENT,
        'X-JD-Key': APP_KEY_ID,
        ...(await buildSignHeaders(APP_KEY_ID, APP_KEY_SECRET, 'POST', DEVICE_REGISTER_PATH, '', ''))
    };
    const response = await sendOnce<{ device_id?: string; device_secret?: string }>(
        'POST',
        `${APP_API_ORIGIN}${DEVICE_REGISTER_PATH}`,
        undefined,
        headers
    );
    const data = response.data;
    if (!data || !data.device_id || !data.device_secret) {
        throw new Error(response.message || 'App API 设备登记失败');
    }
    const device: AppDevice = {
        id: data.device_id,
        secret: data.device_secret,
        uuid: newDeviceUuid()
    };
    saveStoredDevice(device);
    return device;
}

/** 同页并发共享一次设备登记。 */
let pendingDevice: Promise<AppDevice> | null = null;

/** 取当前设备凭据，缺失时登记一台并持久化。 */
async function getDevice(): Promise<AppDevice> {
    const stored = readStoredDevice();
    if (stored) return stored;
    if (!pendingDevice) {
        pendingDevice = registerDevice().finally(() => {
            pendingDevice = null;
        });
    }
    return pendingDevice;
}

// ============ 请求入口 ============

/** 读取 GET 请求的重试尝试次数（沿用 httpRetryCount 设置，至少 1 次）。 */
async function getGetAttempts(): Promise<number> {
    try {
        const configured = Math.floor(Number(await storageManager.getSetting('httpRetryCount', 3)));
        return configured >= 1 ? configured : 3;
    } catch {
        return 3;
    }
}

/**
 * 发送签名请求。
 * GET 失败按 httpRetryCount 重试（每次重新签名）；POST 仅发送一次防重放。
 * 响应 `action === 'DeviceExpired'` 时清除本机设备并重新登记重试一次。
 * @param method HTTP 方法（仅 GET / POST）
 * @param path 完整路径（如 /api/v1/movies/xxx/reviews）
 * @param params 业务参数（并入公共参数；GET 拼到查询串，POST 作为表单体）
 * @returns 业务响应信封
 */
async function requestApp<T>(
    method: 'GET' | 'POST',
    path: string,
    params: Record<string, unknown>
): Promise<AppResponse<T>> {
    const maxAttempts = method === 'GET' ? await getGetAttempts() : 1;
    let deviceRetried = false;
    let attempt = 0;
    for (;;) {
        attempt++;
        const device = await getDevice();
        const query = method === 'GET' ? buildQuery(device.uuid, params) : '';
        const body = method === 'POST' ? buildQuery(device.uuid, params) : '';
        const headers: Record<string, string> = {
            Accept: 'application/json',
            'Accept-Language': 'zh-CN',
            'User-Agent': APP_USER_AGENT,
            'X-JD-Device': device.id,
            ...(await buildSignHeaders(device.id, device.secret, method, path, query, body))
        };
        if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded';
        const token = getAppAuthToken();
        if (token) headers.authorization = `Bearer ${token}`;
        const url = `${APP_API_ORIGIN}${path}${query ? `?${query}` : ''}`;
        try {
            const response = await sendOnce<T>(
                method,
                url,
                method === 'POST' ? body : undefined,
                headers
            );
            if (response.action === 'DeviceExpired' && !deviceRetried) {
                forgetStoredDevice(device);
                deviceRetried = true;
                attempt--;
                continue;
            }
            return response;
        } catch (error: unknown) {
            if (attempt >= maxAttempts) throw error;
        }
    }
}

/**
 * 发送签名 GET 请求。
 * @param path 完整路径（含 /api 前缀）
 * @param params 业务查询参数
 * @returns 业务响应信封
 */
export function appGet<T = unknown>(
    path: string,
    params: Record<string, unknown> = {}
): Promise<AppResponse<T>> {
    return requestApp<T>('GET', path, params);
}

/**
 * 发送签名 POST 表单请求（参数全部在表单体，查询串为空）。
 * @param path 完整路径（含 /api 前缀）
 * @param form 表单参数
 * @returns 业务响应信封
 */
export function appPostForm<T = unknown>(
    path: string,
    form: Record<string, unknown> = {}
): Promise<AppResponse<T>> {
    return requestApp<T>('POST', path, form);
}
