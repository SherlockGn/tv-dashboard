package com.example.tvdash

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * 壳工程：全屏 WebView，从固定地址加载仪表盘，并把遥控器按键转发给网页。
 *
 * 地址在 res/values/config.xml 的 dashboard_url 里。
 * APK 里不含任何仪表盘内容 —— 内容全在服务器上，改服务器即可更新，电视不用重装。
 * 服务器连不上时显示一个内置的错误页，按遥控器【菜单键】重试。
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var pageLoaded = false
    private var errorShown = false

    private val dashboardUrl: String
        get() = getString(R.string.dashboard_url)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        // 视频播放：网页用 evaluateJavascript 转发遥控器按键，那不算「用户手势」，
        // Chrome 会拦掉有声自动播放（只放静音）。这里放开，视频才能带声音播。
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.setBackgroundColor(0xFF0B1020.toInt())
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocus()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                pageLoaded = false
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageLoaded = true
                // 告诉网页「你现在跑在 APK 里」，网页就不会再自己监听键盘事件
                // __tvHold：这个 APK 会在松手时再送一次 window.tvKeyUp，网页据此支持「长按 OK」
                view.evaluateJavascript("window.__tvHost = true; window.__tvHold = true;", null)
                view.requestFocus()
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                if (request.isForMainFrame) {
                    showErrorPage(view)
                }
            }

            @Deprecated("API 23 以下走这个回调")
            override fun onReceivedError(
                view: WebView,
                errorCode: Int,
                description: String,
                failingUrl: String
            ) {
                showErrorPage(webView)
            }
        }

        setContentView(webView)
        hideSystemUi()
        loadRemote(webView)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    /** 方向键/确认键由网页消费，不给 WebView，避免两处都触发。
     *
     *  按下（ACTION_DOWN）送 window.tvKey(name)；松手（ACTION_UP）再送一次
     *  window.tvKeyUp(name)——网页靠这个时间差分辨「按一下」和「长按」。
     *  按住不放时系统会重复发 ACTION_DOWN（repeatCount > 0），这个标记一起送过去，
     *  网页据此忽略重复（否则长按 OK 会被触发好几次）。
     */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            val keyCode = event.keyCode
            if (RemoteKey.isBack(keyCode)) {
                handleBack()
                return true
            }
            if (RemoteKey.isReload(keyCode)) {
                loadRemote(webView)
                return true
            }
            val name = RemoteKey.name(keyCode)
            if (name != null) {
                val repeat = event.repeatCount > 0
                webView.evaluateJavascript(
                    "window.tvKey && window.tvKey('$name', $repeat);",
                    null
                )
                return true
            }
        }
        if (event.action == KeyEvent.ACTION_UP) {
            val name = RemoteKey.name(event.keyCode)
            if (name != null) {
                webView.evaluateJavascript("window.tvKeyUp && window.tvKeyUp('$name');", null)
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    /** 网页自己消费了返回键就关浮层，否则退出 app。
     *
     * 注意：这里直接取 window.tvBack() 的返回值（'1' = 网页已消费），
     * 不能在外面套一层比较——套了以后回调拿到的是布尔值 true，
     * 结果里没有字符 '1'，会误判成「网页没消费」而把 app 关掉。
     */
    private fun handleBack() {
        webView.evaluateJavascript("window.tvBack ? window.tvBack() : '0'") { result ->
            if (result == null || !result.contains("1")) {
                finish()
            }
        }
    }

    private fun loadRemote(view: WebView) {
        errorShown = false
        pageLoaded = false
        view.loadUrl(dashboardUrl)
        // 服务器接受了连接但迟迟不返回的情况（不会触发 onReceivedError）
        view.postDelayed({
            if (!pageLoaded && !errorShown) {
                showErrorPage(view)
            }
        }, LOAD_TIMEOUT_MS)
    }

    /** 连不上服务器时显示内置的错误页。 */
    private fun showErrorPage(view: WebView) {
        if (errorShown) {
            return
        }
        errorShown = true
        view.loadDataWithBaseURL(null, errorPageHtml(), "text/html", "UTF-8", null)
    }

    private fun errorPageHtml(): String =
        """
        <!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <style>
        html,body{height:100%;margin:0;background:#0b1020;color:#eef2ff;
        font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;}
        .wrap{height:100%;display:flex;flex-direction:column;align-items:center;
        justify-content:center;gap:2.4vh;text-align:center;padding:0 6vw;}
        h1{font-size:clamp(28px,3vw,64px);margin:0;font-weight:700;}
        p{color:#8e9ac0;font-size:clamp(15px,1.4vw,32px);margin:0;}
        code{color:#4f8cff;font-size:clamp(14px,1.3vw,30px);word-break:break-all;}
        </style></head><body><div class="wrap">
        <h1>连不上服务器</h1>
        <p>仪表盘地址</p>
        <code>$dashboardUrl</code>
        <p>按遥控器【菜单键】重试</p>
        </div></body></html>
        """.trimIndent()

    private fun hideSystemUi() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                hide(WindowInsets.Type.systemBars())
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                )
        }
    }

    private companion object {
        const val LOAD_TIMEOUT_MS = 8000L
    }
}
