# 2026-12-17 发布同步记录
目的：将用户已确认完成的 0.3.0 工具栏与主动入口功能同步到既有远端。
涉及模块：独立扩展源码、清单、测试、README、锁文件、开发记录及窄屏截图。发行 ID、author 和状态键不变；不提交 node_modules/dist。
远端检查：默认 main；初始提交 08f071f3f08ae5eaf7881ad039cc25d866fb5457，清单为 0.1.1；AGENTS 与本地一致。用户本轮要求构成本次提交/推送的明确授权。
验证依据：前次已完成 Node 4/4、DOM 12/12、真实 Core 接口、Edge 窄屏与长按排序、ZIP CRC 和内容一致性检查；细节与限制见 WORKLOG-20261217-toolbar-registry.md。本次发布不修改功能代码。
传输选择：Git HTTPS 连接超时，改用已认证 GitHub Git 数据 API，创建以原 main 为父的新提交，非强制更新 main；更新后核验远端引用与本地文件 blob SHA。提交/引用的确切结果由本轮聊天回执报告。
仍有限制：尚未在实际 SillyTavern / Android 真机上安装验收；其他扩展需采用新接口才会主动登记。未创建 GitHub Release；发行 ZIP 在本地，仓库可运行打包命令生成。
