# SoundStroke · 绘声

**[打开演示](https://waterdrop26651.github.io/soundstroke-demo/)　·　[English](https://waterdrop26651.github.io/soundstroke-demo/?lang=en)**

语言模型能不能像写 SVG 一样写声音？SoundStroke 让音频语言模型听一段录音，用原有的文本词表写出一行行声音笔画，再由冻结的音频渲染器把代码还原成声音。改其中一个数字，只有对应的那一小段声音跟着变。

页面按读者的问题排列：

| 章节 | 回答什么 |
|---|---|
| 开头 | 同一段录音（“The rest of you, off a Viking! He had three ships.”）的三种写法：转写、逐帧频谱、声音笔画 |
| [01 音频版 SVG](https://waterdrop26651.github.io/soundstroke-demo/#model) | 和看图写 SVG 的对应关系，我们多做的表示与渲染两层，模型组成与原始输出 |
| [02 表示](https://waterdrop26651.github.io/soundstroke-demo/#method) | 参考代码怎么算出来，逐级简化丢了多少信息 |
| [03 重建](https://waterdrop26651.github.io/soundstroke-demo/#reconstruction) | 原声、参考代码重建、模型写码重建的试听与差距 |
| [04 编辑](https://waterdrop26651.github.io/soundstroke-demo/?clip=1&edit=pitch-up&range=focus#listen) | 一句要求如何变成一处代码改动，改前改后试听与实测 |
| [05 进阶编辑](https://waterdrop26651.github.io/soundstroke-demo/#beyond) | 改句尾语调、删除声音事件、换说话人底盘 |
| [06 分析](https://waterdrop26651.github.io/soundstroke-demo/#analysis) | 声音笔画与固定时钟的配对比较，已验证和待验证的部分 |

所有音频都已预先渲染，页面不做推理。

## 本地预览

静态网站，无需构建。用任意静态 HTTP 服务打开仓库根目录即可，例如 `python3 -m http.server`。`site.js` 读取 `hero.js`（首屏录音 5142-33396-0003 的模型代码、原声与两路重建）、`examples.js`（编辑台两条录音的代码、编辑和波形峰值）与 `takes.js`（句尾语调试听），`spectrogram.png` 是首屏录音按 Vocos 前端（24 kHz、n_fft 1024、hop 256、100 个 Mel 频带）计算的对数 Mel 频谱。

## 素材和许可

三条录音来自 V. Panayotov、G. Chen、D. Povey 和 S. Khudanpur 的 [LibriSpeech 语料库](https://www.openslr.org/12/)（test-clean，录音编号 `5142-33396-0003`、`1089-134691-0003` 与 `1188-133604-0014`），使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。原声重采样至 24 kHz。SoundStroke 根据这些录音生成声音代码、重建音频和编辑后的版本。
