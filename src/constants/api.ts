/**
 * API 配置常量与请求函数
 *
 * 与原始脚本 archetype/jhs.user.js L1081-1180 顶层常量 U/O/R/V/K/W/q 一一对应。
 * legacy 通过 `import { ... as 原字母 }` 别名引入，保持内部引用不变。
 *
 * 说明：R/V/K/W 在原脚本中均为 async 请求函数（非纯配置对象），
 * 本模块保留其函数形态并语义化命名为 fetchXxx；q 内的请求头部分额外抽出为
 * DEFAULT_REQUEST_HEADERS 供复用，q 的请求逻辑保留为 fetchTopMovies。
 */

import { featureFlags } from '@platform/runtime/feature-flags';

// ============ 基础配置 ============

/** API 基础地址（原 U） */
export const API_BASE: string = 'https://jdforrepam.com/api';

/** localStorage 中移动端 app 授权令牌的键（原顶层 me）。 */
export const APP_AUTH_KEY = 'jhs_appAuthorization';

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
 * 「账号未登录」「JWTVerificationError」「请先登录」等均属需要重新登录的提示。
 * @param message 服务器返回的 message
 * @returns 是否属于登录态失效
 */
export function isAppAuthErrorMessage(message: string): boolean {
    return /未登录|未登入|請先登入|请先登录|JWT/i.test(message);
}

/**
 * 有 app 令牌时附加 Bearer 授权头（移动端接口与网页登录是两套体系）。
 * 无令牌时不附加，保持原脚本请求形态。
 * @param headers 基础请求头
 * @returns 附加授权头后的请求头
 */
export function withAppAuth(headers: Record<string, string>): Record<string, string> {
    const token = getAppAuthToken();
    return token ? { ...headers, authorization: `Bearer ${token}` } : headers;
}

// ============ 签名生成（原 O） ============

/** localStorage 中存放签名时间戳的键（旧版双 key） */
const SIGNATURE_TIME_KEY = 'jhs_review_ts';
/** localStorage 中存放签名值的键（旧版双 key） */
const SIGNATURE_VALUE_KEY = 'jhs_review_sign';
/** 新版单 key 签名缓存 */
const SIGNATURE_SINGLE_KEY = 'jhs_jdsignature';
/** 旧版签名有效窗口（秒） */
const SIGNATURE_TTL_SECONDS = 20;
/** 新版签名有效窗口（秒） */
const SIGNATURE_TTL_SECONDS_V2 = 300;
/** 签名命名空间片段（原 a 中的中段） */
const SIGNATURE_NAMESPACE = 'lpw6vgqzsp';
/** 签名盐（原硬编码） */
const SIGNATURE_SALT =
    '71cf27bb3c0bcdf207b64abecddc970098c7421ee7203b9cdae54478478a199e7d5a6e1a57691123c1a931c057842fb73ba3b3c83bcd69c17ccf174081e3d8aa';

/**
 * 生成或复用 jdSignature（原 O / 新版 buildSignature）
 *
 * flag 开：单 key `jhs_jdsignature` + 300s TTL；
 * flag 关：双 key + 20s TTL。
 *
 * @returns 当前的 jdSignature 字符串
 */
export function reBuildSignature(): string {
    const now = Math.floor(Date.now() / 1000);
    if (featureFlags.upgradeSignature300s) {
        const stored = localStorage.getItem(SIGNATURE_SINGLE_KEY);
        if (stored) {
            const parts = stored.split('.');
            if (parts.length === 3 && now - parseInt(parts[0], 10) <= SIGNATURE_TTL_SECONDS_V2) {
                return stored;
            }
        }
        const sig = `${now}.${SIGNATURE_NAMESPACE}.${md5(`${now}${SIGNATURE_SALT}`)}`;
        localStorage.setItem(SIGNATURE_SINGLE_KEY, sig);
        return sig;
    }
    const cachedTs = Number(localStorage.getItem(SIGNATURE_TIME_KEY) || 0);
    if (now - cachedTs <= SIGNATURE_TTL_SECONDS) {
        return localStorage.getItem(SIGNATURE_VALUE_KEY) as string;
    }
    const sig = `${now}.${SIGNATURE_NAMESPACE}.${md5(`${now}${SIGNATURE_SALT}`)}`;
    localStorage.setItem(SIGNATURE_TIME_KEY, String(now));
    localStorage.setItem(SIGNATURE_VALUE_KEY, sig);
    return sig;
}

/** 将详情图 CDN 域名替换为 c0.jdbstatic.com。 */
export function _updateImgServer(str: string): string {
    return str.replace(/https:\/\/.*?\/rhe951l4q/g, 'https://c0.jdbstatic.com');
}

// ============ 响应类型 ============

/** 演员条目（API 返回的 actors 数组元素）。 */
export interface MovieActor {
    id: string | number;
    name: string;
    gender: number;
}

/** 预览图条目（API 返回的 preview_images 数组元素）。 */
interface PreviewImage {
    large_url: string;
}

/** 电影评论条目（API 返回的 reviews 数组元素）。 */
export interface MovieReview {
    score: number;
    content: string;
    username: string;
    created_at: string;
    likes_count: number;
}

/** 排行影片条目（API 返回的 movies 数组元素）。 */
export interface RankingMovie {
    id: string | number;
    cover_url: string;
    origin_title: string;
    number: string;
    release_date: string;
    has_cnsub: boolean;
    magnets_count: number;
    new_magnets: boolean;
}

/** Top 排行 API 响应包装。 */
export interface TopMoviesResponse {
    success: number;
    message: string;
    action: string;
    data: {
        movies: RankingMovie[];
    };
}

/** 相关合集原始条目（API 返回的 lists 数组元素）。 */
interface RawRelatedCollectionItem {
    id: string | number;
    name: string;
    movies_count: number;
    collections_count: number;
    views_count: number;
    created_at: string;
}

/** 电影详情（原 V 返回结构） */
export interface MovieDetail {
    movieId: string | number;
    actors: MovieActor[];
    duration: string | number;
    title: string;
    carNum: string;
    score: number;
    releaseDate: string;
    watchedCount: number;
    imgList: string[];
}

/** 相关合集项（原 K 返回结构） */
export interface RelatedCollection {
    relatedId: string | number;
    name: string;
    movieCount: number;
    collectionCount: number;
    viewCount: number;
    createTime: string;
}

/** 默认请求头（原 q 内 headers 对象） */
interface RequestHeaders {
    'user-agent': string;
    'accept-language': string;
    host: string;
    authorization: string;
    jdsignature: string;
    [key: string]: string;
}

// ============ 请求函数 ============

/**
 * 获取电影评论列表（原 R）
 *
 * @param movieId 电影 ID（原 e）
 * @param page 页码，默认 1（原 t）
 * @param limit 每页条数，默认 20（原 n）
 * @returns 评论数组（gmHttp 返回的 data.reviews）
 */
export async function fetchMovieReviews(
    movieId: string | number,
    page: number = 1,
    limit: number = 20
): Promise<MovieReview[]> {
    const url = `${API_BASE}/v1/movies/${encodeURIComponent(movieId)}/reviews`;
    const headers = withAppAuth({ jdSignature: await reBuildSignature() });
    // gmHttp.get returns unknown; API shape is stable per backend contract
    const resp = (await gmHttp.get(
        url,
        {
            page,
            sort_by: 'hotly',
            limit
        },
        headers
    )) as { data: { reviews: MovieReview[] } };
    return resp.data.reviews;
}

/**
 * 获取电影详情（原 V）
 *
 * @param movieId 电影 ID（原 e）
 * @returns 结构化的电影详情
 */
export async function fetchMovieDetail(movieId: string | number): Promise<MovieDetail> {
    const url = `${API_BASE}/v4/movies/${encodeURIComponent(movieId)}`;
    const headers = withAppAuth({ jdSignature: await reBuildSignature() });
    const resp = (await gmHttp.get(url, undefined, headers)) as {
        data?: { movie: { preview_images: PreviewImage[]; id: string | number; actors: MovieActor[]; duration: string | number; origin_title: string; number: string; score: number; release_date: string; watched_count: number } };
        message: string;
    };
    if (!resp.data) {
        // 不在此处弹红色 toast：FC2 弹窗与热播评分共用本函数，逐条弹窗会刷屏；
        // 由调用方按错误类型渲染（FC2 弹窗走登录/重试提示，热播评分仅记日志）。
        throw new Error(resp.message || '获取视频详情失败');
    }
    const movie = resp.data.movie;
    const imgList: string[] = [];
    movie.preview_images.forEach((img: PreviewImage) => {
        imgList.push(_updateImgServer(img.large_url));
    });
    return {
        movieId: movie.id,
        actors: movie.actors,
        duration: movie.duration,
        title: movie.origin_title,
        carNum: movie.number,
        score: movie.score,
        releaseDate: movie.release_date,
        watchedCount: movie.watched_count,
        imgList
    };
}

/**
 * 获取相关合集列表（原 K）
 *
 * @param movieId 电影 ID（原 e）
 * @param page 页码，默认 1（原 t）
 * @param limit 每页条数，默认 20（原 n）
 * @returns 相关合集数组
 */
export async function fetchRelatedCollections(
    movieId: string | number,
    page: number = 1,
    limit: number = 20
): Promise<RelatedCollection[]> {
    const url = `${API_BASE}/v1/lists/related?movie_id=${encodeURIComponent(movieId)}&page=${page}&limit=${limit}`;
    const headers = withAppAuth({ jdSignature: await reBuildSignature() });
    const resp = (await gmHttp.get(url, undefined, headers)) as { data: { lists: RawRelatedCollectionItem[] } };
    const list: RelatedCollection[] = [];
    resp.data.lists.forEach((item: RawRelatedCollectionItem) => {
        list.push({
            relatedId: item.id,
            name: item.name,
            movieCount: item.movies_count,
            collectionCount: item.collections_count,
            viewCount: item.views_count,
            createTime: utils.formatDate(item.created_at)
        });
    });
    return list;
}

/**
 * 获取播放排行（原 W）
 *
 * @param period 时间段，默认 'daily'（原 e）
 * @param filterBy 过滤方式，默认 'high_score'（原 t）
 * @returns 电影数组（gmHttp 返回的 data.movies）
 */
export async function fetchPlaybackRanking(
    period: string = 'daily',
    filterBy: string = 'high_score'
): Promise<RankingMovie[]> {
    const url = `${API_BASE}/v1/rankings/playback?period=${period}&filter_by=${filterBy}`;
    const headers = withAppAuth({ jdSignature: await reBuildSignature() });
    // gmHttp.get returns unknown; API shape is stable per backend contract
    const resp = (await gmHttp.get(url, undefined, headers)) as { data: { movies: RankingMovie[] } };
    return resp.data.movies;
}

// ============ 默认请求头与 Top 排行（原 q） ============

/**
 * 构建默认请求头（原 q 内的 headers 部分）
 *
 * 因含动态字段（authorization 取 localStorage、jdsignature 由 reBuildSignature 生成），
 * 无法做成纯静态常量，故以 async builder 函数形式导出。host 固定为 jdforrepam.com。
 *
 * @returns 完整的请求头对象
 */
async function DEFAULT_REQUEST_HEADERS(): Promise<RequestHeaders> {
    return {
        'user-agent': 'Dart/3.5 (dart:io)',
        'accept-language': 'zh-TW',
        host: 'jdforrepam.com',
        authorization: 'Bearer ' + (localStorage.getItem(APP_AUTH_KEY) || ''),
        jdsignature: await reBuildSignature()
    };
}

/**
 * 获取 movies/top 排行（原 q 函数体）
 *
 * @param type 类型，默认 'all'（原 e）
 * @param typeValue 类型值，默认 ''（原 t）
 * @param page 页码，默认 1（原 n）
 * @param limit 每页条数，默认 40（原 a）
 * @returns gmHttp 返回的原始响应
 */
export async function fetchTopMovies(
    type: string = 'all',
    typeValue: string = '',
    page: number = 1,
    limit: number = 40
): Promise<TopMoviesResponse> {
    const url = `${API_BASE}/v1/movies/top?start_rank=1&type=${type}&type_value=${typeValue}&ignore_watched=false&page=${page}&limit=${limit}`;
    const headers = await DEFAULT_REQUEST_HEADERS();
    return (await gmHttp.get(url, undefined, headers)) as TopMoviesResponse;
}

