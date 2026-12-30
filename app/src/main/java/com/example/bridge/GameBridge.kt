package com.example.bridge

import android.content.Context
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface

class GameBridge(
  context: Context,
  private val hostViewProvider: () -> View?,
  private val onScreenChangedCallback: (String) -> Unit,
  private val onWebGlStatusCallback: (Boolean, String) -> Unit,
  private val onOrientationModeCallback: (String) -> Unit,
  private val onExitRequestedCallback: () -> Unit,
) {
  private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  @JavascriptInterface
  fun saveProgress(json: String): Boolean {
    return try {
      prefs.edit().putString(KEY_SAVE_DATA_V2, json).apply()
      true
    } catch (_: Exception) {
      false
    }
  }

  @JavascriptInterface
  fun loadProgress(): String {
    return prefs.getString(KEY_SAVE_DATA_V2, null) ?: (prefs.getString(KEY_SAVE_DATA_V1, "") ?: "")
  }

  @JavascriptInterface
  fun clearProgress(): Boolean {
    return try {
      prefs.edit().remove(KEY_SAVE_DATA_V2).remove(KEY_SAVE_DATA_V1).apply()
      true
    } catch (_: Exception) {
      false
    }
  }

  @JavascriptInterface
  fun onScreenChanged(screenName: String) {
    onScreenChangedCallback(screenName)
  }

  @JavascriptInterface
  fun reportWebGLStatus(available: Boolean, details: String) {
    onWebGlStatusCallback(available, details)
  }

  @JavascriptInterface
  fun setOrientationMode(mode: String) {
    onOrientationModeCallback(mode)
  }

  @JavascriptInterface
  fun triggerHaptic(kind: String) {
    val view = hostViewProvider() ?: return
    view.post {
      val flag =
        when (kind) {
          "impact",
          "heavy" -> HapticFeedbackConstants.LONG_PRESS
          "confirm",
          "gear" -> HapticFeedbackConstants.KEYBOARD_TAP
          else -> HapticFeedbackConstants.VIRTUAL_KEY
        }
      view.performHapticFeedback(flag)
    }
  }

  @JavascriptInterface
  fun exitGame() {
    onExitRequestedCallback()
  }

  companion object {
    const val BRIDGE_NAME = "AndroidBridge"
    private const val PREFS_NAME = "real_car_racing_prefs"
    private const val KEY_SAVE_DATA_V2 = "real_car_racing_v2_save"
    private const val KEY_SAVE_DATA_V1 = "save_state_json_v1"
  }
}
