# SoundStroke · 绘声

**[打开互动试听](https://waterdrop26651.github.io/soundstroke-demo/)　·　[English demo](https://waterdrop26651.github.io/soundstroke-demo/?lang=en)**

SoundStroke 是一套听音写码系统。Qwen3-Omni 的 AuT 音频编码器每次处理一秒录音，经过两层投影，Qwen3-1.7B 用原有的文本词表写出声音笔画。我们用同一个冻结的音频渲染器（Flow Matching 和 Vocos）把改前和改后的代码合成声音。

[在模型原理区拖动进度条](https://waterdrop26651.github.io/soundstroke-demo/#model)，可以同时看原始录音、Qwen3-1.7B 写出的代码和重建波形。动画回放已有结果，播放速度仅用于演示。

同一句 “The university.”，模型写成了 11 笔声音。[先听第 3 笔](https://waterdrop26651.github.io/soundstroke-demo/?clip=1&edit=pitch-up&range=focus#listen)，点「连续听改前和改后」。我们把这一笔的平均音高从 116 Hz 改成 146 Hz，再用同一个音频渲染器合成。在这 0.20 秒里，实测基频中位数升高了 28.5 Hz。

两条英文录音各有六种编辑。独立的文本模型 Qwen3-4B-Instruct-2507 把指令转成选择条件和操作，程序再定位、修改对应的笔画。选一句指令，可以对照原声、未编辑重建与编辑后的声音，查看改动的代码和实际测量值。所有音频均已预先渲染。[长句的一个例子](https://waterdrop26651.github.io/soundstroke-demo/?clip=2&edit=pause-250&range=focus#listen)里，代码后移了 250 毫秒，检测器却没有测到更长的安静间隔。

## 本地预览

这是一个静态网站。用任意静态 HTTP 服务打开仓库根目录即可试听。浏览器通过相对路径加载音频、数据和字体，无需构建或模型推理服务。

## 素材和许可

两条录音来自 V. Panayotov、G. Chen、D. Povey 和 S. Khudanpur 的 [LibriSpeech 语料库](https://www.openslr.org/12/)（test-clean，录音编号 `1089-134691-0003` 与 `1188-133604-0014`），使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。原声重采样至 24 kHz。SoundStroke 根据这些录音生成声音代码、重建音频和改变音高、响度或停顿后的版本。

本地字体 [Instrument Serif](fonts/Instrument-Serif-OFL.txt) 与 [Manrope](fonts/Manrope-OFL.txt) 均采用 SIL Open Font License 1.1。

[声音表示](https://waterdrop26651.github.io/soundstroke-demo/#method)展示逐步简化声学特征的影响。[重建对照](https://waterdrop26651.github.io/soundstroke-demo/#reconstruction)使用同次评测的原声、参考代码重建与模型重建。[进阶编辑](https://waterdrop26651.github.io/soundstroke-demo/#beyond)可以试听长句的两种句尾走向。新增音频均取自上述两条录音，重建和编辑台使用各自实验导出的波形。
