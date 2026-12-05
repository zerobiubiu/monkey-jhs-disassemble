/**
 * R7 负例：相对引用回溯超过一层（规范 4.1 R7）。
 *
 * 违规点：`../../constants/site` 回溯 2 层，上限为 1。
 * 引入路径别名后此类引用应改为 `@constants/site`（P6）。
 */
import { SITE_NAME } from '../../constants/site';

export function siteName(): string {
    return SITE_NAME;
}
