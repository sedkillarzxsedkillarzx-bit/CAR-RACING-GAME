package com.example

import androidx.lifecycle.ViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class GameUiState(
  val currentScreen: String = "loading",
  val isWebViewReady: Boolean = false,
  val hasLoadError: Boolean = false,
  val loadErrorMessage: String = "",
  val webGlAvailable: Boolean = true,
  val webGlDetails: String = "",
)

class GameViewModel : ViewModel() {
  private val _uiState = MutableStateFlow(GameUiState())
  val uiState: StateFlow<GameUiState> = _uiState.asStateFlow()

  fun onScreenChanged(screen: String) {
    _uiState.update { it.copy(currentScreen = screen) }
  }

  fun onWebViewFinished() {
    _uiState.update { it.copy(isWebViewReady = true, hasLoadError = false) }
  }

  fun onWebViewError(message: String) {
    _uiState.update {
      it.copy(hasLoadError = true, loadErrorMessage = message, currentScreen = "fallback")
    }
  }

  fun onWebGlReported(available: Boolean, details: String) {
    _uiState.update {
      it.copy(
        webGlAvailable = available,
        webGlDetails = details,
        currentScreen = if (!available) "fallback" else it.currentScreen,
      )
    }
  }

  fun resetForReload() {
    _uiState.update {
      GameUiState(currentScreen = "loading", isWebViewReady = false, hasLoadError = false)
    }
  }
}
