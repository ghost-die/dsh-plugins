# OpenAI 账户登录（@local/dsh-openai-login）

在 DeepSeek Harness 的设置 → 模型中增加一张卡片：用 OpenAI（ChatGPT）账号完成授权登录，启用内置的 `openai-codex` 提供方，在模型选择器里直接使用该提供方提供的模型，并查看 Codex 套餐与额度。无需 API Key。

## 它做什么

Harness 自带的 `@deepseek-ai/dsh-llm-pi-ai` 已经包含 `openai-codex` 提供方：ChatGPT 后端端点、`openai-codex-responses` 协议、模型目录、OAuth 令牌换取与自动刷新都由它负责，并且它已经在授权总线上注册了 `llm-pi-ai/openai-codex` 的登录流程（支持浏览器登录和设备码登录）。缺的是 Web 上的入口——模型页没有触发这个流程的地方，未配置的提供方也不会出现在模型列表里。

本插件补齐这两点：

- **Host 半**（`index.js`）在同一来源下提供 `/plugin/openai/*` JSON 接口：读取登录状态、启动/取消登录、回答流程提问、退出登录，以及把空的 `openai-codex` 提供方档案写入模型设置（等价于在模型页添加该提供方）。`quota.js` 另外查询 Codex 套餐与当前用量。
- **Client 半**（`client.js`）在设置 → 模型的页脚渲染一张卡片，显示状态、登录方式选择、一次性验证码和操作按钮；已登录时显示套餐、各额度窗口的剩余百分比、进度条和本地重置时间，并提供手动刷新。

它还为默认 `openai-codex` 路由修正内置自动审核的一处请求兼容问题，见下方“自动审核兼容”。

插件不实现任何模型传输：模型请求仍由 `llm-pi-ai` 发出，凭证仍保存在 Harness 凭证服务里（记录键 `llm-pi-ai/openai-codex`）。只有 Host 端的额度查询会读取该 OAuth 授权，向 OpenAI 官方用量接口 `https://chatgpt.com/backend-api/wham/usage` 发送 `Authorization` 与 `ChatGPT-Account-Id` 请求头；该请求不跟随重定向，有超时限制，不发送刷新令牌，也不发送 API Key 或其他提供方的授权。Client 只接收套餐 ID、额度窗口数值与重置时间，不接触凭证。登录状态与模型传输仍沿用 `llm-pi-ai` 的自动刷新；本插件不会自行轮换令牌。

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

## 额度显示

登录后，同一张 OpenAI 账户卡片会显示 Codex 用量：

- 套餐名称，如 Free、Plus、Pro。已知名称按显示名展示，未来新增且格式有效的套餐 ID 显示为可读名称；未返回、格式异常或标记为 `unknown` 时不显示。
- 接口实际返回的额度窗口：通常是 5 小时额度与每周额度，也可能是单个窗口或其他时长。窗口标题按实际时长生成，不把主窗口固定当作 5 小时。
- 每个窗口的**剩余百分比**（`100 - used_percent`）、进度条和重置时间；进度条另有无障碍数值，低于或等于 20% 时颜色与文字一并提示。
- 最近一次成功读取到有效额度窗口的时间。页面打开且卡片轮询时约每分钟自动刷新一次；也可点 **刷新**。刷新失败或响应缺少有效窗口时保留上一次有效读数与更新时间并显示错误；没有历史读数时不会伪造更新时间。

额度是 ChatGPT/Codex 订阅用量，不是 OpenAI API 的账户余额或账单。接口未返回的窗口、额外额度、重置券或币种余额不会猜测显示。自动刷新依赖卡片所在页面处于打开状态，页面关闭后不运行后台轮询；额度读取也不会发起模型推理请求。

## 自动审核兼容

在 DSH `0.4.0-rc.1` 中，自动审核在准备审核请求时会统一传入 `temperature: 0`。内置 `openai-codex` 的 pi-ai Responses 传输会把这个字段写入上游请求体，而 ChatGPT/Codex 账号接口不接受该字段，导致审核以 `Unsupported parameter: temperature` 失败，工具调用被拦下。

启用本插件的默认 `openai-codex` 路由时，Host 会在 `llm/stream` 最外层安装一个轻量兼容钩子：只对 `purpose: 'auto-review'` 且带有 `temperature` 的 `openai-codex` 请求，去掉这个不受支持的参数，再让修正后的请求经过正常的模型传输与其余中间件。主对话、其他辅助任务、其他提供方、审核策略、审核模型和其余请求参数都不变。这里不修改应用安装包、不读取或代发凭证，也不会让审核跳过或直接放行工具：审核本身仍由内置自动审核插件执行，工具仍要经过其决策。

这是针对当前内置传输行为的兼容处理；插件停用或卸载后钩子随之移除。若以后 DSH 自身修正了审核请求，这里在审核请求不带 `temperature` 时自动不再改写，正常观察即可。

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
| GET | `/plugin/openai/state` | 路由是否注册、模型数、登录状态、流程、当前尝试和缓存的 Codex 额度 |
| POST | `/plugin/openai/login` | 启动登录，`{ "method": "oauth" }` 可指定授权方式 |
| POST | `/plugin/openai/answer` | 回答流程的提问，`{ "value": "..." }` |
| POST | `/plugin/openai/cancel` | 取消进行中的登录 |
| POST | `/plugin/openai/logout` | 删除已保存的登录记录 |
| POST | `/plugin/openai/enable-route` | 写入空的 `openai-codex` 提供方档案 |
| POST | `/plugin/openai/refresh-quota` | 忽略缓存立即发起额度刷新，返回当前状态（完成后由下一次读取取得结果） |

`POST` 只接受与本页面同源（`Origin` 与 `Host` 一致）且 `Content-Type: application/json` 的请求；跨站页面无法读取响应，也无法完成写入。

## 依赖与降级

- 需要 Web 运行时（`webServer` 服务），`inject` 已声明。
- `authorization`、`credentials`、`llm`、`settings` 都是可选依赖：缺少时会返回带代码的错误，卡片显示对应提示，不会让插件加载失败。
- 没有 `llm-pi-ai` 时卡片显示“未找到登录流程”，不会假装可用。
- 额度查询只支持默认的 `openai-codex` 提供方及凭证键，需要 OAuth 形式的授权记录。自定义 `provider` 或 `flowKey` 时其他登录功能保留，但不读取或显示额度；缺少授权、授权过期、接口限流、网络错误或响应缺少有效窗口时显示对应提示，不当作 0% 使用。
- 额度缓存按登录记录隔离：退出登录、重新授权、切换账号、记录被外部修改或插件卸载时立即作废；进行中的旧请求结果不会覆盖新状态。自动刷新去重，不因登录状态的两秒轮询而重复请求额度。

## 卸载

在插件页停用或移除本 bundle。已写入的 `openai-codex` 提供方档案与已保存的登录记录不会自动删除；如不再需要，在 **设置 → 模型** 中移除该提供方，并用卡片的“退出登录”清除凭证。

## 已知限制

- 登录必须在同一个 Host 进程内完成；刷新页面不影响 Host 侧进行中的登录，但重启 Host 会中断它。
- 浏览器登录的回调固定在本机 `127.0.0.1:1455`。Host 与浏览器不在同一台机器、或该端口被 Codex CLI 等程序占用时，请使用设备码登录，或在浏览器登录时粘贴最终跳转地址。
- 登录、刷新和模型请求依赖 OpenAI 的账户与 Codex 接口可达；企业代理或受限网络下可能失败，错误会显示在卡片上。
- 模型目录来自 `pi-ai` 内置目录与账号策略，实际可选模型取决于订阅；本插件不负责提供 API Key 登录。
- 自动审核兼容只覆盖默认 `openai-codex` 路由，且仅移除审核请求里的 `temperature`；不处理未来可能新增的其他不兼容字段。
- Codex 用量接口并非面向第三方客户端的稳定公共 API，字段和可用性可能被 OpenAI 更改；账号需要当前有效的 ChatGPT/Codex 授权。额度读取不会主动轮换访问令牌。如果访问令牌已过期，单纯刷新额度不会恢复：先使用一次该路由的模型，让内置传输自动刷新授权，再刷新额度；也可以重新登录。若授权被撤销或自动刷新失败，需要重新登录。
