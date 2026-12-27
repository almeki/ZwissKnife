<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/zwissknife-logo.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/zwissknife-logo-badge.svg">
    <img src="docs/zwissknife-logo-badge.svg" alt="ZwissKnife" height="140">
  </picture>
</p>

<h1 align="center">ZwissKnife</h1>

**All-in-one Adobe After Effects CEP toolkit: 21 integrated motion-design panels and 16 Layers child windows in a single workspace. Free and open-source for the Zcash community and motion designers.**

<p align="center">
  <img src="docs/screenshots/emoji.png" alt="Emoji panel" height="400">
  &nbsp;
  <img src="docs/screenshots/layers.png" alt="Layers panel" height="400">
  &nbsp;
  <img src="docs/screenshots/sound.png" alt="Sound panel" height="400">
</p>

## See it in action

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="docs/demos/extrude.gif" alt="ZK Extrude demo" width="360"><br>
      <sub><b>ZK Extrude</b>: native 3D extrusion effect with automatic parametric-to-Bezier shape conversion</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/demos/volume.gif" alt="Volume Card demo" width="360"><br>
      <sub><b>Volume (Card)</b>: 3D thickness and back-face setup for flat layers</sub>
    </td>
  </tr>
</table>

<table align="center">
  <tr>
    <td align="center" width="33%">
      <img src="docs/demos/grid.gif" alt="Grid demo" width="245"><br>
      <sub><b>Grid</b>: multi-cell layouts with live gap &amp; roundness</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/carousel.gif" alt="Carousel demo" width="245"><br>
      <sub><b>Carousel</b>: 3D circular orbit of cards</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/slider.gif" alt="Slider demo" width="245"><br>
      <sub><b>Slider</b>: arc slider with proximity scaling</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="docs/demos/slider-closeup.gif" alt="Slider glow demo" width="245"><br>
      <sub><b>Slider (Glow)</b>: card focus &amp; outline glow</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/rail-spring.gif" alt="Rail and Spring demo" width="245"><br>
      <sub><b>Rail + Spring</b>: path motion with spring follow-through</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/easy-bounce.gif" alt="Easy demo" width="245"><br>
      <sub><b>Easy</b>: select your keyframes, click Easy, done</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="docs/demos/cards-bounce.gif" alt="Cards and Easy demo" width="245"><br>
      <sub><b>Cards + Easy</b>: Solitaire-style cascade from bounced keyframes</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/counter.gif" alt="Counter demo" width="245"><br>
      <sub><b>Counter</b>: steady spacing across different fonts</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/captions.gif" alt="Captions demo" width="245"><br>
      <sub><b>Captions</b>: auto-generated from audio or video</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="docs/demos/fly.gif" alt="Fly demo" width="245"><br>
      <sub><b>Fly</b>: swarm of copies flying along varied curved paths</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/tween.gif" alt="Tween demo" width="245"><br>
      <sub><b>Tween</b>: in-between &amp; extrapolated copies from two layers</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/demos/stroke.gif" alt="Stroke demo" width="245"><br>
      <sub><b>Stroke</b>: multi-layer concentric strokes stacked outward</sub>
    </td>
  </tr>
</table>

ZwissKnife brings 21 After Effects tools together in one dockable CEP panel for macOS and Windows. Any tab can also be detached and opened as its own panel from **Window -> Extensions -> ZK · ...**, so you can keep only the tools you use every day next to your timeline.

**[Full User Manual (PDF, 20 pages)](https://github.com/almeki/ZwissKnife/releases/latest/download/ZwissKnife_User_Manual_EN.pdf)**: every panel and child window explained with screenshots.

## Installation

**Requirements:** Adobe After Effects CC 2019 (16.0) or newer on macOS or Windows. In After Effects, enable **Settings / Preferences -> Scripting & Expressions -> Allow Scripts to Write Files and Access Network** (needed for Captions, Save Screenshot, Emoji pack download, and file utilities).

### Option 1: Signed `.zxp` package (recommended)

1. Download **`ZwissKnife-v1.1.0.zxp`** from [GitHub Releases](https://github.com/almeki/ZwissKnife/releases/latest).
2. Install it with [Anastasiy's Extension Manager](https://install.anastasiy.com/) or [ZXP/UXP Installer](https://aescripts.com/learn/post/zxp-installer/) (drag and drop the `.zxp` file).
3. Fully quit After Effects and open it again.
4. Open **Window -> Extensions -> ZwissKnife**.

On macOS, the `.zxp` package includes the native `ZKExtrude.plugin` effect. The first time you open ZwissKnife, the panel copies it automatically into `~/Library/Application Support/Adobe/Common/Plug-ins/7.0/MediaCore/`. After Effects loads plug-ins only at startup, so if `ZK Extrude` asks for a restart, quit After Effects and open it again once. After that, the button works normally.

If you prefer `ZK Extrude` to work on the very first click, use Option 2 on macOS: `install.sh` puts the plug-in in place before you launch After Effects.

### Option 2: Manual ZIP installer (`install.sh` / `install.bat`)

Download **`ZwissKnife-v1.1.0.zip`** from [GitHub Releases](https://github.com/almeki/ZwissKnife/releases/latest) and extract the archive first.

- **macOS:** Open **Terminal**, type `bash ` (with a trailing space), drag `install.sh` into the Terminal window, and press **Return**. This installs both the CEP panel and the native `ZKExtrude.plugin` effect before you launch After Effects, so `ZK Extrude` works on the very first click after the restart below.
- **Windows:** Extract the whole ZIP archive first (do not run from inside the ZIP), open the `ZwissKnife` folder, and double-click `install.bat`. If Windows SmartScreen shows *"Windows protected your PC"*, click **More info -> Run anyway**.

Then fully quit After Effects, reopen it, and go to **Window -> Extensions -> ZwissKnife**.

The script installer enables CEP `PlayerDebugMode` (CSXS 6-17) and copies ZwissKnife to:

| System | Install location |
| --- | --- |
| macOS | `~/Library/Application Support/Adobe/CEP/extensions/com.zwissknife` |
| Windows | `%APPDATA%\Adobe\CEP\extensions\com.zwissknife` |

To update, install the new `.zxp` or run the installer script from the new version. To remove a script-installed copy, run `uninstall.sh` (macOS) or `uninstall.bat` (Windows). Developers on macOS can run `bash install.sh --link` to symlink the folder instead of copying it. Manual script details are in [INSTALL.txt](INSTALL.txt).

### Emoji Asset Pack (Noto + Twemoji)

The **Emoji** panel supports Google Noto Emoji, Twemoji, and your own custom PNG folders. To keep the main installer lightweight, the built-in Noto + Twemoji PNG set (`ZwissKnife-Emoji-Assets-v1.1.0.zip`, ~94 MB) is hosted as a separate GitHub Release asset. Open the **Emoji** tab and click **Download Emoji Pack** once to install it automatically; after that it runs 100% offline. Custom PNG packs work right away without downloading.

### Platform notes

- **ZK Extrude native plug-in:** macOS only. It is installed automatically by `install.sh`, or by the panel itself the first time you open ZwissKnife after a `.zxp` install (restart After Effects once to activate it).
- **Screen eyedropper (Main & Slider):** macOS only; uses the native `NSColorSampler` via `/usr/bin/swift` (requires Xcode Command Line Tools: `xcode-select --install`). The built-in HSV color picker and HEX input work on both macOS and Windows.
- **HEVC panel:** macOS only.

## Panels

### Core panels (tabs 1-11)

| # | Panel | What it does |
| --- | --- | --- |
| 1 | **Main** | Comp sizing, background color, template renamer, project organizer |
| 2 | **Layers** | 5x5 anchor grid (highlights current anchor point), layer & keyframe arrangement (Num/Step), easing, shapes, Path+, CamRig, ZK Extrude, Volume (Card), interpolation, loops, animation, text, expressions, and full Rearrange/Edit mode (drag, hide/show buttons, tinting, spacers, extra rows/columns, Reset) |
| 3 | **Markers** | Shift, stagger, randomize and slot named markers |
| 4 | **Grid** | Multi-cell video and image layouts (Grid, Pair, Stack) |
| 5 | **Zones** | Social-media safe-zone overlays (TikTok, Reels, Shorts, Ads) |
| 6 | **Loop** | One-click keyframe, clip, wiggle, spin and orbit loops |
| 7 | **Wiggle** | Visual wiggle generator with seamless loop and fps steps |
| 8 | **Spring** | Spring-physics follow-through with XY pad and baking |
| 9 | **Rail** | Attach and distribute layers along a path |
| 10 | **Tween** | Extrapolate and in-between copies with a custom ease curve |
| 11 | **Fly** | Echo-based multi-copy flight along a Start->End path |

### Guest panels (tabs 12-21)

| # | Panel | What it does |
| --- | --- | --- |
| 12 | **Align** | Horizontal align, distribute, key-layer spacing and guides |
| 13 | **Slider** | 2D/3D arc carousel with proximity and outline glow |
| 14 | **Carousel** | 3D circular orbit card carousel |
| 15 | **HEVC** | Transparent HEVC (Alpha HEVC) video compression (macOS) |
| 16 | **Cards** | Staggered card deck cascade generator |
| 17 | **Filter** | Regex and attribute layer filter with batch actions |
| 18 | **Emoji** | Google Noto Emoji & Twemoji picker (one-time offline pack download) plus custom PNG folder packs |
| 19 | **Captions** | Speech-to-text captions (bring your own OpenAI, Groq, Deepgram, ElevenLabs, or custom API key), 8 animations and SRT export |
| 20 | **Duplicator** | One-click recursive composition/precomp duplicator that immediately swaps selected layers on the timeline |
| 21 | **Sound** | Audio utilities, music cut and sound library (PlugSound) |

### Layers child windows (16)

Duplicate Layers · Find Effects · Export Comps · Save Screenshot · Pictures Group · Delayer · Bounce · Card (Volume) · Find & Replace Text · Replace Fonts · Split Text · Text Reveal · Highlight Text · Find & Replace Expressions · Add Expression · Create New Object

## Documentation

The [Full User Manual (PDF)](https://github.com/almeki/ZwissKnife/releases/latest/download/ZwissKnife_User_Manual_EN.pdf) covers installation, every panel with screenshots, and all 16 Layers child windows. It is also attached to each [GitHub Release](https://github.com/almeki/ZwissKnife/releases/latest).

## Support

ZwissKnife is free and open-source. If it saves you time on your projects, you can optionally support development with a shielded Zcash tip:

<details>
<summary>Zcash (ZEC) Shielded Address &amp; QR</summary>
<br>
<p align="left">
  <img src="docs/zcash-qr.svg" alt="Zcash Shielded Address QR" width="148">
</p>

```text
u1857lm8xl6llf6l46n4l7gevrc9yavsqzeauexjaekqfehdvuvtltcwpxrf6eqrjgas572xs4gkalg84xn6r5crc6gmr8tvel4vlncvhw
```

</details>

## License

ZwissKnife is released under the [MIT License](LICENSE).

Third-party assets are credited in [NOTICE.txt](NOTICE.txt): the panel includes icon paths from [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0), [Tabler Icons](https://tabler.io/icons) (MIT), and [Lucide Icons](https://lucide.dev/) (ISC); the optional Emoji pack uses [Google Noto Emoji](https://github.com/googlefonts/noto-emoji) (Apache 2.0) and [Twemoji](https://github.com/jdecked/twemoji) (CC-BY 4.0).
