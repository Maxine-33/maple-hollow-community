# Christmas in Maple Hollow

[English](README.md) · [参与共创](CONTRIBUTING.md) · [素材说明](ASSETS.md) · [安全反馈](SECURITY.md)

圣诞节快到了，来 Maple Hollow 帮邻居们打理院子吧。这是一款单人网页游戏。你的搭档 Pip 是一台为游戏设计的黑黄配色双履带小车，车头可以换装三种作业模块。夏天装上 **Mower** 修剪草坪，秋天用 **Leaf Blower** 吹走落叶，冬天换上 **Snow Blower** 清理车道积雪。

## 离线运行

在项目根目录用 Python 3.9 或更新版本运行以下命令。

```sh
python3 tools/build.py
python3 tools/check.py
```

构建只使用本地文件。用支持 WebGL 的浏览器打开生成的 `index.html` 即可试玩。这个文件无需提交到 Git。

游戏无需登录。浏览器允许本地存储时，进度会保存在当前浏览器中。移动文件、更换浏览器或清除网站数据都可能导致存档无法读取。

## 带 Pip 跑一趟

1. 选 **First Delivery**，点一下包裹。依次选 **Attach mower** 安装割草模块、**Pair with dock** 配对充电桩、**Draw first map** 开始画地图。
2. 在地图上点出至少三个拐角圈出草坪，或选 **Try sample** 试用示例。用 **No-go zone** 标记花坛等禁入区，查看蓝色路线。点 **Rotate rows** 可切换作业方向。
3. 点 **Start mowing** 保存地图并开工。想稍后再玩，可以先点 **Save map**。
4. 下次选 **Resume World** 继续游戏。在 **Summer Mowing** 中点 **Auto route · My map**，Pip 就会按保存的地图割草。点 **Edit map** 可以修改边界。吹雪和吹叶各有独立的任务路线。

自动作业完成后，Pip 会回桩充电。自动作业和回桩途中都可以用屏幕摇杆或方向键手动接管。拖动画面可环顾四周，打开 **Tools → Follow camera** 或按 **C** 可恢复跟随视角。

## 验证修改

先构建游戏。路线测试使用 Node.js，浏览器测试需要 Python 版 Playwright 和配套的 Chromium。

```sh
node qa/lawn_logic.test.js
python3 qa/test_christmas.py
python3 qa/test_saved_route.py
python3 qa/test_map_recovery.py
python3 qa/test_auto_dock.py
python3 qa/test_rover.py
python3 qa/test_dock_browser.py
```

## 代码与美术素材

[`src/rover.js`](src/rover.js) 使用 Three.js 搭建 Pip 和三个前置模块的造型。外观参考公开产品照片，机壳曲面、接口位置与运动参数按游戏场景设计，数值使用场景单位。游戏无法控制真实设备，也不代表任何第三方的认可或背书。

项目代码采用 [MIT 许可](LICENSE)。居民、动物模型等美术素材另有使用条件，分发前请阅读 [ASSETS.md](ASSETS.md)。
