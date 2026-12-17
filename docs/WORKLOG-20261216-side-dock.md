# 悬浮入口侧边停靠与滑动工具栏工作记录

## 目的和涉及文件

用户希望将高度滑杆定位的悬浮入口改成可自动吸附左右边缘、可展开侧栏工具栏、可左右滑动切换入口，并支持再次点击收起与半透明贴边。修改独立项目中的 `index.js`、`index.test.js`、`dom.verify.mjs`、`manifest.json`、`package.json`、`README.md`；新增本轮计划与工作记录。不修改 Loom 主仓库、Core/UI/Host，不安装依赖，不创建远端或提交推送。

## 行为变化

- 边缘手柄可拖动。pointerup 时按水平位置吸附左侧或右侧，按垂直位置记录纵向位置并夹在可视区域内。默认贴右侧、纵向居中。
- 点击手柄展开/收起长条侧栏。收起时手柄半透明，悬停、键盘聚焦或展开状态恢复可见。移除了左右位置按钮和高度滑杆。
- 入口列表支持横向滑动和方向键改变当前焦点；滑动自身不会触发扩展按钮，点击选中的原入口才运行，并在冒泡后收起工具栏。
- 保留模式切换、输入栏入口、捕获、搜索、排序、释放、原节点事件和焦点、DOM 重建、样式恢复与生命周期清理。

## 兼容性

- manifest ID `floating-hub-portable`、author `Loom`、owned state key `preferences-v1` 不变。
- 发行版本从 0.1.1 提升到 0.2.0。旧偏好中的 `side`/`y` 会迁移为 `dock.side`/`dock.y`；`mode/items/released` 沿用原数据。
- 保持无运行依赖，ZIP 仅包含 index.js、manifest.json 和 README.md。

## 验证

- `npm test`：4/4 通过。
- `node --check index.js`、`index.test.js`、`dom.verify.mjs`：通过。
- `npm run package`：成功生成 `dist/floating-hub-portable-0.2.0.zip`。标准库 ZIP 检查确认只有三个运行文件、ID/author/version 正确、CRC 通过。
- `npm run test:dom` 未能运行：环境找不到可选 `jsdom` 包。根据项目规范没有安装依赖；因此 DOM 手势验收不计为通过。

## 尚未验证

jsdom 手势用例已更新但未在本机执行；没有完成真实 Chromium、安卓触屏/软键盘或屏幕阅读器交互验收。侧栏手势阈值与视觉细节需要在目标设备确认。
