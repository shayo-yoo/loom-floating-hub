# 悬浮入口收纳独立项目工作留痕

## 任务与审查
- 仅建立loom-floating-hub独立项目，不修改Loom-git；父任务Git与认证由主代理处理。
- 开始时ls/glob确认目标目录不存在；随后读取父任务PLAN、源目录5文件，并先创建独立PLAN。
- 使用exclusive文件创建复制全部5文件，不覆盖已有用户文件。

## 实际修改
- index.js和dom.verify.mjs与来源逐字节一致。原activate按传入id调用createHub，独立运行不依赖Loom本体文件。
- manifest保留author Loom/version0.1.1，ID与名称改为既有发行floating-hub-portable/悬浮入口收纳（独立版），对应清单测试断言同步。
- 新private ESM package.json：test=node --test index.test.js，test:dom=node dom.verify.mjs，package=python3 scripts/package.py；仅声明jsdom ^24.1.3开发依赖，无runtime依赖，没有安装依赖或生成lock。
- README保留功能、按钮接入、状态/生命周期、移动端与原验证限制；补Loom0.45+本地ZIP导入、旧hub先停用、同ID作者更新、浏览器本地存储和独立根命令，不使用ST原生URL安装器。
- 新scripts/package.py用标准库ZIP_STORED，仅打index.js、manifest.json、README.md至dist/floating-hub-portable-0.1.1.zip；新增.gitignore忽略node_modules/dist和AGENTS任务审查/规划/留痕/归档规则。
- 未新建远端、未git init、未提交、未推送、未指定license；未改Loom-git。

## 验证结果
- npm test：4/4通过，exit0。
- LOOM_JSDOM_PATH=/tmp/loom-extension-verification/node_modules/jsdom/lib/api.js npm run test:dom：10/10通过，exit0。实际外部jsdom版本31.2.0，不把声明的24.x当作已验证；未安装依赖。
- npm run package：exit0，产物位于dist/floating-hub-portable-0.1.1.zip。
- Python ZIP检查：恰好3个运行文件、内容与当前源码一致、CRC通过、全条目ZIP_STORED、ID/author/version正确。确认index.js/dom.verify.mjs与源一致，node_modules与.git均不存在。
- jsdom使用模拟尺寸与visualViewport，尚未完成真实浏览器/安卓软键盘/屏幕阅读器人工验收，没有操作宿主聊天、角色或世界书。

## 后续与文档治理
主代理已完成GitHub设备授权，账号shayo-yoo；初始化main并创建公开远端https://github.com/shayo-yoo/loom-floating-hub，origin已配置。本次初始提交随后推送，最终远端ref核验由父任务工作留痕记录。以上“未git init/远端”是子任务结束时状态。规划/工作留痕独立；超过200行或24KiB归档已完成旧段并保留摘要链接，本轮未达到阈值。
