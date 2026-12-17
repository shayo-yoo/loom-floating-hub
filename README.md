# 悬浮入口收纳（独立版）0.3.0

运行时零依赖的原生 ES 模块扩展。发行 ID 保留 floating-hub-portable，作者 Loom。不修改 Loom Core/UI/Host。

## 安装更新

在 Loom 的“本地扩展导入 → 选择 ZIP”中选择 dist/floating-hub-portable-0.3.0.zip。同 ID、同作者更新沿用偏好；请先停用其他收纳扩展，避免争用节点。本包不交给 ST 原生 URL 安装器。

捕捉兼容功能需要 Loom 0.45+ 的公开生命周期和 getState/setState；主动登记需要具有 createCapabilityClient 的能力接口（已用本工作区 0.49.0 Core 验证）。旧宿主缺少能力接口时仍可捕捉，不提供主动登记。

本地包代码保存在当前站点、浏览器及账户的 IndexedDB。清除站点数据后可能需要重装，请保留 ZIP。

## 使用

- 点击边缘“收纳”或输入栏“收纳”，展开单行工具栏。工具栏与边缘手柄同为 58px 高，入口触控高度为 44px。
- 短按入口启动所属扩展并收起工具栏。按住约 450ms 后拖动排序，松开保存；拖到两端时自动滚动。长按后的点击不会误启动入口。
- 未长按直接左右拖动可滚动入口；入口多时保持一行，不变成列表。键盘方向键切换入口，Alt + 方向键排序，Escape 收起。
- “⋯”打开管理面板，包含搜索、捕获、释放/移除及入口显示模式。关闭管理后回到工具栏。搜索内容在当前会话中继续生效，清空后恢复全部入口。
- 拖动边缘手柄可调整高度并自动吸附左右边缘；收起时半透明贴边。输入栏锚点丢失时保留边缘入口。
- 捕获模式点击页面小型按钮进行收纳，捕获点击不会启动原动作；取消按钮或 Escape 取消。
- 无入口时工具栏显示“暂无入口”，仍能进入管理。手机布局使用 visualViewport 响应键盘、缩放和滚动。

## 主动登记（扩展开发者）

普通用户无需配置下面的接口。其他扩展接入后可以完全不创建独立悬浮球，由收纳器创建和管理入口。

通过 Loom 公开能力调用；不传 DOM、回调函数或 HTML，不修改 Core。调用目标为实际安装的收纳扩展 ID（官方包是 floating-hub-portable），契约版本 1。

| 能力 | 输入 | 成功 data |
| --- | --- | --- |
| launchers.register | entryId、name、capabilityId；可选 shortLabel、contractVersion | { entryId } |
| launchers.unregister | { entryId } | { removed: boolean } |

入口身份为直接调用者扩展 ID + entryId；调用者只能登记自己拥有的动作，不能指定其他扩展为 owner。不要委托中间扩展替你登记。同身份重复登记更新入口，不产生副本。

entryId/name 非空且最多 80 字符；capabilityId 最多 200 字符；shortLabel 为最多 12 字符的短文本（可用 emoji），默认显示名称。contractVersion 是目标动作的正整数版本，默认 1。组合身份长度不得超过 200 字符，最多记忆 200 个入口。

点击后收纳器以自己的代次 client 调用所属扩展的 capabilityId，输入 null。目标动作必须接受 null 并返回有限 JSON（无业务结果时返回 null）。登记时检查动作是否可用；失败通过 Loom 标准失败 envelope 返回。动作运行期间禁用按钮；执行失败显示可关闭提示。动作不应要求未授予收纳器的权限；接入者应使用专门的“打开界面”能力，而不是把带业务写入的能力直接当入口。

最小调用片段（放在扩展自身 activate 中，Loom 生命周期钩子保持同步）：

~~~js
const L = globalThis.Loom;
L.registerCapability(id, {
    id: 'ui.open', name: '打开工具', contractVersion: 1,
    effects: ['write'], input: { type: 'null' },
    execute() { openMyWindow(); return null; },
});
const client = L.createCapabilityClient(id);
const result = await client.call('floating-hub-portable', 'launchers.register', {
    entryId: 'main', name: '我的工具', shortLabel: '工具',
    capabilityId: 'ui.open', contractVersion: 1,
}, { contractVersion: 1 });
~~~

上面 await 片段应在单独的 async 接入函数中执行并捕获异常，不能把 activate 改成 async。成功后由扩展自己隐藏或不创建原悬浮球；收纳器不会猜测并删除第三方 UI。失败时保留自己的备用入口。

接入者应监听 core:extension:activated，当事件 payload.id 为收纳器 ID 时重新登记，处理加载顺序与收纳器重启；用 core:extension:deactivated / unloaded 恢复备用入口，并在自身停用时清理订阅。subscribe 返回取消订阅函数。登记结果可能迟到，更新备用 UI 前检查 client.signal.aborted。不要将硬依赖用于希望在收纳器缺席时仍可独立运行的扩展。

收纳器每秒检查登记动作的可用性；提供者停用、卸载、权限或契约不可用时移除入口，最多约一秒延迟。恢复后需要重新登记（权限恢复可由提供者重试）。注销移除本轮入口，保留排序记忆；收纳器重启不执行旧扩展代码，等待重新登记。管理中的“移除”删除记忆，后续主动登记可重新加入。顺序按 preferences-v1 持久保存；实际持久性遵循宿主 store。

## 原按钮兼容接入

尚未改造的扩展可以在真实按钮上声明跨重建稳定、页面唯一标记：

~~~html
<button type="button" data-loom-launcher="world-book-manager" title="世界书管理器">世界书</button>
~~~

显式标记的唯一小按钮会自动收纳。不会扫描任意悬浮容器。手动捕获接受 button、链接、role=button 或 script_id/data-script-id 小入口，尺寸 12–180 × 12–140 CSS px；拒绝页面根、输入编辑区、含其他交互控件的容器及自身节点。

指纹优先级：data-loom-launcher → id → script_id + title/aria-label → 排序 class + title/aria-label。后两者仅在唯一匹配时恢复，不以文本作为唯一身份。释放显式标记按钮后记忆排除，手动捕获可撤销排除。

捕捉移动原节点，保留自身事件；依赖父容器委托事件或父级 CSS 的按钮可能不兼容。拥有者应通过保留引用或稳定标记清理节点。原节点被删除不会复活；同标记的新节点出现后恢复收纳，重复身份不自动选择。

输入栏锚点依次匹配 [data-loom-input-actions]、#send_but_sheld、#send_form，只添加自身按钮，不读取 ST 私有对象。触摸输入栏入口时尽量保留输入焦点及键盘；原动作把焦点移至窗口后不抢回。

## 状态、恢复与生命周期

保留实际 activate({ id }) 身份、preferences-v1 键和旧 mode/dock/items/released 数据；旧 side/y 继续迁移。只保存描述与顺序，不保存 DOM、函数或原始样式。新增 registered 类型用于主动入口，旧入口顺序沿用。

捕获时记录父节点、后继、注释占位及完整 inline style。释放、停用和卸载时恢复节点与样式，移除自身 DOM、观察器、监听、手势计时器和登记检查定时器，重复销毁安全。原容器已移除时回到离线容器；拥有者已移动在线节点时不覆盖其新样式。捕获期间 owner 改 inline style，释放会恢复捕获前快照。

主动接口依赖同页面协作及 Loom 身份约定，不是恶意脚本安全沙箱。异步能力不保证浏览器 transient user activation，打开系统剪贴板、全屏或弹出窗口等动作需接入者另行验证。

## 开发与验证

~~~sh
npm install
npm test
npm run test:dom
npm run package
~~~

Node 测试 4 项、jsdom 24 DOM 测试 12 项通过。integration.verify.mjs 使用 LOOM_CORE_MODULE 指定本地 Core index.js（绝对路径），验证真实 Core 的登记、更新、隔离、执行、失效与停启。browser.verify.mjs 使用 LOOM_PLAYWRIGHT_MODULE 指定开发环境 Playwright index.mjs，并使用本机 Edge；真实浏览器验证等高/同位置、长按排序、误触防护、管理、360px 溢出和点击收起；截图见 docs/evidence/toolbar-360.png。两个可选脚本不进入发行包。

ZIP 仅包含 index.js、manifest.json、README.md，ZIP_STORED，无运行依赖。尚未在实际 SillyTavern 中安装验收，也未完成 Android 真机软键盘、触控和屏幕阅读器验收；浏览器脚本的鼠标检查不能替代真机触摸。

本轮设计与结果见 docs/PLAN-20261217-toolbar-registry.md 和 docs/WORKLOG-20261217-toolbar-registry.md。旧决定与验证限制仍保留在既有 20261213 / 20261216 规划、日志中。本项目不自行指定许可证。
