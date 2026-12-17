# 2026-12-17 简洁工具栏与主动注册工作记录

## 目的与涉及模块

将独立扩展从带管理控件的侧边列表简化为一行工具栏，增加长按排序和其他扩展正式登记入口的能力。

修改 index.js、manifest.json、package.json、README.md、index.test.js、dom.verify.mjs；新增 package-lock.json、integration.verify.mjs、browser.verify.mjs、本轮 PLAN/WORKLOG 和 docs/evidence/toolbar-360.png。仅 jsdom 为开发依赖，无运行依赖。

## 行为与设计决定

- 工具栏与手柄同为 58px 高，入口 44px，超宽横向滚动。搜索/捕捉/释放/模式进入“⋯”管理面板。移除上下移按钮。
- 450ms 长按后拖动排序，两端自动滚动；短滑横向滚动，抑制滑动或排序后的误点击；Alt+方向键作为键盘排序方式。保留普通点击原按钮及其焦点处理。
- 主动入口由收纳器创建原生按钮，通过 Loom launchers.register/unregister（contractVersion 1）提供 JSON 接口，直接调用者与局部 ID 确定身份，动作只能指向调用者自己的公开能力。重复登记更新，排序记忆不依赖名称。
- 背景：Loom 公共能力边界拒绝传递函数和 DOM，因此用动作能力 ID 代替回调。没有增加 Core/UI 专用逻辑，也没有公开全局回调注册表。
- 每秒检查目标动作可用性，失效入口移除；重启后提供者重新登记。说明中要求提供者监听收纳器生命周期，并在缺席时恢复备用入口；本次未修改其他扩展以替其自动接入。
- 原捕捉/标记路径、节点样式恢复、稳定身份和释放排除继续可用。保留发行 ID floating-hub-portable、author Loom、preferences-v1、实际 activate id 和旧 dock/mode/items 状态。版本提升 0.3.0，新增 registered 偏好项。
- 异步入口显示执行失败提示，运行中禁用以避免重复动作。接口限制、权限要求、加载顺序、清理和 transient user activation 限制写入 README。

## 验证结果

- npm test：4/4 通过。
- npm run test:dom：jsdom 24.1.3，12/12 通过，覆盖捕捉/释放/原节点处理器/恢复/拥有者删除重建/视口/长按排序/键盘排序/旧状态。
- integration.verify.mjs：对本地 Loom 0.49.0 Core 实际调用，登记、同身份更新、两提供者同名 ID 隔离、执行、无效目标、注销、提供者停用移除、收纳器停启后重新登记均通过。仅导入代码，使用独立内存实例，没有连接宿主或修改聊天数据。
- browser.verify.mjs：本机 Edge headless，通过真实指针长按拖动、误触防护、等高及相邻位置、管理面板、360px 横向溢出、点击收起，未出现 pageerror。窄屏截图见 evidence/toolbar-360.png。
- npm run package：生成 dist/floating-hub-portable-0.3.0.zip；最终 CRC、ZIP_STORED、三个运行文件、版本/ID/author 及文件内容一致性验证通过。
- 一次文档写入命令误落在 Loom 主目录，已将新说明移回扩展目录、恢复主 README 到 HEAD（git diff 为空），移除该命令产生的无依赖 package-lock.json。其间误执行主仓库 Node 测试 773/773 通过；不将此作为扩展验收依据。未改动主仓库现有其他修改。

## 未解决与适用范围

未在 SillyTavern 实际安装或 Android 真机、软键盘、屏幕阅读器验收。Edge 鼠标长按不能代替真机触控验收。已有其他扩展不会凭空主动登记，需其作者采用新接口；旧捕捉继续承担兼容。权限暂不可用时入口也会被移除，恢复后由提供者重新登记。每秒检查有至多约一秒清理延迟。主动扩展若忽略说明中的生命周期/备用入口约定，收纳器缺席时可能失去便捷入口。
