# AI 年度总结

<https://airecap.dev>

把你今年在 Claude Code、Codex、CodeBuddy 等 AI 编程工具上的用量，做成一份可以分享的年度总结；
还能上排行榜，和朋友 PK。

## 怎么跑

```sh
npm install
npm run dev -w @xiaopiao/web                  # 网站，http://localhost:3210
npm run scan -w xiaopiao                      # 扫描本机，确认后上传并打开你的报告
npm run scan -w xiaopiao -- --out report.json # 只在本地存一份报告，不上传
npm run seed -w @xiaopiao/web                 # 往本机数据库放几个示例用户，看排行榜和 PK
```

访客用的命令是 `npx <网站地址>/cli.tgz`：命令行工具由网站自己提供（`apps/web/scripts/pack-cli.mjs` 打包），
不依赖 npm 上的包名。不想开终端的人，把首页那句话发给自己的 AI 编程助手，由它来跑同一条命令。

网站地址用 `--site` 或环境变量 `XIAOPIAO_SITE` 指定，默认是本机的 `http://localhost:3210`。

电脑时区和你人不在一个地方时，在命令前加 `TZ=Asia/Shanghai`。

网站有中文和英文两种语言：按浏览器语言自动选，页面顶部可以切换；文案都在 `apps/web/lib/messages/`，加一种语言就是加一个文件。链接预览图目前只有中文。

## 隐私

离开你电脑的只有一份报告，里面只有数字、日期、工具名和模型名
（定义见 [`packages/scanner/src/schema.ts`](packages/scanner/src/schema.ts)）。
对话内容、文件路径、项目名、会话编号都不会被读出本机，服务端也不保存任何单次会话的信息；
上传的内容带了别的字段，接口会直接拒收。

上传后只有你的浏览器拿到一把钥匙（服务端只存它的哈希），凭它可以上榜、下榜或删除整份报告。
服务端额外保存的只有两项，都由你自己填：上榜时的昵称，和你在「订阅」卡上从固定清单里勾选的 AI 订阅。
代码全部开源，可以自己核对。

网站对自己的使用情况只记每天的合计次数（多少人来过、各页面和按钮的次数、命令被下载的次数、访客从哪来），
不记是谁、不记 IP、不按单份报告统计，也没有第三方统计脚本；能记的事件是一份固定清单
（[`apps/web/lib/event-names.ts`](apps/web/lib/event-names.ts)）。站长在 `/stats/<STATS_KEY>` 看这些数字，
`STATS_KEY` 没设置时这个页面不存在；`deploy/deploy.sh` 会在服务器上生成一个并打印地址。

## 数据从哪来

- token、花费、对话数：本机运行 [ccusage](https://github.com/ryoppippi/ccusage)（关闭它的遥测），数字和其他用量榜一致。
- ccusage 不支持的工具（目前是 CodeBuddy 和 WorkBuddy）：我们自己读它们的本地记录，只取 token 数。
  这些工具没有公开标价，所以只算 token、不算金额；ccusage 哪天支持了，自动改用它的数字。
- 作息、同时开工、子 Agent：我们自己读 Claude Code、Codex、CodeBuddy、WorkBuddy 的本地记录，只取每次回复的时间。
- 豆包桌面端的本地记录里没有 token 数，暂时统计不了。

「订阅」卡上的产品图标来自 [lobe-icons](https://github.com/lobehub/lobe-icons)（MIT）；各图标是其所有者的商标，这里只用来标明用户订阅的产品。

## 目录

- `packages/scanner` 本机扫描，产出报告
- `packages/insights` 从报告算出页面要展示的内容和年度人格
- `apps/web` 网站：首页、报告页、分享卡片（把全年用量画成一排楼）、排行榜、PK、链接预览图，以及接收报告的接口

MIT License
