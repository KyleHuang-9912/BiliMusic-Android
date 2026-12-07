<p align="center">
  <img src="public/app-icon.png" width="112" height="112" alt="BiliMusic 图标">
</p>

<h1 align="center">BiliMusic</h1>

<p align="center">
  让 B 站成为你的音乐库。<br>
  音乐、有声书与长音频，在电脑、手机和大屏之间延续。
</p>

<p align="center">
  <a href="https://github.com/licpp/BiliMusic-Desktop/releases"><img src="https://img.shields.io/github/v/release/licpp/BiliMusic-Desktop?color=087f8c&label=release" alt="最新正式版本"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-087f8c" alt="MIT License"></a>
  <a href="https://bilimusic.cn"><img src="https://img.shields.io/badge/website-bilimusic.cn-087f8c" alt="BiliMusic 官网"></a>
</p>

<p align="center">
  <a href="#下载">下载安装</a> ·
  <a href="#功能">功能介绍</a> ·
  <a href="https://bilimusic.cn/#changelog">更新日志</a> ·
  <a href="https://github.com/KyleHuang-9912/BiliMusic-Android/issues">问题反馈</a>
</p>

> **来源声明（Fork 说明）**
>
> 本仓库是 [**licpp/BiliMusic-Desktop**](https://github.com/licpp/BiliMusic-Desktop) 的 **Android 端二次开发分支**，非官方版本，与原作者无隶属或合作关系。
>
> 原始代码、界面、文档与版权归原作者及贡献者所有；本项目沿用其 [MIT 许可](LICENSE)，并保留原始版权声明。
>
> 官方仓库：<https://github.com/licpp/BiliMusic-Desktop> · 官网：<https://bilimusic.cn>
>
> 本仓库构建的安装包使用**本地密钥签名**，不能覆盖安装官方版本，也不属于官方发布渠道。

## 本仓库相对原项目的修改

以下改动**仅在 Android 端生效**，桌面、iOS、鸿蒙分支的界面与行为保持原样：

| 范围 | 改动 |
| --- | --- |
| 导航 | 底栏由五项收敛为「主页 / 我的」两项并对称排列；主页改用房子图标；移除图标式搜索快捷入口；「此刻」更名为「我的」 |
| 首屏 | 原「此刻」与「我的」合并为一页：账号卡、最近播放、下载、歌单同页；设置移至右上角齿轮后的子页；删除 Now playing 板块 |
| 列表页 | 最近播放、下载、歌单页删除标题块，改为紧凑统计行「N 首歌曲、M 首已下载」 |
| 下载 | 拆分为「正在下载 / 已下载」两组；新增全部开始 / 全部暂停 / 全部取消；完成后自动转移；「全部暂停」等待原生队列能力 |
| 已下载标记 | 新增下载索引，在歌单、收藏与底部播放条显示「已下载」 |
| 搜索 | 进入主页不再自动唤起输入法；搜索页保留上次访问状态，主动返回才清空 |
| 开发预览 | `npm run dev` 支持 `?platform=android` 预览安卓形态、`?demo=1` 注入只读预览数据（生产构建不生效） |
| 未改动 | Rust 后端、SQLite 与同步协议、Android/iOS/鸿蒙原生播放器、桌面端与大屏版界面 |

原项目的 Issue、PR、Release 与官网仍由原项目维护；**本仓库的问题与建议请提交到[本仓库 Issues](https://github.com/KyleHuang-9912/BiliMusic-Android/issues)**。声明原文见 [NOTICE.md](NOTICE.md)。

![BiliMusic 桌面端界面](docs/screenshots/bilimusic-desktop.png)

### 1.0.0：直播真的能出声、首页换成算法推荐

<p align="center">
  <img src="docs/screenshots/app-icon-1.0.0.png" width="132" height="132" alt="1.0.0 图标：白底彩色简笔画猫头上半">
</p>

这一版不是换皮，是先解决了一个「所有直播间都没有声音」的底层问题，再补上首页推荐与设置精简。

| 范围 | 原版 / 之前 | 1.0.0 |
| --- | --- | --- |
| 直播声音 | 本地代理把直播 FLV 解成裸 ADTS 流给 `MediaPlayer`。安卓打开这种永不结束的流时，`setDataSource` 会一直读不完（同一份数据按实时速率实测要 **13.9 秒**，直播流则永远不返回），`prepareAsync` 永不完成 → 没声音、界面一直缓冲 | 代理把音频封成 **2 秒一段的 MPEG-TS**，用 **HLS** 播放；同一台手机上 `prepare` 只需 **1.56 秒**，`AudioTrack` 以 48 kHz 立体声启动。手机走 HLS，桌面 WebView 仍走渐进 ADTS（Chromium 无原生 HLS） |
| 直播失败处理 | 缺数据/断流只有一次重开，重开后看门狗停摆，界面静默卡住 | 看门狗在重开后继续计时，16 秒内报「直播暂无声音」并自动重试；诊断里 `recovery started / live_reopen` 必有配对结果，错误码 `live_no_data` 不再被日志白名单吞掉 |
| 直播进度条 | 一直扫描的动画，看起来永远在加载 | `直播中` → 进度条**满格静止**；`缓冲中` 才扫描；`已暂停 / 已中断` 为暗色满格 |
| 首页推荐 | 搜索落地页放「寻找下一首歌」文案、说明和 6 个预设关键词 | 删掉这三处；主页改为 **B 站推荐视频**（个人推荐优先，读不到时回退音乐区最新/排行），点卡片直接按音频播放；「换一批」可刷新，手机两列、宽屏自适应；设置里可分别关闭「最近播放」「推荐视频」，两个都关时置顶搜索框居中 |
| 设置 | 「关于 BiliMusic」内含检查更新/下载更新；设置里有云同步入口 | 「关于」只保留版本号，移除应用内检查/下载更新与后台检查；移除云同步入口（引擎与已有配置保留） |
| 应用图标 | 深色底 + 珊瑚/青波形 | **白底 + 彩色渐变简笔画猫头上半**（Android 用矢量自适应图标，桌面/iOS 同步更新） |

<p align="center">
  <img src="docs/screenshots/home-recommend.png" width="620" alt="首页推荐视频区块：深色三列、浅色两列与失败态">
  <br>
  <img src="docs/screenshots/live-progress.png" width="620" alt="直播进度条四种状态：直播中满格静止、缓冲中扫描、暂停与中断暗色">
</p>

实现位置：直播 HLS 在 `src-tauri/src/infrastructure/live_ts.rs` 与 `live_hls.rs`，直播看门狗在 `native/android-player/.../PlaybackService.kt`，首页推荐在 `bilibili_recommend.rs` + `src/features/home/RecommendVideos.tsx`。设计说明见 [LIVE_AUDIO.md](docs/LIVE_AUDIO.md) 与 [HOME_RECOMMENDATIONS.md](docs/HOME_RECOMMENDATIONS.md)。

## 下载

> 以下下载入口、版本号与更新日志都属于**原项目**（licpp/BiliMusic-Desktop），不是本仓库的发布渠道。本仓库只提供自行构建、本地签名的 Android APK，详见上方「来源声明」与 [NOTICE.md](NOTICE.md)。

[**官网下载**](https://bilimusic.cn/#download) · [**GitHub Releases**](https://github.com/licpp/BiliMusic-Desktop/releases) · [**Gitee 国内镜像**](https://gitee.com/yoaker/BiliMusic-Desktop/releases)

| 平台 | 安装包 | 系统与架构 |
| --- | --- | --- |
| macOS | DMG | macOS 12+ · Apple Silicon / Intel |
| Windows | 安装程序 | Windows 10 / 11 · x64 / ARM64 |
| Android 手机 / 平板 | APK | Android 8+ · ARM64 |
| iOS / iPadOS | 自签 IPA | iOS / iPadOS 15+ · ARM64 |
| HarmonyOS NEXT | 未签名 HAP 测试包 | HarmonyOS 6.0+ · ARM64 |
| 车机 / TV | 独立大屏 APK | Android 8+ · ARM64 / ARMv7（32 位）· 触控 / 遥控器 |
| Linux（测试版） | AppImage / DEB | x64 / ARM64 · 尚未经过完整实机测试 |

[iOS 自签安装](https://bilimusic.cn/ios.html) · [鸿蒙签名与安装](https://bilimusic.cn/harmony.html)

**0.4.5 已发布。** 歌单和「我喜欢」支持排序、更换视频和查重，并可自动记住播放倍速。[查看更新记录](https://github.com/licpp/BiliMusic-Desktop/releases/tag/v0.4.5)。

## 功能

- **整理自己的音乐库**：搜索 B 站视频与 UP 主，用歌单、收藏和文件夹收好喜欢的内容。电脑端提供画廊视图，支持拖动整理与多选操作。
- **带上已有歌单**：粘贴网易云、QQ 音乐、酷狗、酷我、咪咕的歌单链接，或导入歌曲列表，自动匹配 B 站视频。支持重试未匹配歌曲、搜索和更换视频，保留原歌单顺序。
- **补全歌曲资料与歌词**：支持批量自动匹配，手动选择过的结果会保留。逐字歌词、翻译、音译和 B 站字幕按需切换，也可通过 AI 字幕自动校准歌词偏移。
- **长内容按章节听**：浏览合集分类，展开分 P，隐藏暂时不想听的 BV 或分 P。合集续播会定位上次内容及所属分类，是否恢复时间进度由续播设置决定。
- **按自己的习惯播放**：队列排序、随机播放、音质切换、离线下载、倍速与断点续播；可选响度均衡，减少不同视频的音量落差。视频、弹幕和全屏播放按需打开。
- **收听正在直播的 UP 主**：登录后列出关注的 UP 主里正在开播的房间，只播放直播声音（本地代理剥离视频），不下载画面。
- **在设备之间延续**：主动连接坚果云后，按需同步歌单、收藏、歌曲修改、歌词设置和播放记录，汇总同一账号的听歌时长、常听歌曲与热力日历。云同步默认关闭，BiliMusic 云暂未开放。
- **适合不同的屏幕**：电脑提供桌面歌词、迷你播放器与自定义快捷键；手机和平板支持后台播放与系统媒体控制；车机 / TV 使用独立的大屏界面，兼顾触控和遥控器操作。
- **在应用内更新**：macOS、Windows、Android 手机 / 平板和大屏版支持检查与下载安装更新；iOS 与鸿蒙提供安装包下载入口。

## 使用声明

> 仅用于学习和测试，请于下载后24小时内删除。不提供任何破解内容。

BiliMusic 是独立开源项目，与哔哩哔哩及其他内容平台无隶属、合作或官方授权关系。

- 项目不内置、托管或销售音视频、歌词及封面等媒体资源；相关内容通过第三方服务获取，权利归相应权利人所有。
- 不提供破解服务，不提供绕过会员、付费、地区或其他访问限制的功能。接口可访问不代表取得平台或内容授权。
- 请在适用法律、平台规则与授权允许的范围内使用，未经许可不得复制、传播或用于商业用途。MIT 许可仅适用于本项目代码，不授予第三方内容使用权。
- 如涉及版权或其他权利问题，请通过[版权反馈入口](https://bilimusic.cn/#feedback)联系维护者；公开 Issue 中请勿提交私人资料。

完整内容见[使用声明与隐私说明](DISCLAIMER.md)。请支持原创与正版。

## 开发与贡献

BiliMusic 使用 **React、TypeScript、Rust、Tauri 与 SQLite**，各端共享业务逻辑，分别对接系统播放器和桌面能力。

```sh
npm ci
npm run tauri dev
```

各平台环境、构建和测试步骤见 [开发指南](docs/DEVELOPMENT.md)。欢迎提交 [Issue](https://github.com/KyleHuang-9912/BiliMusic-Android/issues) 与 [Pull Request](https://github.com/KyleHuang-9912/BiliMusic-Android/pulls)；上游项目的贡献入口见 <https://github.com/licpp/BiliMusic-Desktop>。

## 开源许可

采用 [MIT License](LICENSE)。第三方代码与依赖见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

BiliMusic 是独立开源项目，与哔哩哔哩无隶属关系。[使用声明](DISCLAIMER.md) · [代码来源说明](CLEAN_ROOM.md) · [来源与修改声明](NOTICE.md)

本项目是 [licpp/BiliMusic-Desktop](https://github.com/licpp/BiliMusic-Desktop) 的 Android 二次开发分支，非官方版本；原始版权归原作者所有，遵循 MIT 许可。
