# AI 年度小票

一条命令，把你今年在 Claude Code、Codex 等 AI 编程工具上的用量，打成一张可以晒的年度小票。

## 怎么跑

```sh
npm install
npm run dev -w @ai-wrapped/web                      # 网站，http://localhost:3210
npm run scan -w ai-wrapped                          # 扫描本机，确认后上传并打开你的报告
npm run scan -w ai-wrapped -- --out report.json     # 只在本地存一份报告，不上传
```

网站地址用 `--site` 或环境变量 `AI_WRAPPED_SITE` 指定，默认是本机的 `http://localhost:3210`。

电脑时区和你人不在一个地方时，在命令前加 `TZ=Asia/Shanghai`。

## 隐私

离开你电脑的只有一份报告，里面只有数字、日期、工具名和模型名
（定义见 [`packages/scanner/src/schema.ts`](packages/scanner/src/schema.ts)）。
对话内容、文件路径、项目名、会话编号都不会被读出本机，服务端也不保存任何单次会话的信息；
上传的内容带了别的字段，接口会直接拒收。
代码全部开源，可以自己核对。

## 数据从哪来

- token、花费、对话数：本机运行 [ccusage](https://github.com/ryoppippi/ccusage)（关闭它的遥测），数字和其他用量榜一致。
- 作息、同时开工、子 Agent：我们自己读 Claude Code 和 Codex 的本地记录，只取每次回复的时间。

## 目录

- `packages/scanner` 本机扫描，产出报告
- `packages/insights` 从报告算出页面要展示的内容和年度人格
- `apps/web` 网站：首页、报告页、分享小票，以及接收报告的接口

MIT License
