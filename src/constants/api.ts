/**
 * JavDB 移动端 App API 端点封装。
 *
 * 请求签名、设备登记与鉴权由 `@platform/net/javdb-app-api`（X-JD v2）统一处理；
 * 本模块只保留与原始脚本 R/V/K/W/q 对应的端点函数与响应类型映射。
 * 令牌与登录态判定辅助函数在此原样转出，保持既有调用方导入路径不变。
 */

import {
    APP_AUTH_KEY,
    appGet,
    clearAppAuthToken,
    getAppAuthToken,
    isAppAuthErrorMessage,
    type AppResponse
} from '@platform/net/javdb-app-api';

export { APP_AUTH_KEY, clearAppAuthToken, getAppAuthToken, isAppAuthErrorMessage };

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

/** Top 排行 API 响应。 */
export type TopMoviesResponse = AppResponse<{ movies: RankingMovie[] }>;

/** 相关合集原始条目（API 返回的 lists 数组元素）。 */
interface RawRelatedCollectionItem {
    id: string | number;
    name: string;
    movies_count: number;
    collections_count: number;
    views_count: number;
    created_at: string;
}

/** 电影详情（API 返回结构）。 */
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

/** 相关合集项（API 返回结构）。 */
export interface RelatedCollection {
    relatedId: string | number;
    name: string;
    movieCount: number;
    collectionCount: number;
    viewCount: number;
    createTime: string;
}

/** 将详情图 CDN 域名替换为 c0.jdbstatic.com。 */
export function _updateImgServer(str: string): string {
    return str.replace(/https:\/\/.*?\/rhe951l4q/g, 'https://c0.jdbstatic.com');
}

// ============ 请求函数 ============

/**
 * 获取电影评论列表。
 *
 * @param movieId 电影 ID
 * @param page 页码，默认 1
 * @param limit 每页条数，默认 20
 * @returns 评论数组
 */
export async function fetchMovieReviews(
    movieId: string | number,
    page: number = 1,
    limit: number = 20
): Promise<MovieReview[]> {
    const response = await appGet<{ reviews: MovieReview[] }>(
        `/api/v1/movies/${encodeURIComponent(movieId)}/reviews`,
        { page, sort_by: 'hotly', limit }
    );
    if (!response.data) {
        throw new Error(response.message || '获取评论失败');
    }
    return response.data.reviews;
}

/**
 * 获取电影详情。
 *
 * @param movieId 电影 ID
 * @returns 结构化的电影详情
 */
export async function fetchMovieDetail(movieId: string | number): Promise<MovieDetail> {
    const response = await appGet<{
        movie: {
            preview_images: PreviewImage[];
            id: string | number;
            actors: MovieActor[];
            duration: string | number;
            origin_title: string;
            number: string;
            score: number;
            release_date: string;
            watched_count: number;
        };
    }>(`/api/v4/movies/${encodeURIComponent(movieId)}`);
    if (!response.data) {
        // 不在此处弹红色 toast：FC2 弹窗与热播评分共用本函数，逐条弹窗会刷屏；
        // 由调用方按错误类型渲染（FC2 弹窗走登录/重试提示，热播评分仅记日志）。
        throw new Error(response.message || '获取视频详情失败');
    }
    const movie = response.data.movie;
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
 * 获取相关合集列表。
 *
 * @param movieId 电影 ID
 * @param page 页码，默认 1
 * @param limit 每页条数，默认 20
 * @returns 相关合集数组
 */
export async function fetchRelatedCollections(
    movieId: string | number,
    page: number = 1,
    limit: number = 20
): Promise<RelatedCollection[]> {
    const response = await appGet<{ lists: RawRelatedCollectionItem[] }>(
        '/api/v1/lists/related',
        { movie_id: movieId, page, limit }
    );
    if (!response.data) {
        throw new Error(response.message || '获取清单失败');
    }
    const list: RelatedCollection[] = [];
    response.data.lists.forEach((item: RawRelatedCollectionItem) => {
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
 * 获取播放排行。
 *
 * @param period 时间段，默认 'daily'
 * @param filterBy 过滤方式，默认 'high_score'
 * @returns 电影数组
 */
export async function fetchPlaybackRanking(
    period: string = 'daily',
    filterBy: string = 'high_score'
): Promise<RankingMovie[]> {
    const response = await appGet<{ movies: RankingMovie[] }>('/api/v1/rankings/playback', {
        period,
        filter_by: filterBy
    });
    if (!response.data) {
        throw new Error(response.message || '获取热播排行失败');
    }
    return response.data.movies;
}

/**
 * 获取 movies/top 排行。
 *
 * @param type 类型，默认 'all'
 * @param typeValue 类型值，默认 ''
 * @param page 页码，默认 1
 * @param limit 每页条数，默认 40
 * @returns App API 响应信封（调用方按 success/action 分支）
 */
export async function fetchTopMovies(
    type: string = 'all',
    typeValue: string = '',
    page: number = 1,
    limit: number = 40
): Promise<TopMoviesResponse> {
    return appGet<{ movies: RankingMovie[] }>('/api/v1/movies/top', {
        start_rank: 1,
        type,
        type_value: typeValue,
        ignore_watched: false,
        page,
        limit
    });
}
