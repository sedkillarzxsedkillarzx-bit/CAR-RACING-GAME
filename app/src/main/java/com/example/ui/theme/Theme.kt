package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val RacingColorScheme =
  darkColorScheme(
    primary = RacingCyan,
    onPrimary = RacingNavy,
    secondary = RacingGold,
    onSecondary = RacingNavy,
    tertiary = RacingGreen,
    onTertiary = RacingNavy,
    error = RacingRed,
    onError = RacingTextPrimary,
    background = RacingNavy,
    onBackground = RacingTextPrimary,
    surface = RacingNavySurface,
    onSurface = RacingTextPrimary,
    surfaceVariant = RacingNavySurface,
    onSurfaceVariant = RacingTextSecondary,
  )

@Composable
fun RealCarRacingTheme(content: @Composable () -> Unit) {
  MaterialTheme(colorScheme = RacingColorScheme, typography = Typography, content = content)
}
