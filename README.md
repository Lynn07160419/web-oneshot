# web-oneshot

供 Codex 和 Claude Code 使用的中文建站技能。根据项目选择技术栈，在本机预览，并用浏览器验证手机布局、分享入口、表单和照片草稿等关键操作。

## 安装

在 macOS 或 Linux 上按使用的工具选一种方式。已安装过的目录无需重复克隆。

**只用 Codex**

```bash
mkdir -p "$HOME/.agents/skills"
git clone https://github.com/Lynn07160419/web-oneshot.git "$HOME/.agents/skills/web-oneshot"
```

**使用 Claude Code，或两者共用**

```bash
mkdir -p "$HOME/.claude/skills"
git clone https://github.com/Lynn07160419/web-oneshot.git "$HOME/.claude/skills/web-oneshot"
```

要和 Codex 共用同一份文件，在 Codex 的技能目录下添加链接。若已单独安装 Codex 版，请先保留需要的本地改动，避免重复安装。

```bash
mkdir -p "$HOME/.agents/skills"
ln -s "$HOME/.claude/skills/web-oneshot" "$HOME/.agents/skills/"
```

## 使用

在新会话中输入需求。Codex CLI 可用 `$web-oneshot`，Claude Code 可用 `/web-oneshot`。桌面版还可以从技能选择器中选择 `web-oneshot`。

> $web-oneshot 做一个读书会的签到页，发到微信群。无需注册，签到后能改，组织者能导出名单。先在本机预览。

已有代码沿用原技术栈，纯展示页可以直接做静态站点。未获授权时不推送代码、不对外发布。

## 文件导航

- [SKILL.md](SKILL.md) 根据任务选择参考资料和测试。
- [设计](references/design.md) 与 [国内分享](references/china.md) 涵盖移动端、中文字体和微信、QQ 等场景。
- [前端做法](references/frontend-patterns.md) 包含弹层、照片、草稿和分享。需要时可单独拷贝 [照片草稿模块](assets/photo-draft.mjs)。
- [技术方案](references/architecture.md) 介绍可选的单机 Node + SQLite 骨架。
- [实测与交付](references/verify-and-deliver.md) 说明三个检查工具的适用场景。

## 试用骨架

使用 Node 22.13 以上，无需安装依赖。在本目录执行以下命令，目标选择一个新的空目录。

```bash
cp -R assets/starter ../my-site
cd ../my-site
npm start
```

浏览器打开启动日志里的地址。未指定端口的本地预览先尝试 3000，有别的程序占着时（包括只在所有地址上监听的程序）自动改用系统分配的端口。可设 `PORT=0` 直接分配，指定固定端口或生产环境则不自动切换，冲突时报错退出。默认仅在本机监听，部署时按 `.env.example` 里的说明改 `HOST`。

骨架的 `server/image.js` 用来在服务端去掉照片里的拍摄位置等信息，支持 JPEG、PNG、WebP，保留照片方向。

便签墙用于演示完整流程。新项目按场景替换示例路由、表结构、测试、配色和文案。

## 验证本地改动

在 Skill 目录运行以下命令。

```bash
node --test assets/starter/test/*.test.js test/regression.test.mjs
node scripts/check-source.mjs assets/starter
node scripts/smoke.mjs assets/starter --paths /,/about,/api/bootstrap
```

`scripts/check-page.mjs` 导出浏览器检查函数，使用示例见[实测与交付](references/verify-and-deliver.md)。脚本检查通过后仍需走真实操作。

已具备 Playwright 和 Chromium 时运行 `node --test test/browser.test.mjs`。使用已安装的 Chrome 可设 `BROWSER_CHANNEL=chrome`。浏览器用例逐项检查两页报名样例的 12 类故障和正常对照。没有 Playwright 时这组测试会标记为跳过。

## 评测

`evals/` 里有六个测试用例，格式与 `claude plugin eval` 相同。每个用例包含用户原话和逐条评分项。评分时要实际启动网站、点击、发请求，不能只看代码。改进这个技能时，最好另出几道没用过的新题检验，避免只对着这几道题调。

2026 年 12 月跑过两轮。每种情况只做一遍，由不知道版本的评分方实测打分，所以结果只能看大致方向。

**第一轮：用这个技能和不用任何技能比。** 题目是摄影师主页、同学聚会报名、宿舍二手。两边都通过了 35 条里的 34 条。用技能的版本平均多花约 27% 的时间、44% 的 token，三组评分方都略倾向不用技能的版本。这一轮之后精简了说明，并补了端口回退、照片草稿和页面检查。

**第二轮：精简后的版本和第一版比。** 题目是茶饮店电子菜单、羽毛球每周报名、学生拍照交作业。新版通过 32 条，第一版 33 条。差的那一条是新版没有编造电话号码，这条评分项后来改了。新版平均快约 12%。两版共有的问题是直接上传的照片保留了拍摄位置、交作业时没有提醒未成年人数据的保管。新版的退步是私密照片拿到地址就能打开，部署到内网时监听地址要用户自己改。这些都已补进说明和骨架，但还没有重新评测。

## 许可

MIT。见 [LICENSE](LICENSE)。
