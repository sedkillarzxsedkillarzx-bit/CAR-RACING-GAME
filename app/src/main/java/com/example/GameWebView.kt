package com.example

import android.annotation.SuppressLint
import android.graphics.Color as AndroidColor
import android.os.Build
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.bridge.GameBridge
import com.example.ui.theme.RacingCyan
import com.example.ui.theme.RacingNavy
import com.example.ui.theme.RacingNavySurface
import com.example.ui.theme.RacingRed
import com.example.ui.theme.RacingTextPrimary
import com.example.ui.theme.RacingTextSecondary

private const val TAG = "RealCarRacingWebView"
private const val ENTRY_URL = "file:///android_asset/index.html"

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun GameWebViewContainer(
  uiState: GameUiState,
  onWebViewCreated: (WebView) -> Unit,
  onScreenChanged: (String) -> Unit,
  onWebViewFinished: () -> Unit,
  onWebViewError: (String) -> Unit,
  onWebGlReported: (Boolean, String) -> Unit,
  onOrientationModeChanged: (String) -> Unit,
  onRetryRequested: () -> Unit,
  onExitRequested: () -> Unit,
  modifier: Modifier = Modifier,
) {
  val context = LocalContext.current
  val density = LocalDensity.current
  val layoutDirection = LocalLayoutDirection.current
  val safeInsets = WindowInsets.safeDrawing

  val topDp = with(density) { safeInsets.getTop(density).toDp().value }
  val bottomDp = with(density) { safeInsets.getBottom(density).toDp().value }
  val leftDp = with(density) { safeInsets.getLeft(density, layoutDirection).toDp().value }
  val rightDp = with(density) { safeInsets.getRight(density, layoutDirection).toDp().value }

  val webViewHolder = remember { arrayOfNulls<WebView>(1) }

  val webView = remember {
    WebView(context).apply {
      layoutParams =
        ViewGroup.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT,
        )
      setBackgroundColor(AndroidColor.parseColor("#090F1B"))
      setLayerType(View.LAYER_TYPE_HARDWARE, null)
      isVerticalScrollBarEnabled = false
      isHorizontalScrollBarEnabled = false
      overScrollMode = View.OVER_SCROLL_NEVER
      isHapticFeedbackEnabled = true

      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        databaseEnabled = true
        allowFileAccess = true
        @Suppress("DEPRECATION")
        allowFileAccessFromFileURLs = true
        @Suppress("DEPRECATION")
        allowUniversalAccessFromFileURLs = true
        mediaPlaybackRequiresUserGesture = false
        useWideViewPort = true
        loadWithOverviewMode = true
        setSupportZoom(false)
        builtInZoomControls = false
        displayZoomControls = false
        cacheMode = WebSettings.LOAD_DEFAULT
      }

      val bridge =
        GameBridge(
          context = context.applicationContext,
          hostViewProvider = { this },
          onScreenChangedCallback = onScreenChanged,
          onWebGlStatusCallback = onWebGlReported,
          onOrientationModeCallback = onOrientationModeChanged,
          onExitRequestedCallback = onExitRequested,
        )
      addJavascriptInterface(bridge, GameBridge.BRIDGE_NAME)

      webChromeClient =
        object : WebChromeClient() {
          override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
            val level = consoleMessage.messageLevel()
            if (level == ConsoleMessage.MessageLevel.ERROR) {
              Log.e(TAG, "JS Error [${consoleMessage.lineNumber()}]: ${consoleMessage.message()}")
            } else {
              Log.d(TAG, "JS [${consoleMessage.lineNumber()}]: ${consoleMessage.message()}")
            }
            return true
          }
        }

      webViewClient =
        object : WebViewClient() {
          override fun onPageFinished(view: WebView?, url: String?) {
            super.onPageFinished(view, url)
            onWebViewFinished()
            view?.evaluateJavascript(
              "window.GameApp && window.GameApp.setSafeInsets && window.GameApp.setSafeInsets($topDp, $rightDp, $bottomDp, $leftDp);",
              null,
            )
          }

          override fun onReceivedError(
            view: WebView?,
            request: WebResourceRequest?,
            error: WebResourceError?,
          ) {
            super.onReceivedError(view, request, error)
            if (request?.isForMainFrame == true) {
              val desc = error?.description?.toString() ?: "Unable to load game engine"
              onWebViewError(desc)
            }
          }

          override fun onRenderProcessGone(
            view: WebView?,
            detail: RenderProcessGoneDetail?,
          ): Boolean {
            val crashed =
              if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                detail?.didCrash() == true
              } else {
                true
              }
            Log.e(TAG, "WebView render process gone (crashed=$crashed)")
            onWebViewError("3D Graphics renderer stopped unexpectedly.")
            return true
          }
        }

      loadUrl(ENTRY_URL)
    }
  }

  LaunchedEffect(webView) {
    webViewHolder[0] = webView
    onWebViewCreated(webView)
  }

  LaunchedEffect(uiState.isWebViewReady, topDp, rightDp, bottomDp, leftDp) {
    if (uiState.isWebViewReady) {
      webView.evaluateJavascript(
        "window.GameApp && window.GameApp.setSafeInsets && window.GameApp.setSafeInsets($topDp, $rightDp, $bottomDp, $leftDp);",
        null,
      )
    }
  }

  DisposableEffect(Unit) {
    onDispose {
      webViewHolder[0]?.let { view ->
        view.stopLoading()
        view.removeJavascriptInterface(GameBridge.BRIDGE_NAME)
        view.destroy()
      }
      webViewHolder[0] = null
    }
  }

  Box(modifier = modifier.fillMaxSize().background(RacingNavy)) {
    if (!uiState.hasLoadError) {
      AndroidView(
        factory = { webView },
        modifier = Modifier.fillMaxSize().testTag("game_webview"),
      )
    } else {
      NativeWebViewFallbackOverlay(
        message = uiState.loadErrorMessage,
        onRetry = {
          onRetryRequested()
          onWebViewCreated(webView)
          webView.loadUrl(ENTRY_URL)
        },
      )
    }
  }
}

@Composable
private fun NativeWebViewFallbackOverlay(message: String, onRetry: () -> Unit) {
  Box(
    modifier = Modifier.fillMaxSize().background(RacingNavy).padding(24.dp),
    contentAlignment = Alignment.Center,
  ) {
    Column(
      modifier =
        Modifier.widthIn(max = 520.dp)
          .background(RacingNavySurface.copy(alpha = 0.92f), RoundedCornerShape(20.dp))
          .border(1.dp, RacingRed.copy(alpha = 0.6f), RoundedCornerShape(20.dp))
          .padding(24.dp),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.Center,
    ) {
      Text(
        text = "3D ENGINE UNAVAILABLE",
        style = MaterialTheme.typography.titleLarge,
        color = RacingRed,
        fontWeight = FontWeight.Bold,
      )
      Spacer(modifier = Modifier.height(10.dp))
      Text(
        text =
          message.ifBlank {
            "WebGL / 3D graphics context could not be initialized on this device."
          },
        style = MaterialTheme.typography.bodyMedium,
        color = RacingTextSecondary,
        textAlign = TextAlign.Center,
      )
      Spacer(modifier = Modifier.height(20.dp))
      Button(
        onClick = onRetry,
        shape = RoundedCornerShape(12.dp),
        colors =
          ButtonDefaults.buttonColors(
            containerColor = RacingCyan,
            contentColor = RacingNavy,
          ),
        modifier = Modifier.testTag("native_fallback_retry_button"),
      ) {
        Text(
          text = "RETRY ENGINE",
          color = RacingNavy,
          fontWeight = FontWeight.Bold,
        )
      }
      Spacer(modifier = Modifier.height(6.dp))
      Text(
        text = "REAL CAR RACING",
        style = MaterialTheme.typography.labelSmall,
        color = RacingTextPrimary.copy(alpha = 0.5f),
      )
    }
  }
}
