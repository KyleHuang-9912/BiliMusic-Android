# NOTICE — 来源与修改声明

本仓库 **KyleHuang-9912/BiliMusic-Android** 是开源项目 **BiliMusic-Desktop** 的二次开发分支，非官方版本。

- 原项目仓库：<https://github.com/licpp/BiliMusic-Desktop>
- 原项目作者与贡献者：见上游仓库的提交历史与贡献者列表
- 原项目官网：<https://bilimusic.cn>
- 许可：MIT（见 [LICENSE](LICENSE)），原始版权声明予以保留

本仓库与原作者、原项目维护者**没有隶属、合作或授权关系**。原项目的名称、图标、界面与文档版权归原作者所有；本仓库仅在 MIT 许可范围内进行修改与再分发。

## 本仓库修改了什么

改动仅作用于 **Android 端**（代码中以 `isAndroid` 与 `:root[data-platform="android"]` 隔离），桌面端、iOS、HarmonyOS 与车机/大屏版的界面和行为保持原样。

1. **导航**：底部导航由五项收敛为「主页 / 我的」两项并左右对称排列；主页使用房子图标；移除图标式搜索快捷入口；原「此刻」更名「我的」。
2. **首屏整合**：原「此刻」页与「我的」页合并为一页，包含账号卡、最近播放、下载入口与歌单列表；设置移至右上角齿轮后的子页；删除 Now playing（正在播放）板块。
3. **列表页精简**：最近播放、下载与歌单详情页删除大标题与说明文字，改为紧凑统计行「N 首歌曲、M 首已下载」；保留播放全部、搜索与列表操作。
4. **下载分组**：下载页拆分为「正在下载 / 已下载」两组，新增全部开始 / 全部暂停 / 全部取消；下载完成后条目自动转移；「全部暂停」在原生下载队列提供暂停命令前保持禁用。
5. **已下载标记**：新增统一下载索引，在歌单、收藏与底部播放条上以「已下载」标签标注已完成的曲目。
6. **搜索行为**：进入主页不再自动唤起输入法；搜索页保留上次访问状态，主动返回时才清空。
7. **开发预览**：开发服务器支持 `?platform=android` 在浏览器预览 Android 形态，`?demo=1` 注入只读预览数据；两者均不在生产构建中生效。

未改动范围：Rust 后端、SQLite 数据库与云同步协议、Android/iOS/鸿蒙原生播放器、桌面端与车机大屏界面。

## 关于安装包与问题反馈

- 本仓库自行构建的 APK 使用**本地生成的密钥签名**，与官方发布签名不同，不能覆盖安装官方版本，也不通过官方渠道分发。
- 本仓库的问题与建议请提交到 <https://github.com/KyleHuang-9912/BiliMusic-Android/issues>，不要提交到上游仓库。
- 原项目相关问题、发布与文档仍以上游仓库与官网为准。

---

# NOTICE — Upstream and changes

This repository (**KyleHuang-9912/BiliMusic-Android**) is a derivative of the open-source project **BiliMusic-Desktop**, distributed under the MIT license (see [LICENSE](LICENSE)). It is not an official release, and it is not affiliated with or endorsed by the upstream author.

- Upstream: <https://github.com/licpp/BiliMusic-Desktop>
- Upstream website: <https://bilimusic.cn>

All Android-side UI changes are listed above; the Rust backend, SQLite schema, sync protocol and the native players are unmodified. APKs built from this repository are signed with a locally generated key and cannot replace official builds. Please file issues in this repository rather than upstream.
