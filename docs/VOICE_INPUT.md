# 录音与识别

按住说话，松手发送原音，滑到「转文字」会把识别结果放进草稿。转写失败时保留录音作为待发送附件。长按已发送的语音条也可以转写，成功后文字随消息保存在本机。录音上限为十分钟、10MB。

在「设置 → 语音转文字」和「设置 → 角色朗读」各自添加供应商预设，可使用内置模板或填写兼容服务的完整 HTTPS 接口地址、模型 ID 和密钥。两组分别选择当前使用的预设。自定义预设支持 OpenAI 兼容格式，转写接口接收包含 model 和 file 的 multipart 表单，返回带 text 字段的 JSON。朗读接口接收 model、input、voice 和 response_format，返回 MP3 音频。服务需支持设备产生的录音格式，例如 WebM/Opus 或 M4A。网页直接请求接口，需要服务允许网页跨域访问。Android APK 使用 Capacitor 原生 HTTP。服务地址和密钥仅保存在当前设备，未包含在聊天备份中。

配置转写服务后，仅在选择转文字时提交原音。未配置时沿用浏览器可用的中文语音识别，录音本身可以独立发送。采集时请求单声道、回声消除和环境降噪，并优先关闭自动增益。

使用 ElevenLabs 时，在「角色朗读 → 添加预设」选择「ElevenLabs · Eleven v4」，填入 ElevenLabs API Key，保存并选中该预设。然后点对话顶部的角色名，进入「角色资料」按名称查询并选择音色，或直接填写 Voice ID。试听后点「保存音色」。API Key 需要合成权限，查询时还需要音色读取权限。

自定义朗读预设在该预设中填写供应商支持的 Voice ID。保存并选中预设后，可在「对话 → 角色资料」试听当前音色。旧版角色音色会由原有朗读配置继承。长按角色回复选择「朗读」，再长按可停止。角色的文字语音条也可直接点击播放。长回复分段合成，开启其他媒体或离开页面会停止朗读。

## Android APK 限制

当前仓库仍以网页前端为主，安卓打包工程在用户本机维护。本次没有替换本机 Android 工程。Capacitor 8.6.0 的 `BridgeWebChromeClient` 在 WebView 申请音频采集时同时请求 `RECORD_AUDIO` 和 `MODIFY_AUDIO_SETTINGS`，任一返回失败就拒绝 WebView 的访问。**两项都必须在 Manifest 中声明**；只补录音权限，仍可能在系统已允许麦克风时返回 `NotAllowedError`。已在连接手机的日志中确认过 `Requires MODIFY_AUDIO_SETTINGS and RECORD_AUDIO` 的失败路径。

在本机项目目录执行：

```powershell
node scripts/prepare-android-voice.mjs
Copy-Item -Path index.html,icon.svg,src,assets -Destination dist -Recurse -Force
npx.cmd cap sync android
```

然后通过 Android Studio 重新运行安装 APK，首次使用允许麦克风。准备脚本补齐缺失的两项音频权限，重复运行不会重复添加，也能修复只运行过旧版准备脚本的工程。`MODIFY_AUDIO_SETTINGS` 是安装时授予的普通权限，不是系统设置里需要手动打开的另一个麦克风开关。必须重装新 APK，单独复制网页或 `cap sync` 不会更改已安装包的权限声明。在线转写读取已经录下的文件，使用时还需配置可用的语音接口。

框架实现：https://github.com/ionic-team/capacitor/blob/8.6.0/android/capacitor/src/main/java/com/getcapacitor/BridgeWebChromeClient.java

转账卡片为对话中的本机交互记录，不连接支付或银行服务。
