# Codex 自定义路由生图指南

<!-- project-position-start -->
> **项目定位与展望**：本项目是一款仍在开发中的主机权威、网格体素驱动的开放生存射击/建造原型。当前重点不是宣称“已经很好玩”，而是把战斗、建造、资源、天气、区块流式加载、持久化和怪物进化等底层系统做成可验证、可扩展的框架。现阶段它更适合作为持续开发中的技术与玩法基底；随着内容、平衡、表现和任务结构逐步补齐，目标是形成一个强调真实生存压力、系统性改造和长期演化的末日沙盒。
<!-- project-position-end -->

本项目的生图入口是 `tools/generate-image.ps1`，实现位于 `tools/generate-image.py`。脚本使用项目根目录 `.env` 中的 `IMAGE-GEN-KEY`，默认连接：

- Base URL：`https://codeauv.com/v1`
- 模型：`gpt-image-2`.5
- OpenAI 兼容生图路径：由 SDK 根据 Base URL 自动请求 `/images/generations`
- 默认输出：`output/imagegen/output.png`

不要把 `/images/generations` 拼到 `--base-url`，也不要直接对 Base URL `/v1` 发送生图 POST；Base URL 保持到 `/v1`，脚本会负责调用正确的兼容路径。

以下示例显式传入 `--base-url 'https://codeauv.com/v1'`，确保请求使用这个地址，即使本机的 `IMAGE_GEN_BASE_URL` 环境变量仍指向旧路由。

## 环境变量

`.env` 至少需要：

```dotenv
IMAGE-GEN-KEY=sk-...
```

脚本只在当前进程中使用密钥，不会打印密钥，也不会把密钥写入输出文件。`.env` 已加入 `.gitignore`，不要把真实密钥提交到仓库。

生图依赖 Python `openai` 包。入口脚本会自动尝试 `S:\anaconda3\python.exe`、`D:\anaconda3\python.exe` 和系统 `python`。如需指定解释器，可设置：

```powershell
$env:IMAGEGEN_PYTHON = 'S:\anaconda3\python.exe'
```

## 查看可用模型

```powershell
.\tools\generate-image.ps1 --list-models
```

正常情况下应看到 `gpt-image-2`。如果 `/v1/models` 返回空列表或不包含该模型，先检查网关的图像模型通道；密钥已被接受不代表图像通道可用。

## 直接传 prompt

```powershell
.\tools\generate-image.ps1 `
  --base-url 'https://codeauv.com/v1' `
  --prompt 'A polished low-poly isometric city street scene, detailed environment art, no text or logos' `
  --out '.\output\imagegen\street-scene.png' `
  --model 'gpt-image-2' `
  --size '1536x1024' `
  --quality 'high' `
  --force
```

## 使用 prompt 文件

```powershell
.\tools\generate-image.ps1 `
  --base-url 'https://codeauv.com/v1' `
  --prompt-file '.\tmp\imagegen\street-scene.txt' `
  --out '.\output\imagegen\street-scene.png' `
  --size '1536x1024' `
  --quality 'high' `
  --force
```

`gpt-image-2` 支持常用的 `1024x1024`、`1536x1024`、`1024x1536` 等尺寸；尺寸越大、质量越高，耗时和费用越高。项目脚本固定生成一张 PNG，并同时兼容网关返回的 `url` 和 `b64_json` 两种响应格式。

## 故障排查

- `401` 或 `403`：检查 `.env` 中 `IMAGE-GEN-KEY` 是否为空、过期或复制错误。
- `403 permission_error`，提示 `Image generation is not enabled for this group`：当前密钥所属分组未开启生图，需要在网关启用该分组的图像生成权限，或使用已开通生图的分组密钥；更换图片尺寸不能解决这个权限问题。
- `503 model_not_found`：网关没有为请求模型配置可用的图像通道；这不是本地路径拼接问题。
- `Image response contained neither b64_json nor url`：网关响应格式发生变化，需要更新 `tools/generate-image.py`。
- `Image response was not a PNG file`：上游返回了非 PNG 内容，检查模型或网关的输出格式。

生成结果统一放在 `output/imagegen/`，该目录已被 Git 忽略。
