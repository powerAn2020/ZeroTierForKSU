### ⚠️ 安全提醒：ZeroTier 数据泄露事件（2026 年 12 月）
**⚠️ Security Notice: ZeroTier Data Security Incident (December 2026)**

ZeroTier 官方发布安全公告，披露其旧版 Central 系统于 2026 年 12 月 18 日至 22 日期间发生未授权访问，托管 Controller 密钥存在潜在暴露风险（端到端加密网络流量、自建 Controller 与 ZeroTier One 客户端程序未受影响）。详情请查阅官方公告：https://status.zerotier.com/posts/details/PEAUZTB

建议所有使用 ZeroTier Central 托管网络的用户尽快采取以下措施：
- 新建 ZeroTier 网络并将设备迁移至新网络，停用旧网络
- 重置账户多因素认证（MFA）并妥善保存新的恢复码
- 核查账户内是否存在异常设备、管理员或网络配置改动

ZeroTier disclosed unauthorized access to its legacy Central systems between December 18 and 22, 2026, with potential exposure of hosted controller keys (end-to-end encrypted traffic, self-hosted controllers, and ZeroTier One binaries were unaffected). Full official notice: https://status.zerotier.com/posts/details/PEAUZTB

Recommended actions for ZeroTier Central users:
- Create new ZeroTier networks, migrate your devices, and retire old networks
- Reset account MFA and securely store new recovery codes
- Audit your account for unrecognized devices, administrators, or configuration changes

---

### 更新内容 / What's Changed

1. 修复 Moon 节点路径显示原始毫秒时间戳的问题，统一相对时间与延迟格式化，Moon 卡片复用网络节点（Peer）卡片样式  
   Fix raw millisecond timestamps on Moon node paths, unify relative time and latency formatting, and reuse the Peer card style for Moon nodes
2. Moon 页面支持右下角快捷加入（FAB）与手动刷新，抽离共享 `MoonJoinForm` 组件供本地网络与 Moon 页面复用  
   Add quick Moon join (FAB) and manual refresh on the Moons page via a shared `MoonJoinForm` component reused with Local Networks
3. 本地网络与 Moon 节点新增「禁用 / 重新启用」与「彻底删除」分离功能，禁用快照持久化至设备 `/data/adb/zerotier/`，重新启用网络时自动恢复原有配置  
   Separate Disable/Enable and Delete for Local Networks and Moons with device-side persistence under `/data/adb/zerotier/`, automatically restoring saved network settings on re-enable
4. 统一本地网络卡片与 Central 卡片风格及私有/公开徽章；优化长 IPv6 地址与路由展示为单行横向滑动、点击原样复制，超过 2 条默认折叠  
   Align Local Network cards and Private/Public badges with Central; render long IPv6 addresses and routes in single-line horizontally scrollable pills with tap-to-copy and collapse items beyond 2
5. 移动端性能优化：底栏 4 个主页面启用懒挂载与 Keep-Alive 切换，页面请求延后至首帧绘制后触发，移除常驻顶/底栏 `backdrop-blur` 并优化进度条与启动按钮过渡流畅度  
   Mobile performance improvements: lazy-mounted Keep-Alive for the 4 bottom tabs, deferred KSU calls after first paint, removed heavy `backdrop-blur` on persistent bars, and smoothed progress bar / start button transitions
6. 稳定性与缺陷修复：分离 `api.sh` 读写进程检查防止后台 `zerotier-one` 被杀后写操作假成功丢暂存；修复 Central DNS「添加服务器」无反应；修复设置中更新通道无法记忆；补全全站国际化词条  
   Stability & bug fixes: separate read/write PID checks in `api.sh` to prevent silent failures and lost snapshots when `zerotier-one` is killed; fix Central DNS "Add Server" button; persist update channel selection in `zerotier.sh`; complete missing i18n strings across UI
7. Central 加载与交互优化：WebUI 命令执行改为异步非阻塞 `ksu.spawn` 彻底消除加载期间页面卡死与重试无响应；放宽 `curl` 连接/总超时并兼容本地无 `cacert.pem` 场景；补充 Central 错误卡片、重试按钮与空状态，仪表盘未完成加载时显示 `-`  
   Central loading & responsiveness: switch WebUI command execution to non-blocking `ksu.spawn` to eliminate UI freezes and unresponsive retries; increase `curl` connect/total timeouts and guard optional `cacert.pem`; add Central error card with retry button and empty state, and show `-` on Dashboard until loaded
8. 布局与更新源修复：修复节点信息页与 Moon 页因长 IPv6 撑宽导致的整页横向滑动与底栏丢失问题；修复 `dev` 预发布包 `module.prop` 写死更新地址的问题，改为独立 `update` 分支托管固定更新源  
   Layout & updater fixes: fix horizontal overflow and missing bottom nav caused by long IPv6 paths on the Peers and Moons pages; stop hardcoding tagged update URLs in `dev` `module.prop` and publish fixed metadata to the dedicated `update` branch
9. Central 规则与成员能力增强：新增官方 Flow Rules 规则引擎编辑器（默认折叠、内置官方零依赖编译器、实时语法校验、预设模板与编译 JSON 预览）；成员详情新增 Capabilities 与 Tags（枚举自定义下拉框、Flags 位掩码切换、数值输入）可视化管理并优化移动端下拉定位与风格统一  
   Central Flow Rules & member capabilities/tags: add collapsible Flow Rules editor with official zero-dependency compiler, live syntax validation, preset templates, and compiled JSON preview; add Member Capabilities and Tags management (custom portal Select for enums, flag bitmask chips, numeric inputs) with unified styling and mobile alignment
10. Moon Guard 远程运维集成：接入 `zt-moon-guard` HTTPS REST API（纯前端 HMAC-SHA256 签名并经 `api.sh` 调用内置 `curl` 转发，配置以 `600` 权限持久化于 `/data/adb/zerotier/moon_guards.json`）；支持本地 Moon 卡片绑定与独立服务器多实例管理、流量与封禁概览、复用 `PeerCard` 展示在线节点与一键加白解封、白名单/封禁 IP 管理、自动封禁与流量阈值策略、测试推送、默认折叠按需加载日志及 `401` `fail2ban` 防误封保护  
    Moon Guard remote management: integrate `zt-moon-guard` HTTPS REST API (pure-TS HMAC-SHA256 signing proxied via `api.sh` + bundled `curl`, configs stored with mode `600` at `/data/adb/zerotier/moon_guards.json`); support multi-instance local Moon bindings & standalone servers, traffic/ban overview, reused `PeerCard` online peers with one-tap allow & unban, whitelist/banned IP management, auto-ban & traffic threshold policies, test notifications, lazy collapsible monitor logs, and `401` `fail2ban` safeguards
