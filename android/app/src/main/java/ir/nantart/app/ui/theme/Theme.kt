package ir.nantart.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * طرح رنگ از modules/shared/tokens.json طبق modules/shared/COMPOSE-MAPPING.md.
 * دارک‌تم پیش‌فرض توکن‌هاست؛ چون محتوای اپ همان فروشگاه روشن سایت است، پوستهٔ
 * بومی هم مثل سیستم‌عامل بین روشن و تیره جابه‌جا می‌شود تا با صفحه هم‌خوان بماند.
 */
private val TartDarkColors = darkColorScheme(
    primary = Color(0xFFF97316),
    onPrimary = Color(0xFF1F1308),
    primaryContainer = Color(0xFF5B2A0C),
    onPrimaryContainer = Color(0xFFFFD8B5),
    secondary = Color(0xFFFBBF24),
    onSecondary = Color(0xFF221A02),
    secondaryContainer = Color(0xFF4A3A05),
    onSecondaryContainer = Color(0xFFFDE68A),
    background = Color(0xFF1A1B2E),
    onBackground = Color(0xFFF5F2EE),
    surface = Color(0xFF202134),
    onSurface = Color(0xFFF5F2EE),
    surfaceVariant = Color(0xFF2B2C44),
    onSurfaceVariant = Color(0xFFBDB4A8),
    outline = Color(0xFF55566F),
    outlineVariant = Color(0xFF3A3B55),
    error = Color(0xFFEF4444),
    onError = Color(0xFF2B0808),
    errorContainer = Color(0xFF5C1616),
    onErrorContainer = Color(0xFFFFDAD6),
    scrim = Color(0x8C0A0A14)
)

private val TartLightColors = lightColorScheme(
    primary = Color(0xFFF97316),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFFFEDD5),
    onPrimaryContainer = Color(0xFF7C2D12),
    secondary = Color(0xFFFBBF24),
    onSecondary = Color(0xFF221A02),
    secondaryContainer = Color(0xFFFEF3C7),
    onSecondaryContainer = Color(0xFF78350F),
    background = Color(0xFFF5F2EE),
    onBackground = Color(0xFF3B2F2F),
    surface = Color(0xFFFAF7F2),
    onSurface = Color(0xFF3B2F2F),
    surfaceVariant = Color(0xFFECE6DD),
    onSurfaceVariant = Color(0xFF6F6257),
    outline = Color(0xFFA9A196),
    outlineVariant = Color(0xFFD6CFC5),
    error = Color(0xFFEF4444),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D),
    scrim = Color(0x731A140E)
)

private val TartShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

private val TartFont = FontFamily.Default

/** مقیاس تایپوگرافی tokens.json؛ فونت پیش‌فرض سیستم برای متن فارسی */
private val TartTypography = Typography(
    displayLarge = TextStyle(fontFamily = TartFont, fontSize = 57.sp, lineHeight = 64.sp),
    displayMedium = TextStyle(fontFamily = TartFont, fontSize = 45.sp, lineHeight = 52.sp),
    displaySmall = TextStyle(fontFamily = TartFont, fontSize = 36.sp, lineHeight = 44.sp),
    headlineLarge = TextStyle(fontFamily = TartFont, fontSize = 32.sp, lineHeight = 40.sp),
    headlineMedium = TextStyle(fontFamily = TartFont, fontSize = 28.sp, lineHeight = 36.sp),
    headlineSmall = TextStyle(fontFamily = TartFont, fontSize = 24.sp, lineHeight = 32.sp),
    titleLarge = TextStyle(fontFamily = TartFont, fontSize = 22.sp, lineHeight = 28.sp),
    titleMedium = TextStyle(fontFamily = TartFont, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 24.sp),
    titleSmall = TextStyle(fontFamily = TartFont, fontWeight = FontWeight.Medium, fontSize = 14.sp, lineHeight = 20.sp),
    bodyLarge = TextStyle(fontFamily = TartFont, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = TartFont, fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontFamily = TartFont, fontSize = 12.sp, lineHeight = 16.sp),
    labelLarge = TextStyle(fontFamily = TartFont, fontWeight = FontWeight.Medium, fontSize = 14.sp, lineHeight = 20.sp),
    labelMedium = TextStyle(fontFamily = TartFont, fontWeight = FontWeight.Medium, fontSize = 12.sp, lineHeight = 16.sp),
    labelSmall = TextStyle(fontFamily = TartFont, fontWeight = FontWeight.Medium, fontSize = 11.sp, lineHeight = 16.sp)
)

@Composable
fun TartBreadTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) TartDarkColors else TartLightColors,
        typography = TartTypography,
        shapes = TartShapes,
        content = content
    )
}
