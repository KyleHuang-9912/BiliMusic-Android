# 首页推荐视频

「为你推荐」区块展示 B 站推荐视频，点卡片会用该视频的分 P 生成曲目并进入播放队列。

## 数据来源与回退

| 顺序 | 接口 | 说明 |
| --- | --- | --- |
| 1 | `/x/web-interface/wbi/index/top/feed/rcmd?ps=N&fresh_type=4&feed_version=V8` | **个人推荐**。带账号 Cookie 时是当前账号的推荐；未登录或接口被风控（非 0）时跳过 |
| 2 | `/x/web-interface/newlist?rid=3&pn=1&ps=20` | **音乐区最新**。个人推荐不可用时的回退，内容全部属于音乐区（带 `tid`/`tname`） |
| 3 | `/x/web-interface/ranking/v2?rid=3&type=all` | **音乐区排行**。最后一道回退 |

Rust 侧在 `infrastructure/providers/bilibili_recommend.rs`：`recommend_videos(limit)` 依次尝试上表，返回 `(items, source)`，`source` 为 `personalized` 或 `music`，前端据此显示「为你推荐 / 根据你的 B 站兴趣挑选」或「音乐区推荐 / B 站音乐区最新的视频」。

> 注意：个人推荐条目不携带 `tid`/`tname`，**无法**按分区过滤成音乐区；需要音乐区内容时只能用第 2、3 行的分区接口。

> 实测记录（2026-12-08，匿名 + 访客 Cookie）：`feed/rcmd` 返回 20 条（全分区）；`newlist?rid=3` 返回 20 条音乐区内容；`ranking/v2?rid=3` 当天曾被风控返回 `-352`；`dynamic/region` 与 `region_new` 均 `-404`。

## 首页排布开关

设置 → 首页：

| 开关 | 作用 |
| --- | --- |
| 显示最近播放 | 控制手机主页顶部的最近播放横条 |
| 显示推荐视频 | 控制主页/桌面首页的推荐区块 |

两个开关都关闭时，手机主页只剩置顶搜索框，搜索框在页面中**上下居中**（`data-home-blank` + `justify-content:center`），不再留一块空白区域。

## 界面约定

- 手机主页顺序：置顶搜索框 → 最近播放 → 推荐视频；桌面「此刻」：快捷操作 → 推荐视频 → 最近播放。
- 最近播放横条与推荐卡片使用同一条左边线（手机 `padding:0` + `.stage-scroll` 的 14px），推荐卡片上间距 20px。
- 卡片 16:9 封面，标题两行截断；悬停/聚焦才出现播放按钮；当前播放的条目有青色描边。
- 加载中显示 6 个骨架卡；读取失败显示「推荐暂时读取失败 + 重试」；右上「换一批」重新请求。
- 深色与浅色主题、手机两列、宽屏自适应列数。
