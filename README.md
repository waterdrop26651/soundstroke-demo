# SoundStroke · 绘声

**[打开互动试听](https://waterdrop26651.github.io/soundstroke-demo/)　·　[English demo](https://waterdrop26651.github.io/soundstroke-demo/?lang=en)**

同一句 “The university.”，模型写成了 11 笔声音。[先听第 3 笔](https://waterdrop26651.github.io/soundstroke-demo/?clip=1&edit=pitch-up&range=focus#listen)，点「连续听改前和改后」。我们把这一笔的平均音高从 116 Hz 改成 146 Hz，再用同一个音频渲染器合成。在这 0.20 秒里，实测基频中位数升高了 28.5 Hz。

这里有两条英文录音，每条各有六种编辑。选一句指令，可以对照原声、未编辑重建与编辑后的声音，查看改动的代码和实际测量值。所有音频均已预先渲染。[长句的一个例子](https://waterdrop26651.github.io/soundstroke-demo/?clip=2&edit=pause-250&range=focus#listen)里，代码后移了 250 毫秒，检测器却没有测到更长的安静间隔。

## 本地预览

这是一个静态网站。用任意静态 HTTP 服务打开仓库根目录即可试听。浏览器通过相对路径加载音频、数据和字体，无需构建或模型推理服务。

## 素材和许可

两条录音来自 V. Panayotov、G. Chen、D. Povey 和 S. Khudanpur 的 [LibriSpeech 语料库](https://www.openslr.org/12/)（test-clean，录音编号 `1089-134691-0003` 与 `1188-133604-0014`），使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。原声重采样至 24 kHz。SoundStroke 根据这些录音生成声音代码、重建音频和改变音高、响度或停顿后的版本。

本地字体 [Instrument Serif](fonts/Instrument-Serif-OFL.txt) 与 [Manrope](fonts/Manrope-OFL.txt) 均采用 SIL Open Font License 1.1。
