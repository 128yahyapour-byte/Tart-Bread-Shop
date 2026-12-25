package ir.nantart.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.mutableStateOf
import ir.nantart.app.ui.theme.TartBreadTheme

/**
 * تنها اکتیویتی اپ: پوستهٔ بومی (Compose) دور فروشگاه وب نان تارت.
 * پیوندهای https://nantart.ir که از بیرون باز شوند به همین اکتیویتی می‌رسند
 * و در همان WebView باز می‌شوند.
 */
class MainActivity : ComponentActivity() {

    private val startUrl = mutableStateOf(StoreDefaults.HOME_URL)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        deepLink(intent)?.let { startUrl.value = it }
        setContent {
            TartBreadTheme {
                StoreApp(startUrl = startUrl.value)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        deepLink(intent)?.let { startUrl.value = it }
    }

    private fun deepLink(intent: Intent?): String? {
        val uri = intent?.data ?: return null
        if (uri.scheme?.lowercase() != "https") return null
        val host = uri.host?.lowercase() ?: return null
        if (host != "nantart.ir" && host != "www.nantart.ir") return null
        return uri.toString()
    }
}
