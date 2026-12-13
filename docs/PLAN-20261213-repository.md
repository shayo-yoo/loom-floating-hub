# 悬浮入口收纳独立项目规划

## 用户任务与范围
仅新建 /sdcard/Documents/STE/loom-floating-hub 独立项目，不修改 Loom-git，不创建远端、提交或安装依赖，不自行指定许可证。主代理负责Git与认证。

## 修改前审查
- 已运行ls/glob确认目标目录不存在，因此没有待覆盖的用户文件。ls/glob不存在错误属于探测结果。
- 已阅读父任务 PLAN-20261213-extension-repos.md、源目录全部5文件，延续已有portable发行安装身份：floating-hub-portable、author Loom、version0.1.1。
- 运行接口为Loom activate({id})生命周期和getState/setState；代码不依赖Core/UI私有实现，不导入本体模块。源入口直接按activate传入id管理状态。
- 本项目仅调整独立工程、清单和说明，保留功能及既有测试；不修改Loom-git代码。

## 实施
1. 将源目录5文件复制到独立根，已存在文件不得覆盖；改manifest和对应测试为portable ID，入口运行逻辑保持。
2. 新增private ESM package.json、jsdom24.x开发依赖声明（不安装）、.gitignore、AGENTS。
3. 保留功能说明，更新安卓本地ZIP安装、作者/无本体文件依赖、测试路径与验证限制。
4. 新增scripts/package.py，仅打包index.js/manifest.json/README.md为dist/floating-hub-portable-0.1.1.zip，使用ZIP_STORED。
5. 运行Node4项及外部jsdom DOM10项、打包与ZIP内容/CRC验证，将实际结果写独立WORKLOG。

## 留痕与归档
每个新任务先需求/接口审查与规划，再实施并记录实际结果。规划与WORKLOG分开；超过200行或24KiB时归档较早已完成段，保留摘要和链接。
