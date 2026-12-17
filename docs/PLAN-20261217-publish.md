# 2026-12-17 发布同步计划
用户明确要求将已完成的更新推送至远端仓库，授权本次提交与推送。远端为 shayo-yoo/loom-floating-hub，默认分支 main。
本地为无 .git 的源码副本；Git HTTPS 连接失败，而已认证 gh API 可用，因此通过 Git 数据 API 创建基于现有 main 的增量提交，非强制更新引用，保留远端历史。
先核对远端 AGENTS 与清单（当前为初始 0.1.1），保留远端其他内容；同步最新 0.3.0 源码、说明、测试和开发记录，不上传 node_modules 或忽略的 dist，不创建远端、不修改许可证。ZIP 可由 npm run package 复现。
提交后检查 main SHA 和每个文件的 Git blob SHA，确认实际远端字节与本地相同。若引用有并发变化，停止引用更新并重新评估。
