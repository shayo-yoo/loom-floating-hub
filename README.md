# 悬浮入口收纳（独立版）0.1.1

独立的原生 ES 模块扩展，运行时零依赖，不修改 Core/UI。统一收纳扩展的小型入口，保留原 DOM 节点及其事件。参考工作区“酒馆助手脚本-悬浮球收纳（自改）”的 info 与必要逻辑，重新实现行为，没有复制压缩框架、样式加载器或其他依赖。

## 安装与更新

作者为 **Loom**，发行 ID 为 **floating-hub-portable**，与此前独立 ZIP 保持一致。项目运行时零依赖，不导入 Loom 本体文件，也不要求修改 Core/UI/Host；运行需要 Loom 提供公开生命周期及 getState/setState。

1. 使用 Loom0.45+ 的“本地扩展导入 → 选择 ZIP”，选择发行包，核对“悬浮入口收纳（独立版）”后安装并运行。安卓可直接在系统文件选择器中选包，不需要找到 Termux 酒馆目录。
2. 安装或启用独立版前，先在 Loom 扩展管理中停用旧收纳扩展，避免两个实例同时操作入口。不要将此 ZIP 交给 ST 原生扩展 URL 安装器。
3. 后续在本地导入器重新选择同 ID、同作者的新 ZIP 更新，保留原有偏好。内置 floating-hub 的 ID 不同，其偏好不会自动迁移；已有 floating-hub-portable 的状态按相同 ID 延续。

本地包代码保存在当前浏览器、酒馆地址和账户对应的 IndexedDB；清除站点数据或更换浏览器/地址可能需要重新安装，请保留 ZIP。收纳偏好由 Loom 状态存储管理，具体持久性取决于宿主。

## 使用

边缘“收纳”和输入栏“收纳”打开同一个面板。模式下拉切换两个入口、仅边缘或仅输入栏。输入栏锚点不存在时保留边缘入口，防止无法再次打开。

搜索按 title、aria-label、文本和记忆名称筛选。每个入口旁的上下箭头调整收纳顺序，“释放”恢复原位置。明确标记的按钮被释放后会记住自动收纳排除；再次手动捕获可撤销排除。

“捕获入口”进入捕获模式，点击页面小型按钮捕获；“取消捕获”或 Escape 取消。捕获点击不会同时触发该按钮业务。正常点击已收纳入口时保留原处理器，并在冒泡阶段收起收纳面板，避免挡住它打开的窗口。

左右按钮和高度滑杆记忆入口位置。面板跟随该侧与高度布局，并在 visualViewport resize/scroll 时重新计算可见区尺寸和位置以避让软键盘；面板、捕获提示及控件使用不透明深色实体底色和浅色文字，避免主题透明色造成叠字；边框与强调色继续使用 SmartTheme 变量。触控按钮至少44px，搜索输入16px。触摸输入栏入口时阻止 pointerdown 默认失焦，尽量保持输入焦点与键盘。

所有入口和操作均为原生 button/select/input，支持 Tab、Enter/Space、方向键；入口公开 aria-expanded/aria-controls，Escape 关闭面板并恢复可见入口焦点。捕获取消也恢复焦点。若原入口处理器已将焦点移到新窗口，收纳器不会抢回。

与参考脚本不同：模式通过面板下拉切换，位置通过左右按钮和高度滑杆调整；不提供长按、右键菜单、拖拽或 hover 自动收起。移动端不依赖 hover。

## 其他扩展接入

在实际按钮上声明全页面唯一、跨重建稳定的标记及可读标题：

```html
<button type="button" data-loom-launcher="world-book-manager" title="世界书管理器">世界书</button>
```

只有真实小型可交互按钮上的明确标记才会自动收纳。自动收纳不扫描任意悬浮容器。手动捕获接受 button、链接、role=button 或 script_id/data-script-id 小型入口；尺寸限制 12–180 × 12–140 CSS px，不接受包含表单或其他交互控件的容器、页面根、输入编辑区域和自身入口。重复身份不收纳，避免关联错误。

稳定指纹优先级：data-loom-launcher → id → script_id/data-script-id + title/aria-label → 排序后 class + title/aria-label。后两类只有唯一匹配才恢复，不依赖文本作为唯一身份。没有稳定标识或存在重复按钮时，应补充唯一标记。

宿主可在输入栏操作容器上提供 data-loom-input-actions；默认兼容 #send_but_sheld、#send_form。仅增加自己的按钮，不读取 SillyTavern 私有对象。

收纳会改变按钮父节点；按钮应把动作绑定在自身，避免依赖原父节点事件委托或父级 CSS 才能工作。拥有者清理按钮时请通过保留的元素引用或稳定 id/标记定位，不要只查原容器后代。节点被拥有者删除时不复活旧节点；同标记的新节点出现后自动恢复记忆。相同标记在 DOM 中同时有多个节点时不自动选择其一。

## 状态与生命周期

已审查实际 Core 签名：Loom.getState(extensionId, key)、Loom.setState(extensionId, key, value)。getExtensionState(id) 是加载器生命周期查询，实际没有业务用 setExtensionState。使用自己的 preferences-v1 键保存模式、左右侧、高度比例、有序指纹与释放排除；不存 DOM、事件函数或过期的原始样式。跨刷新持久化由宿主 state store 提供；停用/重载是否保留状态遵循 Loom 生命周期。

每次收纳记录原父节点、后继节点、注释占位与完整 inline style（区分没有 style 属性）。释放/停用/卸载恢复节点、顺序和原样式，并清除自有 DOM、style、监听及 MutationObserver；重复销毁安全。若原容器已移除，节点恢复到原离线容器而不强行挂回页面；若拥有者已将节点移到其他在线位置，不覆盖其新样式。拥有者在收纳期间主动改变的 inline style 在释放时回到捕获前快照。

这是独立源码项目，不依赖 Loom 主仓库的扩展索引或构建流程。入口 activate({ id }) 使用实际激活 ID 读写状态；打包清单固定延续 floating-hub-portable 的安装身份。修改后运行本项目测试与打包命令，再通过本地导入器更新 ZIP。

## 开发与打包

在独立项目根目录执行，Node测试不需要安装依赖，Python打包使用标准库：

```sh
npm test
npm run package
```

打包输出 dist/floating-hub-portable-0.1.1.zip，仅包含 index.js、manifest.json 和本说明，使用 ZIP_STORED；测试文件、开发依赖及文档留痕不进入运行包。规划与实际记录分别见 [本轮规划](docs/PLAN-20261213-repository.md) 和 [工作留痕](docs/WORKLOG-20261213-repository.md)。本项目未自行指定许可证。

## 实际验证与复现

基础测试无需额外依赖：

```sh
npm test
# 等价：node --test index.test.js
```

可选 DOM 测试单独执行。package.json 仅声明 jsdom24.x 开发依赖，无运行依赖；若本地已安装开发依赖可用 npm run test:dom。本次没有安装依赖，实际使用外部 jsdom31.2.0 验证；声明的24.x尚未单独安装验证：

```sh
LOOM_JSDOM_PATH=/tmp/loom-extension-verification/node_modules/jsdom/lib/api.js \
  npm run test:dom
```

已运行：基础 4 项与 jsdom DOM 交互 10 项全部通过，新增半透明主题背景和黑色主题文字下仍保持实体底色/可读文字的检查。覆盖原节点业务处理器与焦点、自动收纳与重复身份、手动取消、释放排除跨重载、搜索排序与位置、owner 删除/重建和父容器移除、原样式与节点顺序恢复、observer 收敛、停用后无继续捕获、visualViewport 尺寸与输入焦点。

DOM 测试使用可控尺寸和模拟 visualViewport；本机没有可用 Chromium，未完成真实浏览器/Android 软键盘或屏幕阅读器人工验收。测试没有改动宿主聊天、世界书或角色数据。实际主题配色与移动端键盘还需集成环境验收。
