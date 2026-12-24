package com.example.tvdash

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * 壳工程：全屏 WebView 加载 assets 里的仪表盘，并把遥控器按键转发给网页。
 * 网页里通过 window.tvKey(name) / window.tvBack() 接收事件。
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true
        webView.setBackgroundColor(0xFF0B1020.toInt())
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocus()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                // 告诉网页「你现在跑在 APK 里」，网页就不会再自己监听键盘事件
                view.evaluateJavascript("window.__tvHost = true;", null)
                view.requestFocus()
            }
        }

        setContentView(webView)
        hideSystemUi()
        webView.loadUrl("file:///android_asset/index.html")
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    /** 方向键/确认键由网页消费，不给 WebView，避免两处都触发。 */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            val keyCode = event.keyCode
            if (RemoteKey.isBack(keyCode)) {
                handleBack()
                return true
            }
            val name = RemoteKey.name(keyCode)
            if (name != null) {
                webView.evaluateJavascript("window.tvKey && window.tvKey('$name');", null)
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    /** 网页自己消费了返回键就关浮层，否则退出 app。 */
    private fun handleBack() {
        webView.evaluateJavascript("(window.tvBack && window.tvBack()) === '1'") { result ->
            if (result == null || !result.contains("1")) {
                finish()
            }
        }
    }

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
}
