# OpenAI 账户登录（@local/dsh-openai-login）

在 DeepSeek Harness 的设置 → 模型中增加一张卡片：用 OpenAI（ChatGPT）账号完成授权登录，启用内置的 `openai-codex` 提供方，然后在模型选择器里直接使用该提供方提供的模型。无需 API Key。

## 它做什么

Harness 自带的 `@deepseek-ai/dsh-llm-pi-ai` 已经包含 `openai-codex` 提供方：ChatGPT 后端端点、`openai-codex-responses` 协议、模型目录、OAuth 令牌换取与自动刷新都由它负责，并且它已经在授权总线上注册了 `llm-pi-ai/openai-codex` 的登录流程（支持浏览器登录和设备码登录）。缺的是 Web 上的入口——模型页没有触发这个流程的地方，未配置的提供方也不会出现在模型列表里。

本插件补齐这两点：

- **Host 半**（`index.js`）在同一来源下提供 `/plugin/openai/*` JSON 接口：读取登录状态、启动/取消登录、回答流程提问、退出登录，以及把空的 `openai-codex` 提供方档案写入模型设置（等价于在模型页添加该提供方）。
- **Client 半**（`client.js`）在设置 → 模型的页脚渲染一张卡片，显示状态、登录方式选择、一次性验证码和操作按钮。

插件不实现任何模型传输，也不读取凭证内容：请求仍由 `llm-pi-ai` 发出，凭证仍保存在 Harness 凭证服务里（记录键 `llm-pi-ai/openai-codex`）。

> **关于提供方：** 当前 DSH 版本的 `openai` 路由只提供 API Key 登录，没有 ChatGPT 账号 OAuth 流程。因此本插件默认使用内置的 `openai-codex` 提供方作为“OpenAI 账户授权”的模型入口；它使用 ChatGPT 账号，而不是 API Key。

## 使用

1. 在 DSH 插件页输入 `https://github.com/ghost-die/dsh-plugins.git#path:/openai-login` 安装并启用本 bundle（也可使用 `plugin_manager` 的 `install_bundle`）。注意仓库根地址不是安装地址。
2. 打开 **设置 → 模型**，页面底部出现 “OpenAI 账户” 卡片。
3. 点 **启用 OpenAI 提供方**。这会写入一个空的 `openai-codex` 档案，`openai-codex` 路由随即注册，卡片会显示可用模型数量。
4. 点 **使用 OpenAI 登录**，然后选择登录方式：
   - **浏览器登录**：卡片会显示 OpenAI 授权页链接，点击后在新标签页打开；授权完成后浏览器会回到本机 `127.0.0.1:1455` 的回调地址。如果回调没有自动完成，把浏览器最终的跳转 URL 粘贴到卡片输入框里继续。
   - **设备码登录**：卡片会显示 `https://auth.openai.com/codex/device` 和一次性验证码，在浏览器里打开该页面并输入验证码即可，适合远程 Host 或无法接收本机回调的环境。
5. OpenAI 确认后卡片自动变为“已登录”。在模型选择器或 **设置 → 模型** 中选择模型开始对话。

需要能够使用 Codex 的 ChatGPT 账号；实际可用模型、额度与权限取决于账号套餐和 OpenAI 的策略。

## 配置（可选）

`cordis.patch.yml` 中该行的 `config` 可覆盖默认值：

| 字段 | 默认值 | 含义 |
| --- | --- | --- |
| `provider` | `openai-codex` | 目标模型路由 |
| `flowKey` | `llm-pi-ai/<provider>` | 授权总线上的凭证键 |
| `modelPluginId` | `llm-pi-ai` | 提供方所属插件名，仅用于错误提示 |
| `basePath` | `/plugin/openai` | HTTP 接口挂载路径（改动后需同步 `client.js` 里的 `BASE`） |

默认值适用于官方 `llm-pi-ai` 组合，一般不需要改。

## 接口

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/plugin/openai/state` | 路由是否注册、模型数、登录状态、流程与当前尝试 |
| POST | `/plugin/openai/login` | 启动登录，`{ "method": "oauth" }` 可指定授权方式 |
| POST | `/plugin/openai/answer` | 回答流程的提问，`{ "value": "..." }` |
| POST | `/plugin/openai/cancel` | 取消进行中的登录 |
| POST | `/plugin/openai/logout` | 删除已保存的登录记录 |
| POST | `/plugin/openai/enable-route` | 写入空的 `openai-codex` 提供方档案 |

`POST` 只接受与本页面同源（`Origin` 与 `Host` 一致）且 `Content-Type: application/json` 的请求；跨站页面无法读取响应，也无法完成写入。

## 依赖与降级

- 需要 Web 运行时（`webServer` 服务），`inject` 已声明。
- `authorization`、`credentials`、`llm`、`settings` 都是可选依赖：缺少时会返回带代码的错误，卡片显示对应提示，不会让插件加载失败。
- 没有 `llm-pi-ai` 时卡片显示“未找到登录流程”，不会假装可用。

## 卸载

在插件页停用或移除本 bundle。已写入的 `openai-codex` 提供方档案与已保存的登录记录不会自动删除；如不再需要，在 **设置 → 模型** 中移除该提供方，并用卡片的“退出登录”清除凭证。

## 已知限制

- 登录必须在同一个 Host 进程内完成；刷新页面不影响 Host 侧进行中的登录，但重启 Host 会中断它。
- 浏览器登录的回调固定在本机 `127.0.0.1:1455`。Host 与浏览器不在同一台机器、或该端口被 Codex CLI 等程序占用时，请使用设备码登录，或在浏览器登录时粘贴最终跳转地址。
- 登录、刷新和模型请求依赖 OpenAI 的账户与 Codex 接口可达；企业代理或受限网络下可能失败，错误会显示在卡片上。
- 模型目录来自 `pi-ai` 内置目录与账号策略，实际可选模型取决于订阅；本插件不负责提供 API Key 登录。
