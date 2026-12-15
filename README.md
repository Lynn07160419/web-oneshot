# web-oneshot：一步到位做网页

一个给 Claude Code 用的 skill。交代一句“做一个 XX 网页，做完我直接用”，它让 Claude 按一套固定的节奏把整件事做完：开工前一次问完，之后自己定方案、写前后端、在浏览器里逐项实测、写好说明并推送，最后如实汇报哪些验证了、哪些没有。

这套做法是从一次实际的通宵任务里整理出来的：用户睡前交代需求，第二天早上拿到一个带账号、照片视频上传、相册翻看、年度总结、导出和分享海报的留言网站。skill 里记的是那次哪些做法管用、哪些地方踩了坑。

面向中文用户和国内的传播环境：微信内置浏览器、小红书、域名备案、国内云服务器、国内大模型。

## 里面有什么

```
SKILL.md                    整体节奏：七个步骤，每步为什么这么做
references/
  kickoff.md                开工时该问什么、不该问什么，授权怎么一次要齐
  design.md                 从主题里找长相；中文字体；手机优先；界面文案
  architecture.md           默认技术栈；账号；安全清单；限流；上传；导出；AI 兜底；测试
  frontend-patterns.md      路由、弹层、表单、照片压缩、海报、音乐，和一张踩坑表
  china.md                  备案、微信、小红书、外部资源、共用出口地址
  verify-and-deliver.md     浏览器实测清单、交付清单、汇报的写法
scripts/
  check-source.mjs          查源码里的不可见字符和语法错误
  smoke.mjs                 在一份干净的副本上起服务，查漏提交的文件和类型不对的静态文件
assets/starter/             零依赖的起步骨架，复制出来 npm start 就能跑
```

### 起步骨架

Node 22.13 以上，不装任何依赖，不需要构建。

- 服务端：`node:http` + `node:sqlite`。静态文件（压缩、缓存、Range）、路由、JSON 读写、安全响应头、跨站请求防护、限流、数据库迁移、页面标题和简介的服务端填充。
- 前端：原生 JS 模块。不刷新页面的路由、手机返回键能关的弹层、提示条、表单行、请求封装。
- 一个“便签”示例和五个接口测试，演示一条完整的链路。

单独试一下：

```bash
cp -R assets/starter my-site && cd my-site && npm start
```

样式文件里的颜色和字体是故意选得很中性的占位值，skill 会要求 Claude 按每个网站自己的主题重新定。

### 两个脚本

单独用也可以，不依赖这个 skill：

```bash
node scripts/check-source.mjs <项目目录>
node scripts/smoke.mjs <项目目录> --paths /,/about
```

## 安装

```bash
git clone https://github.com/Lynn07160419/web-oneshot ~/.claude/skills/web-oneshot
```

装好后新开一个 Claude Code 会话，说“做一个……网页”就会用上。也可以直接点名：`/web-oneshot`。

更新：

```bash
git -C ~/.claude/skills/web-oneshot pull
```

## 怎么用

把需求一次说清，越具体越好：给谁用、发到哪里、要哪些功能、想要什么感觉。然后回答它开头的那一轮提问（通常三四个），之后就可以离开了。

它默认会做的：

- 在本机做好并自测，建一个**私有**仓库推送上去。
- 不部署、不公开发布，除非你明确说了。
- 你没说的事（网站名、配色、要不要加某个小功能）它自己定，最后告诉你定了什么。

## 配套的 skill

这个 skill 管的是整件事的节奏。下面三个各管一段，装了它会在对应的步骤调用；没装也能用，要点已经写进了 references 里。这个仓库没有包含它们的内容。

- `frontend-design`（Anthropic）：定视觉方向。
- `ui-ux-pro-max`：查配色、字体搭配和交互规范。
- [`shuorenhua`](https://github.com/MrGeDiao/shuorenhua)：清理界面文案和 README 里的套话。

## 还没做的

- 没有跑过成体系的评测（同一批需求，用和不用这个 skill 各做一遍再对比）。目前的依据是它所来自的那一次完整任务。
- 起步骨架只覆盖“单台服务器 + SQLite”这一种形态，没有账号模块（做法写在 `references/architecture.md` 里）。
- 国内各平台的规则会变，`references/china.md` 里的内容以实际情况为准。

欢迎提 issue 说哪一步在你那里不管用。

## 许可

MIT。见 [LICENSE](LICENSE)。
