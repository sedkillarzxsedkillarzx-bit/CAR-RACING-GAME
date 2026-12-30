package com.example

import android.content.pm.ActivityInfo
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.ui.theme.RealCarRacingTheme

class MainActivity : ComponentActivity() {
  private val viewModel: GameViewModel by viewModels()
  private val aiViewModel: AiEngineerViewModel by viewModels()
  private var activeWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // STEP 1: Configure App Check before any UI or Firebase operations
    configureAppCheck(this, intent)

    enableEdgeToEdge()
    configureImmersiveMode()

    setContent {
      val uiState by viewModel.uiState.collectAsStateWithLifecycle()
      var showAiDialog by remember { mutableStateOf(false) }

      BackHandler {
        val webView = activeWebView
        when (uiState.currentScreen) {
          "hud" -> webView?.evaluateJavascript("window.GameApp && window.GameApp.pauseGame();", null)
          "pause" ->
            webView?.evaluateJavascript("window.GameApp && window.GameApp.resumeGame();", null)
          "garage",
          "maps",
          "missions",
          "modes",
          "profile",
          "settings",
          "result" ->
            webView?.evaluateJavascript("window.GameApp && window.GameApp.navigateBack();", null)
          else -> finish()
        }
      }

      RealCarRacingTheme {
        Box(modifier = Modifier.fillMaxSize()) {
          GameWebViewContainer(
            uiState = uiState,
            onWebViewCreated = { webView -> activeWebView = webView },
            onScreenChanged = { screen -> viewModel.onScreenChanged(screen) },
            onWebViewFinished = { viewModel.onWebViewFinished() },
            onWebViewError = { message -> viewModel.onWebViewError(message) },
            onWebGlReported = { available, details -> viewModel.onWebGlReported(available, details) },
            onOrientationModeChanged = { mode ->
              runOnUiThread {
                requestedOrientation = when (mode) {
                  "landscape" -> ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                  "reverse_landscape" -> ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE
                  else -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                }
              }
            },
            onRetryRequested = { viewModel.resetForReload() },
            onExitRequested = { runOnUiThread { finish() } },
            modifier = Modifier.fillMaxSize(),
          )

          // Floating AI Race Engineer button (hidden during active driving HUD so controls stay clear)
          if (uiState.currentScreen != "hud" && uiState.currentScreen != "loading") {
            Box(
              modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(16.dp)
            ) {
              AiEngineerButton(onClick = { showAiDialog = true })
            }
          }

          if (showAiDialog) {
            AiEngineerDialog(
              viewModel = aiViewModel,
              onDismiss = { showAiDialog = false }
            )
          }
        }
      }
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      configureImmersiveMode()
    }
  }

  override fun onPause() {
    super.onPause()
    activeWebView?.let { webView ->
      webView.evaluateJavascript("window.GameApp && window.GameApp.onAppBackground();", null)
      webView.onPause()
      webView.pauseTimers()
    }
  }

  override fun onResume() {
    super.onResume()
    configureImmersiveMode()
    activeWebView?.let { webView ->
      webView.resumeTimers()
      webView.onResume()
    }
  }

  private fun configureImmersiveMode() {
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }
}
