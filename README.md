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

> $web-oneshot 做一个同学聚会报名页，发到微信群。无需注册，报名后能改人数，组织者能导出名单。先在本机预览。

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

浏览器打开启动日志里的地址。未指定端口的本地预览先尝试 3000，冲突时自动改用系统分配的端口。可设 `PORT=0` 直接分配，指定固定端口或生产环境则不自动切换。默认仅在本机监听。

便签墙用于演示完整流程。新项目按场景替换示例路由、表结构、测试、配色和文案。

## 验证本地改动

在 Skill 目录运行以下命令。

```bash
node --test assets/starter/test/api.test.js test/regression.test.mjs
node scripts/check-source.mjs assets/starter
node scripts/smoke.mjs assets/starter --paths /,/about,/api/bootstrap
```

`scripts/check-page.mjs` 导出浏览器检查函数，使用示例见[实测与交付](references/verify-and-deliver.md)。脚本检查通过后仍需走真实操作。

已具备 Playwright 和 Chromium 时运行 `node --test test/browser.test.mjs`。使用已安装的 Chrome 可设 `BROWSER_CHANNEL=chrome`。浏览器用例逐项检查两页报名样例的 12 类故障和正常对照。没有 Playwright 时这组测试会标记为跳过。

## 许可

MIT。见 [LICENSE](LICENSE)。
